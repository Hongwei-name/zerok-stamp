import { createServer } from 'node:http';
import { createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import { finished } from 'node:stream/promises';
import path from 'node:path';
import archiver from 'archiver';
import yauzl from 'yauzl';
import { roles, stampPdf } from './pdf-stamp.js';
import { convertImageBatch } from './image-converter.js';

const maxPdf = 8 * 1024 * 1024;
const maxRequest = 128 * 1024 * 1024;
const maxExpanded = 95 * 1024 * 1024;
const maxContracts = 100;
const maxZipEntries = 1000;
const staticDirectory = path.resolve('dist');
const contentTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/vnd.microsoft.icon'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
]);
const validName = name => typeof name === 'string' &&
  !/[\\/:*?"<>|\x00-\x1f]/.test(name) && /\.pdf$/i.test(name);

async function expandUploads(uploads) {
  const files = [];
  let expandedBytes = 0;

  function reserve(size) {
    if (files.length >= maxContracts) throw new Error('每批最多处理 100 份 PDF，请分批上传');
    expandedBytes += size;
    if (expandedBytes > maxExpanded) throw new Error('解包后的 PDF 总大小超过 95 MiB，请分批上传');
  }

  for (const upload of uploads) {
    if (typeof upload?.name !== 'string' || typeof upload.data !== 'string') {
      throw new Error('上传文件格式无效');
    }
    const { name } = upload;
    const bytes = Buffer.from(upload.data, 'base64');
    if (validName(name)) {
      reserve(bytes.length);
      files.push({ name, bytes, positions: upload.positions });
      continue;
    }
    if (!/\.zip$/i.test(name)) throw new Error('请选择 PDF 或 ZIP 文件');

    let archive;
    let archiveFiles = 0;
    try {
      archive = await yauzl.fromBufferPromise(bytes, { lazyEntries: true, validateEntrySizes: true });
      if (archive.entryCount > maxZipEntries) throw new Error('ZIP 内条目超过 1000 个');
      for await (const entry of archive.eachEntry()) {
        if (!/\.pdf$/i.test(entry.fileName)) continue;
        const parts = entry.fileName.split('/');
        if (parts[0] === '__MACOSX' || parts.at(-1).startsWith('._')) continue;
        const pdfName = parts.at(-1);
        if (!validName(pdfName)) throw new Error('ZIP 中包含无效的 PDF 文件名');
        if (entry.uncompressedSize > maxPdf) throw new Error(`${pdfName} 超过单份 PDF 的 8 MiB 限制`);
        reserve(entry.uncompressedSize);
        const stream = await archive.openReadStreamPromise(entry);
        const chunks = [];
        for await (const chunk of stream) chunks.push(chunk);
        files.push({ name: pdfName, bytes: Buffer.concat(chunks) });
        archiveFiles++;
      }
      if (!archiveFiles) throw new Error('ZIP 中没有 PDF');
    } catch (error) {
      throw new Error(`${name}：${error.message}`);
    } finally {
      archive?.close();
    }
  }
  return files;
}

function checkDistinctNames(files) {
  const names = new Set();
  for (const file of files) {
    if (!validName(file.name)) throw new Error('批次包含无效的 PDF 文件名');
    const key = file.name.normalize('NFC').toLowerCase();
    if (names.has(key)) throw new Error(`批次包含重名文件：${file.name}`);
    names.add(key);
  }
}

async function batch(files, images, options) {
  checkDistinctNames(files);
  const output = [];
  const failures = [];
  for (const file of files) {
    try {
      if (file.bytes.length > maxPdf) throw new Error('原件超过 8 MiB 限制');
      const stamped = await stampPdf(file.bytes, images, { ...options, positions: file.positions });
      output.push({ name: file.name, bytes: Buffer.from(stamped) });
    } catch (error) {
      failures.push(`${file.name}：${error.message}`);
    }
  }
  return { output, failures };
}

async function zip(destination, output, failures, failureFile = '盖章失败.txt') {
  const archive = archiver('zip', { store: true });
  archive.on('error', error => destination.destroy(error));
  const done = finished(destination);
  archive.pipe(destination);
  for (const file of output) archive.append(file.bytes, { name: file.name });
  if (failures.length) archive.append(failures.join('\r\n'), { name: failureFile });
  await Promise.all([archive.finalize(), done]);
}

function json(response, status, payload) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(payload));
}

