import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const project = fileURLToPath(new URL('.', import.meta.url));
const apiTarget = process.env.STAMP_API_TARGET ??
  path.resolve(project, '../邕宁人力资源主系统/yongning/ds-nacos/api-server/target');
const java = process.env.STAMP_JAVA ?? (process.platform === 'win32' ? 'D:/jdk/jdk-17.0.21+9/bin/java.exe' : 'java');
export const roles = ['PARTY_A_OFFICIAL', 'PARTY_B_OFFICIAL', 'PARTY_A_REPRESENTATIVE'];

async function runPdfBox(args) {
  const classpath = [path.join(apiTarget, 'classes'), path.join(apiTarget, 'lib', '*')].join(path.delimiter);
  let stdout;
  try {
    ({ stdout } = await run(java, [
      '-Xmx512m', '-Dfile.encoding=UTF-8', '-Djava.awt.headless=true',
      '-cp', classpath, path.join(project, 'VerifyStamp.java'), ...args,
    ], { timeout: 120000, windowsHide: true }));
  } catch (error) {
    console.error(error.stderr || error.message);
    throw new Error('无法运行 PDFBox，请检查 JDK 17 和 api-server 的编译输出');
  }
  return stdout.split(/\r?\n/).find(line => line.startsWith('RESULT:'))?.slice(7);
}

function validRoleAndPage(mark) {
  return Number.isInteger(mark?.page) && mark.page >= 1 && mark.page <= 100 && roles.includes(mark.role);
}

export async function verifiedStamp(original, images, {
  rules = [], requireSeam = true, size = 120, bottom = 40, positions = [],
} = {}) {
  if (!Number.isFinite(size) || size < 40 || size > 220 || !Number.isFinite(bottom) || bottom < 0) {
    throw new Error('主章尺寸应为 40–220 pt，底边距应为非负数');
  }
  if (!Array.isArray(rules) || rules.length > 20 || rules.some(rule => !validRoleAndPage(rule))) {
    throw new Error('模板最多支持 20 条章位规则，请检查页码和角色');
  }
  if (!Array.isArray(positions) || positions.length > 100 || positions.some(mark =>
    !validRoleAndPage(mark) || !Number.isFinite(mark.x) || mark.x < 0 || mark.x > 1 ||
    !Number.isFinite(mark.y) || mark.y < 0 || mark.y > 1 || !Number.isFinite(mark.size) ||
    mark.size < 40 || mark.size > 220)) {
    throw new Error('手动章位无效，每份合同最多可放置 100 枚章');
  }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pdf-batch-stamp-'));
  try {
    const source = path.join(dir, 'source.pdf');
    const output = path.join(dir, 'output.pdf');
    await Promise.all([
      fs.writeFile(source, original),
      ...[...roles, 'seam'].filter(role => images[role]?.length)
        .map(role => fs.writeFile(path.join(dir, role + '.img'), images[role])),
    ]);
    const result = await runPdfBox([
      source, output, String(requireSeam), String(size), String(bottom),
      String(rules.length), ...rules.flatMap(rule => [String(rule.page), rule.role]),
      ...positions.flatMap(mark => [String(mark.page), mark.role, String(mark.x), String(mark.y), String(mark.size)]),
    ]);
    if (result !== 'VERIFIED') throw new Error(result || '主系统校验器没有返回结果');
    return await fs.readFile(output);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}
