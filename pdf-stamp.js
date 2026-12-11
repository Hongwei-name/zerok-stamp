import {
  PDFDocument, clip, concatTransformationMatrix, endPath,
  popGraphicsState, pushGraphicsState, rectangle,
} from 'pdf-lib';

const partyA = 'PARTY_A_OFFICIAL';
export const roles = [partyA, 'PARTY_B_OFFICIAL', 'PARTY_A_REPRESENTATIVE'];
const imageNames = {
  [partyA]: '甲方公章',
  PARTY_B_OFFICIAL: '乙方公章',
  PARTY_A_REPRESENTATIVE: '甲方代表章',
  seam: '骑缝章',
};
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const clamp = (value, max) => Math.min(Math.max(value, 0), max);

function visiblePage(page) {
  const crop = page.getCropBox();
  const media = page.getMediaBox();
  const left = Math.max(crop.x, media.x);
  const bottom = Math.max(crop.y, media.y);
  const right = Math.min(crop.x + crop.width, media.x + media.width);
  const top = Math.min(crop.y + crop.height, media.y + media.height);
  const width = right - left;
  const height = top - bottom;
  if (!(width > 0 && height > 0)) throw new Error('PDF 页面尺寸无效');
  switch ((page.getRotation().angle % 360 + 360) % 360) {
    case 90: return { width: height, height: width, matrix: [0, 1, -1, 0, right, bottom] };
    case 180: return { width, height, matrix: [-1, 0, 0, -1, right, top] };
    case 270: return { width: height, height: width, matrix: [0, -1, 1, 0, left, top] };
    default: return { width, height, matrix: [1, 0, 0, 1, left, bottom] };
  }
}

function drawSeam(page, view, image, index, count) {
  const ratio = image.width / image.height;
  const height = Math.min(122, view.height * 0.18, view.width * 0.1 * count / ratio);
  const width = height * ratio;
  const slice = width / count;
  const y = (view.height - height) / 2;
  page.pushOperators(pushGraphicsState(), rectangle(view.width - slice, y, slice, height), clip(), endPath());
  page.drawImage(image, { x: view.width - slice * (index + 1), y, width, height });
  page.pushOperators(popGraphicsState());
}

function drawMain(page, view, image, index, size, bottom) {
  const margin = view.width * 0.14;
  const gap = Math.max(20, view.width / 22);
  const innerWidth = view.width - margin * 2;
  const slot = Math.min(size, innerWidth);
  const columns = Math.floor((innerWidth + gap) / (slot + gap));
  const { width, height } = image.scale(slot / Math.max(image.width, image.height));
  const y = bottom + Math.floor(index / columns) * (slot + gap);
  if (y + height > view.height) throw new Error('页面容不下当前尺寸和底边距的印章');
  const x = view.width - margin - (index % columns) * (slot + gap) - width;
  page.drawImage(image, { x, y, width, height });
}

function drawManual(page, view, image, mark) {
  const scale = Math.min(mark.size / Math.max(image.width, image.height),
    view.width / image.width, view.height / image.height);
  const { width, height } = image.scale(scale);
  const x = clamp(mark.x * view.width - width / 2, view.width - width);
  const y = clamp((1 - mark.y) * view.height - height / 2, view.height - height);
  page.drawImage(image, { x, y, width, height });
}

export async function stampPdf(original, images, {
  rules = [], requireSeam = true, size = 120, bottom = 40, positions = [],
} = {}) {
  if (!Number.isFinite(size) || size < 40 || size > 220 || !Number.isFinite(bottom) || bottom < 0) {
    throw new Error('主章尺寸应为 40–220 pt，底边距应为非负数');
  }
  let pdf;
  try {
    pdf = await PDFDocument.load(original, { updateMetadata: false });
  } catch {
    throw new Error('无法打开 PDF，请检查文件是否损坏或加密');
  }
  const pages = pdf.getPages();
  if (pages.length < 1 || pages.length > 100) throw new Error('每份 PDF 支持 1–100 页');
  const validPlacement = mark => Number.isInteger(mark?.page) &&
    mark.page >= 1 && mark.page <= pages.length && roles.includes(mark.role);
  if (!Array.isArray(rules) || rules.length > 20 || rules.some(rule => !validPlacement(rule))) {
    throw new Error('模板最多支持 20 条章位，请检查页码和章类型');
  }
  if (!Array.isArray(positions) || positions.length > 100 || positions.some(mark =>
    !validPlacement(mark) || !Number.isFinite(mark.x) || mark.x < 0 || mark.x > 1 ||
    !Number.isFinite(mark.y) || mark.y < 0 || mark.y > 1 ||
    !Number.isFinite(mark.size) || mark.size < 40 || mark.size > 220)) {
    throw new Error('手动章位无效，每份 PDF 最多可放置 100 枚章');
  }

  const embedded = new Map();
  async function getImage(role) {
    if (embedded.has(role)) return embedded.get(role);
    const bytes = images[role];
    if (!bytes?.length) throw new Error('请上传' + imageNames[role] + '图片');
    if (bytes.length > 8 * 1024 * 1024) throw new Error('单张印章图片不能超过 8 MiB');
    let image;
    try {
      if (bytes.subarray(0, pngSignature.length).equals(pngSignature)) image = await pdf.embedPng(bytes);
      else image = await pdf.embedJpg(Uint8Array.from(bytes));
    } catch {
      throw new Error('无法读取' + imageNames[role] + '图片，请使用 PNG 或 JPEG');
    }
    embedded.set(role, image);
    return image;
  }

  const automatic = rules.length ? rules : [{ page: pages.length, role: partyA }];
  const seam = requireSeam && pages.length > 1 ? await getImage(images.seam?.length ? 'seam' : partyA) : null;
  for (const [index, page] of pages.entries()) {
    const pageNumber = index + 1;
    const marks = positions.filter(mark => mark.page === pageNumber);
    const defaults = positions.length ? [] : automatic.filter(mark => mark.page === pageNumber);
    if (!seam && !marks.length && !defaults.length) continue;

    const view = visiblePage(page);
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...view.matrix));
    if (seam) drawSeam(page, view, seam, index, pages.length);
    for (const [slot, mark] of defaults.entries()) drawMain(page, view, await getImage(mark.role), slot, size, bottom);
    for (const mark of marks) drawManual(page, view, await getImage(mark.role), mark);
    page.pushOperators(popGraphicsState());
  }
  return pdf.save();
}