async function serveStatic(request, response) {
  const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  const target = pathname === '/'
    ? path.join(staticDirectory, 'index.html')
    : path.resolve(staticDirectory, `.${pathname}`);
  if (!target.startsWith(staticDirectory + path.sep) && target !== staticDirectory) {
    return json(response, 404, { error: '资源不存在' });
  }
  let bytes;
  let filePath = target;
  try {
    bytes = await fs.readFile(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
    if (!request.headers.accept?.includes('text/html')) {
      return json(response, 404, { error: '资源不存在' });
    }
    filePath = path.join(staticDirectory, 'index.html');
    bytes = await fs.readFile(filePath);
  }
  response.writeHead(200, {
    'Content-Type': contentTypes.get(path.extname(filePath)) ?? 'application/octet-stream',
    'Cache-Control': path.extname(filePath) === '.html' ? 'no-store' : 'public, max-age=3600',
  });
  response.end(bytes);
}

async function serve(request, response, allowedOrigins) {
  const origin = allowedOrigins.get(request.headers.host);
  if (!origin) {
    return json(response, 403, { error: '访问地址未配置' });
  }
  if (request.method === 'GET' && request.url === '/') {
    await serveStatic(request, response);
    return;
  }
  if (request.method === 'GET' && request.url === '/favicon.ico') {
    response.writeHead(200, { 'Content-Type': 'image/vnd.microsoft.icon', 'Cache-Control': 'no-store' });
    response.end(await fs.readFile(new URL('./favicon.ico', import.meta.url)));
    return;
  }
  if (request.method === 'GET' && request.url?.startsWith('/pdfjs/')) {
    const asset = request.url.slice('/pdfjs/'.length);
    const module = /^build\/pdf(?:\.worker)?\.min\.mjs$/.test(asset);
    if (!module && !/^(?:cmaps\/[\w-]+\.bcmap|standard_fonts\/[\w.-]+\.(?:pfb|ttf))$/.test(asset)) {
      return json(response, 404, { error: '资源不存在' });
    }
    try {
      const bytes = await fs.readFile(new URL('./node_modules/pdfjs-dist/' + asset, import.meta.url));
      response.writeHead(200, {
        'Content-Type': module ? 'text/javascript; charset=utf-8' : 'application/octet-stream',
        'Cache-Control': 'public, max-age=3600',
      });
      response.end(bytes);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return json(response, 404, { error: '资源不存在' });
    }
    return;
  }
  if (request.method === 'GET') {
    await serveStatic(request, response);
    return;
  }
  if (request.method !== 'POST' || !['/stamp', '/import', '/convert'].includes(request.url)) {
    return json(response, 404, { error: '页面不存在' });
  }
  if ((request.headers.origin && request.headers.origin !== origin) ||
      !request.headers['content-type']?.startsWith('application/json')) {
    return json(response, 403, { error: '仅支持本页面提交' });
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > maxRequest) {
      request.resume();
      return json(response, 413, { error: '批次超过 128 MiB，请分批处理' });
    }
    chunks.push(chunk);
  }
  const { files, images, options, format } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!Array.isArray(files) || !files.length || files.length > maxContracts) throw new Error('请选择 1–100 个 PDF 或 ZIP 文件');
  if (request.url === '/convert') {
    const result = await convertImageBatch(files, format);
    response.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="converted-files.zip"',
      'X-Converted-Count': String(result.output.length),
      'X-Failed-Count': String(result.failures.length),
      'Cache-Control': 'no-store',
    });
    await zip(response, result.output, result.failures, '转换失败.txt');
    return;
  }
  const contracts = await expandUploads(files);
  if (request.url === '/import') {
    checkDistinctNames(contracts);
    return json(response, 200, contracts.map(file => ({ name: file.name, data: file.bytes.toString('base64') })));
  }
  const stampImages = Object.fromEntries([...roles, 'seam'].filter(role => images?.[role])
    .map(role => [role, Buffer.from(images[role], 'base64')]));
  const result = await batch(contracts, stampImages, options);
  if (!result.output.length) return json(response, 422, { error: result.failures.join('\n') });
  response.writeHead(200, {
    'Content-Type': 'application/zip',
    'Content-Disposition': 'attachment; filename="stamped-files.zip"',
    'X-Stamped-Count': String(result.output.length),
    'X-Failed-Count': String(result.failures.length),
    'Cache-Control': 'no-store',
  });
  await zip(response, result.output, result.failures);
}

async function cli() {
  const names = (await fs.readdir('input', { withFileTypes: true }))
    .filter(entry => entry.isFile() && validName(entry.name)).map(entry => entry.name);
  if (!names.length) throw new Error('input 目录内没有 PDF');
  const files = await Promise.all(names.map(async name => ({ name, bytes: await fs.readFile(path.join('input', name)) })));
  const result = await batch(files, { PARTY_A_OFFICIAL: await fs.readFile('stamp.png') }, {});
  for (const failure of result.failures) console.error(failure);
  if (!result.output.length) throw new Error('没有合同成功盖章');
  await fs.mkdir('output', { recursive: true });
  for (const file of result.output) await fs.writeFile(path.join('output', file.name), file.bytes);
  await zip(createWriteStream('stamped-files.zip'), result.output, result.failures);
  console.log(`已盖章 ${result.output.length} 份，已输出 stamped-files.zip`);
  if (result.failures.length) process.exitCode = 1;
}

if (process.argv.includes('--cli')) {
  cli().catch(error => { console.error(error.message); process.exitCode = 1; });
} else {
  const port = Number(process.env.STAMP_PORT ?? 3177);
  const host = process.env.STAMP_HOST ?? '127.0.0.1';
  const allowedOrigins = new Map([
    [`127.0.0.1:${port}`, `http://127.0.0.1:${port}`],
    [`localhost:${port}`, `http://localhost:${port}`],
    ['127.0.0.1:5173', 'http://127.0.0.1:5173'],
    ['localhost:5173', 'http://localhost:5173'],
  ]);
  if (process.env.STAMP_ORIGIN) {
    const url = new URL(process.env.STAMP_ORIGIN);
    if (!['http:', 'https:'].includes(url.protocol) || url.href !== url.origin + '/') {
      throw new Error('STAMP_ORIGIN 必须是 HTTP 或 HTTPS 站点地址，不含路径、参数或账号信息');
    }
    allowedOrigins.set(url.host, url.origin);
  }
  const server = createServer((request, response) => {
    serve(request, response, allowedOrigins).catch(error => {
      if (response.headersSent) response.destroy(error);
      else json(response, 400, { error: error.message });
    });
  });
  server.listen(port, host, () => console.log(`批量盖章服务监听 ${host}:${port}`));
}
