import { useRef, useState } from 'react';
import { FileImage, ImagePlus, X } from 'lucide-react';
import { Button } from '../../components/ui/button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card.tsx';
import { Input } from '../../components/ui/input.tsx';
import useDeviceLayout from '../../hooks/useDeviceLayout.js';
import styles from '../../styles/Converter.module.css';

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_BATCH_BYTES = 90 * 1024 * 1024;
const MAX_FILES = 100;
const ACCEPTED_FORMATS = '.avif,.gif,.ico,.jpg,.jpeg,.png,.svg,.tif,.tiff,.webp';
const OUTPUT_FORMATS = [
  ['png', 'PNG'],
  ['jpg', 'JPEG'],
  ['webp', 'WebP'],
  ['avif', 'AVIF'],
  ['gif', 'GIF'],
  ['tif', 'TIFF'],
  ['ico', 'ICO'],
];

function readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error(`无法读取 ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function getFileSize(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ImageConverter() {
  const isDesktop = useDeviceLayout();
  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [format, setFormat] = useState('png');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState(false);

  function addFiles(selectedFiles) {
    const nextFiles = [...selectedFiles];
    if (nextFiles.length > MAX_FILES) {
      setError(true);
      setStatus('最多选择 100 个文件');
      return;
    }
    if (nextFiles.some(file => file.size > MAX_FILE_BYTES)) {
      setError(true);
      setStatus('单个图片不能超过 20 MiB');
      return;
    }
    const totalBytes = nextFiles.reduce((total, file) => total + file.size, 0);
    if (totalBytes > MAX_BATCH_BYTES) {
      setError(true);
      setStatus('批次图片总大小不能超过 90 MiB');
      return;
    }
    setFiles(nextFiles);
    setStatus('');
    setError(false);
  }

  async function convertFiles(event) {
    event.preventDefault();
    if (!files.length || busy) {
      return;
    }
    setBusy(true);
    setStatus('正在转换…');
    setError(false);
    try {
      const encodedFiles = await Promise.all(
        files.map(async file => ({ name: file.name, data: await readAsBase64(file) })),
      );
      const response = await fetch('/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: encodedFiles, format }),
      });
      if (!response.ok) {
        const payload = await response.json();
        throw new Error(payload.error || '转换失败');
      }
      const convertedCount = Number(response.headers.get('X-Converted-Count'));
      const failedCount = Number(response.headers.get('X-Failed-Count'));
      const downloadUrl = URL.createObjectURL(await response.blob());
      const download = document.createElement('a');
      download.href = downloadUrl;
      download.download = `converted-${format}.zip`;
      document.body.append(download);
      download.click();
      download.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      setStatus(`已转换 ${convertedCount} 个，失败 ${failedCount} 个`);
      setError(failedCount > 0);
    } catch (requestError) {
      setStatus(requestError.message);
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  function handleDrop(event) {
    event.preventDefault();
    addFiles(event.dataTransfer.files);
  }

  function removeFile(fileName) {
    setFiles(previous => previous.filter(file => file.name !== fileName));
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }

  const uploadCard = (
    <Card className={styles.formCard}>
          <CardHeader className={styles.cardHeader}>
            <CardTitle>选择文件</CardTitle>
            <p className={styles.hint}>最多 100 个，单个不超过 20 MiB</p>
          </CardHeader>
          <CardContent className={styles.cardBody}>
            <label
              className={styles.dropzone}
              onDragOver={event => event.preventDefault()}
              onDrop={handleDrop}
            >
              <Input
                ref={inputRef}
                className={styles.fileInput}
                type="file"
                accept={ACCEPTED_FORMATS}
                multiple
                onChange={event => addFiles(event.target.files)}
              />
              <ImagePlus size={27} strokeWidth={1.7} />
              <span>选择或拖入图片</span>
              <small>PNG、JPEG、WebP、GIF、SVG、TIFF、AVIF、ICO</small>
            </label>
            {files.length > 0 && (
              <div className={styles.fileList} aria-label="待转换文件">
                <div className={styles.fileListHeading}>
                  <span>{files.length} 个文件</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setFiles([]);
                      setStatus('');
                      if (inputRef.current) {
                        inputRef.current.value = '';
                      }
                    }}
                  >
                    清空
                  </Button>
                </div>
                {files.map((file, index) => (
                  <div className={styles.fileRow} key={`${file.name}-${file.size}-${index}`}>
                    <FileImage size={17} aria-hidden="true" />
                    <span className={styles.fileName}>{file.name}</span>
                    <small>{getFileSize(file.size)}</small>
                    <button
                      className={styles.removeFile}
                      type="button"
                      aria-label={`删除 ${file.name}`}
                      onClick={() => removeFile(file.name)}
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
    </Card>
  );
  const settingsCard = (
    <Card className={styles.settingsCard}>
          <CardHeader className={styles.cardHeader}>
            <CardTitle>转换设置</CardTitle>
          </CardHeader>
          <CardContent className={styles.settingsBody}>
            <label className={styles.fieldLabel} htmlFor="output-format">输出格式</label>
            <select
              id="output-format"
              className={styles.formatSelect}
              value={format}
              onChange={event => setFormat(event.target.value)}
            >
              {OUTPUT_FORMATS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            {format === 'ico' && (
              <p className={styles.hint}>ICO 包含 16、32、48、64、128、256 px 图像。</p>
            )}
            <Button className={styles.convertButton} type="submit" disabled={!files.length || busy}>
              {busy ? '正在转换…' : '转换并下载'}
            </Button>
            <p className={`${styles.status} ${error ? styles.error : ''}`} role="status" aria-live="polite">
              {status}
            </p>
          </CardContent>
    </Card>
  );

  return (
    <section className={styles.page}>
      {isDesktop ? (
        <header className={styles.pageHeader}>
          <div>
            <div className={styles.eyebrow}>文件工具</div>
            <h1>图标格式转换</h1>
            <p>批量转换图标与图片格式</p>
          </div>
        </header>
      ) : (
        <header className={styles.mobileHeader}>
          <div className={styles.eyebrow}>文件工具</div>
          <h1>图标格式转换</h1>
        </header>
      )}
      <form onSubmit={convertFiles}>
        {isDesktop ? (
          <div className={styles.desktopWorkArea}>
            {uploadCard}
            {settingsCard}
          </div>
        ) : (
          <div className={styles.mobileWorkArea}>
            {settingsCard}
            {uploadCard}
          </div>
        )}
      </form>
    </section>
  );
}

export default ImageConverter;
