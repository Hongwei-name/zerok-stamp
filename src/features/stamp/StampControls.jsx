import { useRef } from 'react';
import { FileText, RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '../../components/ui/button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card.tsx';
import { Input } from '../../components/ui/input.tsx';
import styles from '../../styles/Stamp.module.css';

const STAMP_ROLES = [
  ['PARTY_A_OFFICIAL', '甲方公章'],
  ['PARTY_B_OFFICIAL', '乙方公章'],
  ['PARTY_A_REPRESENTATIVE', '甲方代表章'],
];

function StampImageField({ role, title, image, onChange }) {
  const inputRef = useRef(null);
  return (
    <label className={styles.imageField}>
      <span>{title}</span>
      <Input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg"
        onChange={event => onChange(role, event.target.files[0] ?? null)}
      />
      {image && (
        <button
          type="button"
          className={styles.fileClear}
          onClick={() => {
            onChange(role, null);
            if (inputRef.current) {
              inputRef.current.value = '';
            }
          }}
        >
          清除 {image.name}
        </button>
      )}
    </label>
  );
}

function StampControls({
  documents,
  currentDocument,
  onChooseDocument,
  onImportFiles,
  stampImages,
  onStampImageChange,
  options,
  onOptionChange,
  role,
  onRoleChange,
  manualSize,
  onManualSizeChange,
  selectedMark,
  onRemoveSelected,
  onClearPositions,
  onSubmit,
  loading,
  submitting,
  status,
  statusIsError,
  isMobile = false,
}) {
  const fileInput = useRef(null);

  return (
    <div className={styles.controls}>
      {!isMobile && (
        <Card className={styles.controlCard}>
          <CardHeader className={styles.cardHeader}>
            <CardTitle>合同文件</CardTitle>
            <p>PDF 或 ZIP，可多选；最多 100 份</p>
          </CardHeader>
          <CardContent className={styles.controlBody}>
            <Input
              ref={fileInput}
              className={styles.fileInput}
              type="file"
              accept=".pdf,.zip,application/pdf,application/zip,application/x-zip-compressed"
              multiple
              onChange={event => onImportFiles(event.target.files)}
            />
            <div className={styles.fileActions}>
              <Button
                type="button"
                variant="outline"
                disabled={loading || submitting}
                onClick={() => fileInput.current?.click()}
              >
                选择文件
              </Button>
              <span className={styles.fileCount}>{documents.length} 份</span>
            </div>
            {documents.length > 0 && (
              <div className={styles.contractList} aria-label="待盖章合同">
                {documents.map(document => (
                  <button
                    type="button"
                    key={document.name}
                    className={`${styles.contractItem} ${document.name === currentDocument?.name ? styles.contractItemActive : ''}`}
                    aria-current={document.name === currentDocument?.name}
                    onClick={() => onChooseDocument(document.name)}
                  >
                    <FileText size={16} aria-hidden="true" />
                    <span>{document.name}</span>
                    {document.positions.length > 0 && <small>{document.positions.length} 枚</small>}
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card className={styles.controlCard}>
        <CardHeader className={styles.cardHeader}>
          <CardTitle>印章图片</CardTitle>
          <p>PNG 或 JPEG，单张不超过 8 MiB</p>
        </CardHeader>
        <CardContent className={styles.controlBody}>
          <StampImageField
            role="PARTY_A_OFFICIAL"
            title="甲方公章"
            image={stampImages.PARTY_A_OFFICIAL}
            onChange={onStampImageChange}
          />
          <StampImageField
            role="seam"
            title="骑缝章（可选）"
            image={stampImages.seam}
            onChange={onStampImageChange}
          />
          <details className={styles.details}>
            <summary>其他印章</summary>
            <StampImageField
              role="PARTY_B_OFFICIAL"
              title="乙方公章"
              image={stampImages.PARTY_B_OFFICIAL}
              onChange={onStampImageChange}
            />
            <StampImageField
              role="PARTY_A_REPRESENTATIVE"
              title="甲方代表章"
              image={stampImages.PARTY_A_REPRESENTATIVE}
              onChange={onStampImageChange}
            />
          </details>
          <label className={styles.checkboxField}>
            <input
              type="checkbox"
              checked={options.requireSeam}
              onChange={event => onOptionChange('requireSeam', event.target.checked)}
            />
            <span>多页合同自动加盖骑缝章</span>
          </label>
        </CardContent>
      </Card>

      <Card className={styles.controlCard}>
        <CardHeader className={styles.cardHeader}>
          <CardTitle>章位设置</CardTitle>
        </CardHeader>
        <CardContent className={styles.controlBody}>
          <label className={styles.fieldLabel} htmlFor="stamp-role">印章类型</label>
          <select
            id="stamp-role"
            className={styles.select}
            value={role}
            onChange={event => onRoleChange(event.target.value)}
          >
            {STAMP_ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <label className={styles.fieldLabel} htmlFor="manual-size">手动章尺寸（pt）</label>
          <Input
            id="manual-size"
            type="number"
            min="40"
            max="220"
            value={manualSize}
            onChange={event => onManualSizeChange(event.target.value)}
          />
          <div className={styles.actionRow}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!selectedMark}
              onClick={onRemoveSelected}
            >
              <Trash2 size={15} />删除选中
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!currentDocument?.positions.length}
              onClick={onClearPositions}
            >
              <RotateCcw size={15} />清空章位
            </Button>
          </div>
          <label className={styles.fieldLabel} htmlFor="stamp-rules">模板章位</label>
          <textarea
            id="stamp-rules"
            className={styles.textarea}
            value={options.rules}
            onChange={event => onOptionChange('rules', event.target.value)}
            placeholder={'12 甲方公章\n12 乙方公章'}
          />
          <p className={styles.hint}>每行填写页码和章类型。未设置手动章位时按模板盖章。</p>
          <div className={styles.numberRow}>
            <label>
              自动主章尺寸（pt）
              <Input
                type="number"
                min="40"
                max="220"
                value={options.size}
                onChange={event => onOptionChange('size', event.target.value)}
              />
            </label>
            <label>
              底边距（pt）
              <Input
                type="number"
                min="0"
                value={options.bottom}
                onChange={event => onOptionChange('bottom', event.target.value)}
              />
            </label>
          </div>
        </CardContent>
      </Card>

      {!isMobile && (
        <>
          <Button
            className={styles.submitButton}
            type="button"
            disabled={!documents.length || loading || submitting}
            onClick={onSubmit}
          >
            {loading ? '正在读取文件…' : submitting ? '正在盖章…' : '批量盖章并下载'}
          </Button>
          <p className={`${styles.status} ${statusIsError ? styles.error : ''}`} role="status" aria-live="polite">
            {status}
          </p>
        </>
      )}
    </div>
  );
}

export default StampControls;
