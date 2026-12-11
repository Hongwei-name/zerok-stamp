import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { decodeIco, isIco } from 'icojs';
import { convertImageBatch } from '../image-converter.js';

function encode(bytes) {
  return Buffer.from(bytes).toString('base64');
}

test('converts SVG input to PNG', async () => {
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><rect width="12" height="12" fill="#ff8796"/></svg>',
  );
  const result = await convertImageBatch([{ name: 'mark.svg', data: encode(svg) }], 'png');
  const metadata = await sharp(result.output[0].bytes).metadata();
  assert.equal(result.output[0].name, 'mark.png');
  assert.equal(metadata.format, 'png');
});

test('creates a multi-size ICO from raster input', async () => {
  const png = await sharp({
    create: {
      width: 16,
      height: 16,
      channels: 4,
      background: { r: 255, g: 135, b: 150, alpha: 1 },
    },
  }).png().toBuffer();
  const result = await convertImageBatch([{ name: 'mark.png', data: encode(png) }], 'ico');
  const ico = result.output[0].bytes;
  const frames = await decodeIco(ico, 'image/png');
  assert.equal(isIco(ico), true);
  assert.deepEqual(frames.map(frame => frame.width), [16, 32, 48, 64, 128, 256]);
  const pngResult = await convertImageBatch([{ name: 'mark.ico', data: encode(ico) }], 'png');
  assert.equal((await sharp(pngResult.output[0].bytes).metadata()).format, 'png');
});

test('supports the advertised raster formats', async () => {
  const source = await sharp({
    create: {
      width: 8,
      height: 8,
      channels: 4,
      background: { r: 255, g: 135, b: 150, alpha: 1 },
    },
  }).png().toBuffer();
  const inputFormats = [
    ['image.jpg', await sharp(source).jpeg().toBuffer()],
    ['image.webp', await sharp(source).webp().toBuffer()],
    ['image.gif', await sharp(source).gif().toBuffer()],
    ['image.tif', await sharp(source).tiff().toBuffer()],
    ['image.avif', await sharp(source).avif().toBuffer()],
  ];
  for (const [name, bytes] of inputFormats) {
    const result = await convertImageBatch([{ name, data: encode(bytes) }], 'png');
    assert.equal((await sharp(result.output[0].bytes).metadata()).format, 'png');
  }
  for (const format of ['jpg', 'webp', 'gif', 'tif', 'avif']) {
    const result = await convertImageBatch([{ name: 'image.png', data: encode(source) }], format);
    const metadata = await sharp(result.output[0].bytes).metadata();
    const expectedFormat = {
      avif: 'heif',
      jpg: 'jpeg',
      tif: 'tiff',
    }[format] ?? format;
    assert.equal(metadata.format, expectedFormat);
  }
});

test('rejects unsupported formats and duplicate output names', async () => {
  await assert.rejects(
    () => convertImageBatch([{ name: 'mark.bmp', data: encode(Buffer.from('bmp')) }], 'png'),
    /不支持此输入格式/,
  );
  const png = await sharp({
    create: { width: 1, height: 1, channels: 3, background: '#fff' },
  }).png().toBuffer();
  await assert.rejects(
    () => convertImageBatch([
      { name: 'mark.png', data: encode(png) },
      { name: 'mark.jpg', data: encode(png) },
    ], 'webp'),
    /批次包含重名文件/,
  );
});
