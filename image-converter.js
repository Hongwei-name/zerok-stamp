import path from 'node:path';
import sharp from 'sharp';
import { decodeIco, encodeIco, isIco } from 'icojs';

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_TOTAL_BYTES = 90 * 1024 * 1024;
const MAX_TOTAL_OUTPUT_BYTES = 90 * 1024 * 1024;
const MAX_FILES = 100;
const MAX_PIXELS = 20_000_000;
const ICO_SIZES = [16, 32, 48, 64, 128, 256];
const INPUT_FORMATS = new Set(['avif', 'gif', 'ico', 'jpg', 'jpeg', 'png', 'svg', 'tif', 'tiff', 'webp']);
const OUTPUT_FORMATS = new Set(['avif', 'gif', 'ico', 'jpg', 'jpeg', 'png', 'tif', 'tiff', 'webp']);

function getExtension(name) {
  return path.extname(name).slice(1).toLowerCase();
}

function validateFile(file) {
  if (typeof file?.name !== 'string' || typeof file.data !== 'string') {
    throw new Error('上传文件格式无效');
  }
  if (path.basename(file.name) !== file.name || /[\x00-\x1f]/.test(file.name)) {
    throw new Error('文件名无效');
  }
  const extension = getExtension(file.name);
  if (!INPUT_FORMATS.has(extension)) {
    throw new Error(`${file.name}：不支持此输入格式`);
  }
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(file.data)) {
    throw new Error(`${file.name}：文件数据无效`);
  }
  if (file.data.length > Math.ceil(MAX_FILE_BYTES / 3) * 4) {
    throw new Error(`${file.name}：单张图片不能超过 20 MiB`);
  }
  const bytes = Buffer.from(file.data, 'base64');
  if (bytes.length > MAX_FILE_BYTES) {
    throw new Error(`${file.name}：单张图片不能超过 20 MiB`);
  }
  return { name: file.name, bytes, extension };
}

async function getImageBuffer(file) {
  if (file.extension !== 'ico') {
    return file.bytes;
  }
  if (!isIco(file.bytes)) {
    throw new Error('ICO 文件无效');
  }
  const frames = await decodeIco(file.bytes, 'image/png');
  const largestFrame = frames.reduce((largest, frame) => {
    return frame.width * frame.height > largest.width * largest.height ? frame : largest;
  });
  return Buffer.from(largestFrame.buffer);
}

async function createIco(image) {
  const frames = await Promise.all(ICO_SIZES.map(async size => {
    const buffer = await sharp(image, { limitInputPixels: MAX_PIXELS })
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    return { buffer };
  }));
  return Buffer.from(await encodeIco(frames));
}

function encodeImage(image, format) {
  if (format === 'ico') {
    return createIco(image);
  }
  const pipeline = sharp(image, { limitInputPixels: MAX_PIXELS });
  if (format === 'jpeg' || format === 'jpg') {
    return pipeline.flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toBuffer();
  }
  if (format === 'webp') {
    return pipeline.webp({ quality: 90 }).toBuffer();
  }
  if (format === 'avif') {
    return pipeline.avif({ quality: 80 }).toBuffer();
  }
  if (format === 'gif') {
    return pipeline.gif().toBuffer();
  }
  if (format === 'tif' || format === 'tiff') {
    return pipeline.tiff().toBuffer();
  }
  return pipeline.png().toBuffer();
}

function checkDistinctNames(files, outputExtension) {
  const names = new Set();
  for (const file of files) {
    const outputName = `${path.parse(file.name).name}.${outputExtension}`;
    const key = outputName.normalize('NFC').toLowerCase();
    if (names.has(key)) {
      throw new Error(`批次包含重名文件：${outputName}`);
    }
    names.add(key);
  }
}

export async function convertImageBatch(files, format) {
  if (!Array.isArray(files) || files.length < 1 || files.length > MAX_FILES) {
    throw new Error('请选择 1–100 个图片文件');
  }
  if (typeof format !== 'string' || !OUTPUT_FORMATS.has(format.toLowerCase())) {
    throw new Error('输出格式无效');
  }
  const outputFormat = format.toLowerCase();
  const inputs = files.map(validateFile);
  const totalBytes = inputs.reduce((total, file) => total + file.bytes.length, 0);
  if (totalBytes > MAX_TOTAL_BYTES) {
    throw new Error('批次图片总大小不能超过 90 MiB');
  }
  const outputExtension = outputFormat === 'jpeg' ? 'jpg' : outputFormat === 'tiff' ? 'tif' : outputFormat;
  checkDistinctNames(inputs, outputExtension);
  const output = [];
  const failures = [];
  let outputBytes = 0;
  for (const file of inputs) {
    try {
      const image = await getImageBuffer(file);
      const bytes = await encodeImage(image, outputFormat);
      if (outputBytes + bytes.length > MAX_TOTAL_OUTPUT_BYTES) {
        throw new Error('转换后文件总大小超过 90 MiB');
      }
      output.push({ name: `${path.parse(file.name).name}.${outputExtension}`, bytes });
      outputBytes += bytes.length;
    } catch (error) {
      failures.push(`${file.name}：${error.message}`);
    }
  }
  if (!output.length) {
    throw new Error(failures.join('\n') || '没有图片转换成功');
  }
  return { output, failures };
}
