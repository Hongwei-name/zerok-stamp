import { useEffect, useRef, useState } from 'react';
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist/build/pdf.mjs';
import { ChevronLeft, ChevronRight, FileText } from 'lucide-react';
import { Button } from '../../components/ui/button.tsx';
import { Input } from '../../components/ui/input.tsx';
import styles from '../../styles/Stamp.module.css';

const MAX_PAGES = 100;
const MAX_PAGE_PIXELS = 1_500_000;
const MAX_DOCUMENT_PIXELS = 48_000_000;
const MIN_MARK_SIZE = 40;
const MAX_MARK_SIZE = 220;

GlobalWorkerOptions.workerSrc = '/pdfjs/build/pdf.worker.min.mjs';

function decodeBase64(value) {
  if (Uint8Array.fromBase64) {
    return Uint8Array.fromBase64(value);
  }
  const decoded = atob(value);
  return Uint8Array.from(decoded, character => character.charCodeAt(0));
}

function getPoint(event, element) {
  const bounds = element.getBoundingClientRect();
  return {
    x: Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)),
    y: Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height)),
  };
}

function getMarkStyle(mark, image, page) {
  if (image.width === 0 || image.height === 0) {
    return {};
  }
  const scale = Math.min(
    mark.size / Math.max(image.width, image.height),
    page.width / image.width,
    page.height / image.height,
  );
  const width = image.width * scale / page.width;
  const height = image.height * scale / page.height;
  return {
    width: `${width * 100}%`,
    height: `${height * 100}%`,
    left: `${Math.min(1 - width, Math.max(0, mark.x - width / 2)) * 100}%`,
    top: `${Math.min(1 - height, Math.max(0, mark.y - height / 2)) * 100}%`,
  };
}

function PdfPage({
  page,
  pageNumber,
  marks,
  stampPreviews,
  selectedMarkId,
  role,
  markSize,
  onAddMark,
  onSelectMark,
  onUpdateMark,
  onRemoveMark,
  onPageRef,
  onMessage,
}) {
  const canvasRef = useRef(null);
  const sheetRef = useRef(null);
  const drag = useRef(null);
  const viewport = page.renderViewport;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return undefined;
    }
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext('2d', { alpha: false });
    const renderTask = page.pdfPage.render({ canvasContext: context, viewport });
    renderTask.promise.catch(error => {
      if (error.name !== 'RenderingCancelledException') {
        onMessage('无法绘制 PDF 页面');
      }
    });
    return () => renderTask.cancel();
  }, [page, viewport, onMessage]);

  function addMark(event) {
    if (event.target !== event.currentTarget) {
      return;
    }
    const image = stampPreviews[role];
    if (!image) {
      onMessage('请先上传所选印章图片');
      return;
    }
    const point = getPoint(event, event.currentTarget);
    onAddMark({
      page: pageNumber,
      role,
      size: Math.min(MAX_MARK_SIZE, Math.max(MIN_MARK_SIZE, markSize)),
      ...point,
    });
  }

  function startDrag(event, mark) {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onSelectMark(mark);
    const point = getPoint(event, sheetRef.current);
    drag.current = {
      id: mark.id,
      pointerId: event.pointerId,
      dx: mark.x - point.x,
      dy: mark.y - point.y,
    };
    sheetRef.current.setPointerCapture(event.pointerId);
  }

  function moveDrag(event) {
    if (!drag.current || drag.current.pointerId !== event.pointerId) {
      return;
    }
    const point = getPoint(event, sheetRef.current);
    const mark = marks.find(item => item.id === drag.current.id);
    if (!mark) {
      return;
    }
    onUpdateMark({
      ...mark,
      x: Math.min(1, Math.max(0, point.x + drag.current.dx)),
      y: Math.min(1, Math.max(0, point.y + drag.current.dy)),
    });
  }

  function endDrag(event) {
    if (drag.current?.pointerId === event.pointerId) {
      drag.current = null;
    }
  }

  function moveWithKeyboard(event, mark) {
    const directions = {
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
    };
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      onRemoveMark(mark);
      return;
    }
    const direction = directions[event.key];
    if (!direction) {
      return;
    }
    event.preventDefault();
    onSelectMark(mark);
    const step = event.shiftKey ? 0.02 : 0.005;
    onUpdateMark({
      ...mark,
      x: Math.min(1, Math.max(0, mark.x + direction[0] * step)),
      y: Math.min(1, Math.max(0, mark.y + direction[1] * step)),
    });
  }

  return (
    <section
      className={styles.pdfSheet}
      ref={element => {
        sheetRef.current = element;
        onPageRef(pageNumber, element);
      }}
      style={{ aspectRatio: `${page.width} / ${page.height}` }}
      aria-label={`合同第 ${pageNumber} 页`}
      onClick={addMark}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
    >
      <canvas className={styles.pdfCanvas} ref={canvasRef} />
      {marks.filter(mark => mark.page === pageNumber).map(mark => {
        const image = stampPreviews[mark.role];
        if (!image || image.width === 0 || image.height === 0) {
          return null;
        }
        const isSelected = selectedMarkId === mark.id;
        return (
          <div
            className={`${styles.mark} ${isSelected ? styles.markSelected : ''}`}
            key={mark.id}
            style={getMarkStyle(mark, image, page)}
          >
            <button
              type="button"
              className={styles.markImage}
              aria-label={`${mark.role}，拖动或用方向键移动`}
              aria-pressed={isSelected}
              onPointerDown={event => startDrag(event, mark)}
              onClick={event => {
                event.stopPropagation();
                onSelectMark(mark);
              }}
              onKeyDown={event => moveWithKeyboard(event, mark)}
            >
              <img src={image.url} alt="" draggable="false" />
            </button>
            <button
              type="button"
              className={styles.markDelete}
              aria-label="删除印章"
              onPointerDown={event => event.stopPropagation()}
              onClick={event => {
                event.stopPropagation();
                onRemoveMark(mark);
              }}
            >
              ×
            </button>
          </div>
        );
      })}
    </section>
  );
}

