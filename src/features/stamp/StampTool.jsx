import { useCallback, useMemo, useRef, useState } from 'react';
import { FilePlus2, FileSignature, Settings2 } from 'lucide-react';
import { Card, CardContent } from '../../components/ui/card.tsx';
import { Button } from '../../components/ui/button.tsx';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '../../components/ui/sheet.tsx';
import useDeviceLayout from '../../hooks/useDeviceLayout.js';
import PdfPreview from './PdfPreview.jsx';
import StampControls from './StampControls.jsx';
import styles from '../../styles/Stamp.module.css';

const MAX_SOURCE_FILES = 100;
const MAX_SOURCE_BYTES = 95 * 1024 * 1024;
const MAX_PDF_BYTES = 8 * 1024 * 1024;
const MAX_STAMP_BYTES = 8 * 1024 * 1024;
const MAX_REQUEST_CHARS = 126 * 1024 * 1024;
const MIN_MARK_SIZE = 40;
const MAX_MARK_SIZE = 220;
const ACCEPTED_DOCUMENTS = '.pdf,.zip,application/pdf,application/zip,application/x-zip-compressed';
const ROLE_NAMES = {
  甲方公章: 'PARTY_A_OFFICIAL',
  乙方公章: 'PARTY_B_OFFICIAL',
  甲方代表章: 'PARTY_A_REPRESENTATIVE',
};
const STAMP_ROLES = Object.values(ROLE_NAMES);
const DEFAULT_OPTIONS = { rules: '', requireSeam: true, size: 120, bottom: 40 };

function readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error(`无法读取 ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (response.ok) {
    return response;
  }
  const result = await response.json();
  throw new Error(result.error || '请求失败');
}

function validateSourceFiles(files) {
  if (files.length > MAX_SOURCE_FILES) {
    throw new Error('单批最多选择 100 个文件');
  }
  const totalBytes = files.reduce((total, file) => total + file.size, 0);
  if (totalBytes > MAX_SOURCE_BYTES) {
    throw new Error('单批文件总大小不能超过 95 MiB');
  }
  const allPdfs = files.every(file => /\.pdf$/i.test(file.name));
  if (allPdfs && files.some(file => file.size > MAX_PDF_BYTES)) {
    throw new Error('单份 PDF 不能超过 8 MiB');
  }
}

function parseRules(value) {
  return value.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const [page, label, extra] = line.split(/\s+/);
    if (!/^\d+$/.test(page) || !Object.hasOwn(ROLE_NAMES, label) || extra) {
      throw new Error(`章位格式有误：${line}`);
    }
    return { page: Number(page), role: ROLE_NAMES[label] };
  });
}

function prepareMark(mark) {
  const { id, ...position } = mark;
  return position;
}

function DesktopStampLayout({ controls, preview }) {
  return (
    <div className={styles.desktopStampLayout}>
      <aside className={styles.desktopControls}>{controls}</aside>
      {preview}
    </div>
  );
}

function MobileStampLayout({
  controls,
  preview,
  documents,
  currentDocument,
  onChooseDocument,
  onImportFiles,
  onSubmit,
  loading,
  submitting,
  status,
  statusIsError,
}) {
  const fileInput = useRef(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className={styles.mobileStampLayout}>
      <div className={styles.mobileDocumentToolbar}>
        <div className={styles.mobileDocumentMeta}>
          <strong>{currentDocument?.name ?? '合同文件'}</strong>
          <span>{documents.length ? `${documents.length} 份合同` : '选择 PDF 或 ZIP 文件'}</span>
        </div>
        {documents.length > 1 && (
          <select
            className={styles.mobileDocumentSelect}
            aria-label="当前合同"
            value={currentDocument?.name ?? ''}
            onChange={event => onChooseDocument(event.target.value)}
          >
            {documents.map(document => (
              <option key={document.name} value={document.name}>{document.name}</option>
            ))}
          </select>
        )}
        <input
          ref={fileInput}
          className={styles.mobileFileInput}
          type="file"
          accept={ACCEPTED_DOCUMENTS}
          multiple
          aria-label="选择 PDF 或 ZIP 文件"
          onChange={event => {
            onImportFiles(event.target.files);
            event.target.value = '';
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={loading || submitting}
          onClick={() => fileInput.current?.click()}
        >
          <FilePlus2 size={16} />
          选择
        </Button>
      </div>
      {preview}
      <div className={styles.mobileActionDock}>
        <div
          className={`${styles.mobileActionStatus} ${statusIsError ? styles.mobileActionError : ''}`}
          role="status"
          aria-live="polite"
        >
          {loading ? '正在读取文件…' : status || (documents.length ? `${documents.length} 份合同已就绪` : '选择合同后开始盖章')}
        </div>
        <div className={styles.mobileActionButtons}>
          <Button type="button" variant="outline" onClick={() => setSettingsOpen(true)}>
            <Settings2 size={16} />
            设置
          </Button>
          <Button type="button" disabled={!documents.length || loading || submitting} onClick={onSubmit}>
            {submitting ? '正在盖章…' : '批量盖章并下载'}
          </Button>
        </div>
      </div>
      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <SheetContent side="bottom" className={styles.mobileSettingsSheet}>
          <SheetHeader>
            <SheetTitle>盖章设置</SheetTitle>
            <SheetDescription>印章图片、章位和模板</SheetDescription>
          </SheetHeader>
          <div className={styles.mobileSettingsScroll}>{controls}</div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function StampTool() {
  const isDesktop = useDeviceLayout();
  const [documents, setDocuments] = useState([]);
  const [currentName, setCurrentName] = useState('');
  const [stampImages, setStampImages] = useState({});
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [role, setRole] = useState('PARTY_A_OFFICIAL');
  const [manualSize, setManualSize] = useState(120);
  const [selectedMarkId, setSelectedMarkId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState('');
  const [statusIsError, setStatusIsError] = useState(false);
  const [previewStatus, setPreviewStatus] = useState('');
  const markSequence = useRef(0);
  const importTicket = useRef(0);

  const currentDocument = useMemo(
    () => documents.find(document => document.name === currentName),
    [documents, currentName],
  );
  const selectedMark = currentDocument?.positions.find(mark => mark.id === selectedMarkId);

  const setPreviewMessage = useCallback(message => {
    setPreviewStatus(message);
  }, []);

  const updateDocument = useCallback((name, updater) => {
    setDocuments(previous => previous.map(document => {
      if (document.name !== name) {
        return document;
      }
      return updater(document);
    }));
  }, []);

  async function importFiles(fileList) {
    const ticket = ++importTicket.current;
    const files = [...fileList];
    setStatus('');
    setStatusIsError(false);
    setPreviewStatus('');
    if (files.length === 0) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setDocuments([]);
    setCurrentName('');
    setSelectedMarkId(null);
    try {
      validateSourceFiles(files);
      const allPdfs = files.every(file => /\.pdf$/i.test(file.name));
      let imported;
      if (allPdfs) {
        imported = files.map(file => ({ name: file.name, source: file }));
      } else {
        const encodedFiles = await Promise.all(
          files.map(async file => ({ name: file.name, data: await readAsBase64(file) })),
        );
        imported = await (await postJson('/import', { files: encodedFiles })).json();
      }
      if (ticket !== importTicket.current) {
        return;
      }
      const names = new Set();
      for (const file of imported) {
        const key = file.name.normalize('NFC').toLowerCase();
        if (names.has(key)) {
          throw new Error(`批次包含重名文件：${file.name}`);
        }
        names.add(key);
      }
      const nextDocuments = imported.map(file => ({
        ...file,
        positions: [],
        lastPage: 1,
      }));
      setDocuments(nextDocuments);
      setCurrentName(nextDocuments[0].name);
    } catch (error) {
      if (ticket !== importTicket.current) {
        return;
      }
      setStatus(error.message);
      setStatusIsError(true);
    } finally {
      if (ticket === importTicket.current) {
        setLoading(false);
      }
    }
  }

  function updateOptions(name, value) {
    setOptions(previous => ({ ...previous, [name]: value }));
  }

  function updateStampImage(name, file) {
    setStampImages(previous => ({ ...previous, [name]: file }));
  }

  function selectMark(mark) {
    setSelectedMarkId(mark.id);
    setRole(mark.role);
    setManualSize(mark.size);
  }

  function addMark(mark) {
    if (!currentDocument) {
      return;
    }
    const nextMark = { ...mark, id: ++markSequence.current };
    updateDocument(currentDocument.name, document => ({
      ...document,
      positions: [...document.positions, nextMark],
    }));
    setSelectedMarkId(nextMark.id);
    setRole(nextMark.role);
    setManualSize(nextMark.size);
  }

  function updateMark(mark) {
    if (!currentDocument) {
      return;
    }
    updateDocument(currentDocument.name, document => ({
      ...document,
      positions: document.positions.map(item => item.id === mark.id ? mark : item),
    }));
  }

  function removeMark(mark) {
    if (!currentDocument || !mark) {
      return;
    }
    updateDocument(currentDocument.name, document => ({
      ...document,
      positions: document.positions.filter(item => item.id !== mark.id),
    }));
    if (selectedMarkId === mark.id) {
      setSelectedMarkId(null);
    }
  }

  function clearPositions() {
    if (!currentDocument) {
      return;
    }
    updateDocument(currentDocument.name, document => ({ ...document, positions: [] }));
    setSelectedMarkId(null);
  }

  function changeManualSize(value) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      const size = Math.min(MAX_MARK_SIZE, Math.max(MIN_MARK_SIZE, parsed));
      setManualSize(size);
      if (selectedMark) {
        updateMark({ ...selectedMark, size });
      }
    }
  }

  function changeRole(nextRole) {
    setRole(nextRole);
    setSelectedMarkId(null);
  }

  function updateLastPage(pageNumber) {
    if (currentDocument && currentDocument.lastPage !== pageNumber) {
      updateDocument(currentDocument.name, document => ({ ...document, lastPage: pageNumber }));
    }
  }

  async function submitBatch() {
    if (documents.length === 0 || submitting || loading) {
      return;
    }
    setSubmitting(true);
    setStatus('正在批量盖章…');
    setStatusIsError(false);
    try {
      const files = await Promise.all(documents.map(async document => ({
        name: document.name,
        data: document.data ?? await readAsBase64(document.source),
        positions: document.positions.map(prepareMark),
      })));
      const parsedRules = parseRules(options.rules);
      const images = {};
      let encodedLength = files.reduce((total, file) => total + file.data.length, 0);
      for (const imageRole of [...STAMP_ROLES, 'seam']) {
        const file = stampImages[imageRole];
        if (!file) {
          continue;
        }
        if (file.size > MAX_STAMP_BYTES) {
          throw new Error('单张印章图片不能超过 8 MiB');
        }
        images[imageRole] = await readAsBase64(file);
        encodedLength += images[imageRole].length;
      }
      if (encodedLength > MAX_REQUEST_CHARS) {
        throw new Error('批次文件太大，请分批处理');
      }
      const response = await postJson('/stamp', {
        files,
        images,
        options: {
          rules: parsedRules,
          requireSeam: options.requireSeam,
          size: Number(options.size),
          bottom: Number(options.bottom),
        },
      });
      const stamped = Number(response.headers.get('X-Stamped-Count'));
      const failed = Number(response.headers.get('X-Failed-Count'));
      const downloadUrl = URL.createObjectURL(await response.blob());
      const download = document.createElement('a');
      download.href = downloadUrl;
      download.download = '员工已盖章合同.zip';
      download.click();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      setStatus(`已盖章 ${stamped} 份，失败 ${failed} 份${failed ? '；失败原因见 ZIP 内的盖章失败.txt' : ''}`);
      setStatusIsError(failed > 0);
    } catch (error) {
      setStatus(error.message);
      setStatusIsError(true);
    } finally {
      setSubmitting(false);
    }
  }

  const controls = (
    <StampControls
      documents={documents}
      currentDocument={currentDocument}
      onChooseDocument={name => {
        setCurrentName(name);
        setSelectedMarkId(null);
        setPreviewStatus('');
      }}
      onImportFiles={importFiles}
      stampImages={stampImages}
      onStampImageChange={updateStampImage}
      options={options}
      onOptionChange={updateOptions}
      role={role}
      onRoleChange={changeRole}
      manualSize={manualSize}
      onManualSizeChange={changeManualSize}
      selectedMark={selectedMark}
      onRemoveSelected={() => removeMark(selectedMark)}
      onClearPositions={clearPositions}
      onSubmit={submitBatch}
      loading={loading}
      submitting={submitting}
      status={status}
      statusIsError={statusIsError}
      isMobile={!isDesktop}
    />
  );
  const preview = (
    <PdfPreview
      document={currentDocument}
      stampImages={stampImages}
      marks={currentDocument?.positions ?? []}
      role={role}
      markSize={manualSize}
      selectedMarkId={selectedMarkId}
      onAddMark={addMark}
      onSelectMark={selectMark}
      onUpdateMark={updateMark}
      onRemoveMark={removeMark}
      previewStatus={previewStatus}
      onPreviewStatus={setPreviewMessage}
      onActivePageChange={updateLastPage}
    />
  );

  return (
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <span className={styles.pageIcon}><FileSignature size={19} /></span>
        <div>
          <div className={styles.eyebrow}>合同工具</div>
          <h1>PDF 批量盖章</h1>
        </div>
      </header>
      <Card className={styles.toolCard}>
        <CardContent className={styles.toolContent}>
          {isDesktop
            ? <DesktopStampLayout controls={controls} preview={preview} />
            : (
              <MobileStampLayout
                controls={controls}
                preview={preview}
                documents={documents}
                currentDocument={currentDocument}
                onChooseDocument={name => {
                  setCurrentName(name);
                  setSelectedMarkId(null);
                  setPreviewStatus('');
                }}
                onImportFiles={importFiles}
                onSubmit={submitBatch}
                loading={loading}
                submitting={submitting}
                status={status}
                statusIsError={statusIsError}
              />
            )}
        </CardContent>
      </Card>
    </section>
  );
}

export default StampTool;