function PdfPreview({
  document,
  stampImages,
  marks,
  role,
  markSize,
  selectedMarkId,
  onAddMark,
  onSelectMark,
  onUpdateMark,
  onRemoveMark,
  previewStatus,
  onPreviewStatus,
  onActivePageChange,
}) {
  const [pages, setPages] = useState([]);
  const [activePage, setActivePage] = useState(1);
  const [pageInput, setPageInput] = useState(1);
  const [stampPreviews, setStampPreviews] = useState({});
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const pageElements = useRef(new Map());
  const scrollFrame = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const previews = Object.fromEntries(
      Object.entries(stampImages)
        .filter(([, file]) => file)
        .map(([imageRole, file]) => [
          imageRole,
          { url: URL.createObjectURL(file), width: 0, height: 0 },
        ]),
    );
    setStampPreviews(previews);
    for (const [imageRole, preview] of Object.entries(previews)) {
      const image = new Image();
      image.src = preview.url;
      image.decode().then(() => {
        if (cancelled) {
          return;
        }
        setStampPreviews(previous => ({
          ...previous,
          [imageRole]: { ...previous[imageRole], width: image.naturalWidth, height: image.naturalHeight },
        }));
      }).catch(() => onPreviewStatus('无法读取印章图片，请选择 PNG 或 JPEG'));
    }
    return () => {
      cancelled = true;
      Object.values(previews).forEach(preview => URL.revokeObjectURL(preview.url));
    };
  }, [stampImages, onPreviewStatus]);

  useEffect(() => {
    if (!document) {
      setPages([]);
      setActivePage(1);
      setPageInput(1);
      setLoading(false);
      setLoadError('');
      return undefined;
    }
    let cancelled = false;
    let pdfTask;
    setPages([]);
    setActivePage(1);
    setPageInput(1);
    setLoading(true);
    setLoadError('');
    onPreviewStatus('');

    async function loadPdf() {
      try {
        const data = document.source
          ? new Uint8Array(await document.source.arrayBuffer())
          : decodeBase64(document.data);
        if (cancelled) {
          return;
        }
        pdfTask = getDocument({
          data,
          isEvalSupported: false,
          enableXfa: false,
          cMapUrl: '/pdfjs/cmaps/',
          cMapPacked: true,
          standardFontDataUrl: '/pdfjs/standard_fonts/',
        });
        const pdf = await pdfTask.promise;
        if (pdf.numPages < 1 || pdf.numPages > MAX_PAGES) {
          throw new Error('每份 PDF 支持 1–100 页');
        }
        const maxPixels = Math.min(MAX_PAGE_PIXELS, MAX_DOCUMENT_PIXELS / pdf.numPages);
        const nextPages = await Promise.all(
          Array.from({ length: pdf.numPages }, async (_, index) => {
            const pdfPage = await pdf.getPage(index + 1);
            const baseViewport = pdfPage.getViewport({ scale: 1 });
            const scale = Math.min(1.45, Math.sqrt(maxPixels / (baseViewport.width * baseViewport.height)));
            return {
              number: index + 1,
              width: baseViewport.width,
              height: baseViewport.height,
              pdfPage,
              renderViewport: pdfPage.getViewport({ scale }),
            };
          }),
        );
        if (cancelled) {
          return;
        }
        setPages(nextPages);
        const pageNumber = Math.min(document.lastPage ?? 1, nextPages.length);
        setActivePage(pageNumber);
        setPageInput(pageNumber);
        setLoading(false);
      } catch (error) {
        if (cancelled) {
          return;
        }
        setLoading(false);
        setLoadError('无法加载合同预览');
        onPreviewStatus(error.name === 'PasswordException' ? '暂不支持加密 PDF 预览' : error.message);
      }
    }

    loadPdf();
    return () => {
      cancelled = true;
      if (pdfTask) {
        pdfTask.destroy().catch(() => {});
      }
    };
  }, [document?.name, document?.data, document?.source, onPreviewStatus]);

  useEffect(() => {
    return () => cancelAnimationFrame(scrollFrame.current);
  }, []);

  function goToPage(number) {
    const pageNumber = Math.min(pages.length, Math.max(1, number));
    const element = pageElements.current.get(pageNumber);
    if (!element) {
      return;
    }
    element.scrollIntoView({ block: 'start', behavior: 'smooth' });
    setActivePage(pageNumber);
    setPageInput(pageNumber);
    onActivePageChange(pageNumber);
  }

  function updateActivePage(event) {
    if (scrollFrame.current) {
      return;
    }
    const stage = event.currentTarget;
    scrollFrame.current = requestAnimationFrame(() => {
      scrollFrame.current = 0;
      const stageBounds = stage.getBoundingClientRect();
      const targetLine = stageBounds.top + Math.min(120, stageBounds.height / 3);
      const currentPage = [...pageElements.current.entries()]
        .find(([, element]) => element.getBoundingClientRect().bottom > targetLine)?.[0] ?? pages.length;
      setActivePage(currentPage);
      setPageInput(currentPage);
      onActivePageChange(currentPage);
    });
  }

  useEffect(() => {
    if (pages.length === 0 || document?.lastPage <= 1) {
      return undefined;
    }
    const frame = requestAnimationFrame(() => goToPage(document.lastPage));
    return () => cancelAnimationFrame(frame);
  }, [pages, document?.name]);

  function addPosition(mark) {
    if (marks.length >= 100) {
      onPreviewStatus('每份合同最多可放置 100 枚章');
      return;
    }
    onAddMark(mark);
  }

  return (
    <section className={styles.previewPanel}>
      <div className={styles.previewHeader}>
        <div>
          <h2>文件预览</h2>
          <p>{document?.name ?? '选择 PDF 或 ZIP 文件'}</p>
        </div>
        <div className={styles.pageTools}>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="上一页"
            disabled={!pages.length || activePage <= 1}
            onClick={() => goToPage(activePage - 1)}
          >
            <ChevronLeft size={17} />
          </Button>
          <label className={styles.pageInputLabel}>
            第
            <Input
              type="number"
              min="1"
              max={pages.length || 1}
              value={pageInput}
              disabled={!pages.length}
              aria-label="页码"
              onChange={event => setPageInput(event.target.value)}
              onBlur={() => goToPage(Number(pageInput) || 1)}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  goToPage(Number(pageInput) || 1);
                }
              }}
            />
            页 / {pages.length}
          </label>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="下一页"
            disabled={!pages.length || activePage >= pages.length}
            onClick={() => goToPage(activePage + 1)}
          >
            <ChevronRight size={17} />
          </Button>
        </div>
      </div>
      <div className={styles.previewHint}>
        <span>点击页面放章，拖动或用方向键调整位置</span>
        <span>{activePage} / {pages.length || 0}</span>
      </div>
      <div className={styles.previewStatus} role="status" aria-live="polite">
        {loading ? '正在加载 PDF…' : loadError || previewStatus}
      </div>
      <div className={styles.stage} onScroll={updateActivePage}>
        {pages.length > 0 ? pages.map(page => (
          <PdfPage
            key={`${document.name}-${page.number}`}
            page={page}
            pageNumber={page.number}
            marks={marks}
            stampPreviews={stampPreviews}
            selectedMarkId={selectedMarkId}
            role={role}
            markSize={markSize}
            onAddMark={addPosition}
            onSelectMark={onSelectMark}
            onUpdateMark={onUpdateMark}
            onRemoveMark={onRemoveMark}
            onPageRef={(pageNumber, element) => {
              if (element) {
                pageElements.current.set(pageNumber, element);
              } else {
                pageElements.current.delete(pageNumber);
              }
            }}
            onMessage={onPreviewStatus}
          />
        )) : (
          <div className={styles.previewEmpty}>
            <FileText size={32} strokeWidth={1.5} />
            <span>{loading ? '正在打开合同…' : '暂无预览'}</span>
          </div>
        )}
      </div>
    </section>
  );
}

export default PdfPreview;
