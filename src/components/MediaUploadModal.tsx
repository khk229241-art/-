import React, { useRef, useState } from 'react';
import { Film, ImagePlus, Upload, Users, X } from 'lucide-react';
import type { MediaItemRecord, MediaItemView, ViewerPass } from '../types/vault';
import { inspectMediaFile } from '../lib/storage';

interface UploadSectionProps {
  passes: ViewerPass[];
  onAddMedia: (records: MediaItemRecord[]) => Promise<void>;
}

export const UploadSection: React.FC<UploadSectionProps> = ({ passes, onAddMedia }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [customTitle, setCustomTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [capturedAt, setCapturedAt] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  });
  const [scopeMode, setScopeMode] = useState<'all' | 'selected'>('all');
  const [selectedViewerIds, setSelectedViewerIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const valid = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || f.type.startsWith('video/')
    );
    if (valid.length === 0) {
      setStatusMessage('사진(JPG, PNG, WEBP) 또는 동영상(MP4, MOV, WEBM) 파일만 추가할 수 있습니다.');
      return;
    }
    setPendingFiles((prev) => [...prev, ...valid]);
    setStatusMessage(null);
  };

  const toggleViewer = (id: string) => {
    setSelectedViewerIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pendingFiles.length === 0) {
      setStatusMessage('추가할 사진이나 동영상을 먼저 선택해 주세요.');
      return;
    }
    if (scopeMode === 'selected' && selectedViewerIds.length === 0) {
      setStatusMessage('특정 사람만 보게 하려면 최소 1명 이상의 초대자를 선택해 주세요.');
      return;
    }

    setIsSaving(true);
    setStatusMessage(null);
    try {
      const records: MediaItemRecord[] = [];
      for (let i = 0; i < pendingFiles.length; i++) {
        const file = pendingFiles[i];
        const meta = await inspectMediaFile(file);
        const baseName = file.name.replace(/\.[^/.]+$/, '');
        const resolvedTitle =
          pendingFiles.length === 1 && customTitle.trim()
            ? customTitle.trim()
            : customTitle.trim()
            ? `${customTitle.trim()} (${i + 1})`
            : baseName;

        records.push({
          id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          kind: meta.kind,
          title: resolvedTitle,
          caption: caption.trim(),
          capturedAt: capturedAt.trim() || '2026.12.19',
          fileName: file.name,
          mimeType: file.type || (meta.kind === 'video' ? 'video/mp4' : 'image/jpeg'),
          fileSize: file.size,
          width: meta.width,
          height: meta.height,
          durationSeconds: meta.durationSeconds,
          allowedViewerIds: scopeMode === 'all' ? [] : [...selectedViewerIds],
          blob: file,
          thumbnailBlob: meta.thumbnailBlob,
          createdAt: Date.now() + i,
        });
      }

      await onAddMedia(records);
      setPendingFiles([]);
      setCustomTitle('');
      setCaption('');
      setStatusMessage(`${records.length}개의 미디어가 아카이브에 안전하게 저장되었습니다.`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : '파일 저장 중 오류가 발생했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section id="upload" className="max-w-[1200px] mx-auto px-6 py-16 border-t border-zinc-200/80">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-5">
          <p className="text-xs font-medium text-zinc-500 mb-2">미디어 추가</p>
          <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#111111]">
            사진과 동영상 올리기
          </h2>
          <p className="mt-3 text-sm text-zinc-600 leading-relaxed">
            내 기기에 있는 고화질 사진과 동영상(MP4, MOV, WebM)을 아카이브에 추가하고, 누가 볼 수 있는지 항목별로 세밀하게 지정하세요.
          </p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFilesSelected(e.dataTransfer.files);
            }}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            className={`mt-6 p-8 rounded-2xl border-2 border-dashed transition-colors cursor-pointer text-center ${
              isDragging
                ? 'border-[#1D4ED8] bg-[#1D4ED8]/5'
                : 'border-zinc-300 hover:border-zinc-400 bg-white'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={(e) => handleFilesSelected(e.target.files)}
              className="hidden"
            />
            <div className="w-11 h-11 rounded-xl bg-zinc-100 text-zinc-700 flex items-center justify-center mx-auto mb-3">
              <Upload className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-[#111111]">
              여기를 클릭하거나 파일을 끌어다 놓으세요
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              JPG, PNG, WEBP 사진 및 MP4, MOV, WebM 동영상 지원
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-white border border-zinc-200/90 rounded-2xl p-6 md:p-8 space-y-6"
        >
          {/* Selected file queue */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-zinc-700">
                선택된 파일 ({pendingFiles.length})
              </span>
              {pendingFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPendingFiles([])}
                  className="text-xs text-zinc-500 hover:text-[#111111] cursor-pointer"
                >
                  모두 비우기
                </button>
              )}
            </div>

            {pendingFiles.length === 0 ? (
              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200/60 text-xs text-zinc-500 flex items-center gap-2">
                <ImagePlus className="w-4 h-4 text-zinc-400 shrink-0" />
                아직 선택된 파일이 없습니다. 왼쪽 영역에서 사진이나 동영상을 선택해 주세요.
              </div>
            ) : (
              <ul className="divide-y divide-zinc-100 border border-zinc-200/80 rounded-xl max-h-40 overflow-y-auto">
                {pendingFiles.map((file, idx) => (
                  <li
                    key={`${file.name}-${idx}`}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {file.type.startsWith('video/') ? (
                        <Film className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                      ) : (
                        <ImagePlus className="w-4 h-4 text-zinc-500 shrink-0" />
                      )}
                      <span className="font-medium text-[#111111] truncate">
                        {file.name}
                      </span>
                      <span className="text-zinc-400 font-mono-tabular shrink-0">
                        {(file.size / (1024 * 1024)).toFixed(1)} MB
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`${file.name} 제외`}
                      className="text-zinc-400 hover:text-red-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="media-title"
                className="block text-xs font-semibold text-zinc-700 mb-1.5"
              >
                제목 (비워두면 파일명 사용)
              </label>
              <input
                id="media-title"
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="예: 제주 겨울 바다 하이라이트"
                className="w-full h-10 px-3.5 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <label
                htmlFor="media-date"
                className="block text-xs font-semibold text-zinc-700 mb-1.5"
              >
                촬영 날짜
              </label>
              <input
                id="media-date"
                type="text"
                value={capturedAt}
                onChange={(e) => setCapturedAt(e.target.value)}
                placeholder="2026.12.19"
                className="w-full h-10 px-3.5 text-sm font-mono-tabular bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="media-caption"
              className="block text-xs font-semibold text-zinc-700 mb-1.5"
            >
              메모 · 이야기 (선택)
            </label>
            <textarea
              id="media-caption"
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="이 사진이나 영상에 대한 짧은 설명을 남겨보세요."
              className="w-full p-3.5 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8] resize-none"
            />
          </div>

          {/* Per-item viewer permission selector */}
          <div className="pt-2 border-t border-zinc-100">
            <div className="flex items-center justify-between gap-4 mb-3">
              <span className="text-xs font-semibold text-zinc-700 inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-zinc-500" />
                열람 허용 대상
              </span>
              <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setScopeMode('all')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    scopeMode === 'all'
                      ? 'bg-white text-[#111111] shadow-xs'
                      : 'text-zinc-600'
                  }`}
                >
                  초대자 전체
                </button>
                <button
                  type="button"
                  onClick={() => setScopeMode('selected')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    scopeMode === 'selected'
                      ? 'bg-white text-[#111111] shadow-xs'
                      : 'text-zinc-600'
                  }`}
                >
                  특정 사람만 선택
                </button>
              </div>
            </div>

            {scopeMode === 'selected' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/70">
                {passes.length === 0 ? (
                  <p className="text-xs text-zinc-500 col-span-2">
                    먼저 아래 &apos;접근 권한&apos;에서 초대자를 추가해 주세요.
                  </p>
                ) : (
                  passes.map((pass) => {
                    const checked = selectedViewerIds.includes(pass.id);
                    return (
                      <label
                        key={pass.id}
                        className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'bg-white border-[#1D4ED8] text-[#111111]'
                            : 'bg-white/60 border-zinc-200 text-zinc-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleViewer(pass.id)}
                          className="accent-[#1D4ED8] w-4 h-4 rounded"
                        />
                        <span className="font-medium truncate">{pass.name}</span>
                        {!pass.active && (
                          <span className="text-zinc-400 ml-auto shrink-0">철회됨</span>
                        )}
                      </label>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {statusMessage && (
            <p className="text-xs font-medium text-[#1D4ED8]" role="status">
              {statusMessage}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSaving || pendingFiles.length === 0}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#111111] text-white hover:bg-zinc-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {isSaving ? '저장 중...' : '아카이브에 추가'}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
};

interface PermissionEditModalProps {
  item: MediaItemView | null;
  passes: ViewerPass[];
  onClose: () => void;
  onSave: (itemId: string, allowedViewerIds: string[]) => Promise<void>;
}

export const PermissionEditModal: React.FC<PermissionEditModalProps> = ({
  item,
  passes,
  onClose,
  onSave,
}) => {
  const [scope, setScope] = useState<'all' | 'selected'>(() =>
    item && item.allowedViewerIds.length > 0 ? 'selected' : 'all'
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(
    item ? item.allowedViewerIds : []
  );
  const [saving, setSaving] = useState(false);

  if (!item) return null;

  const toggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(item.id, scope === 'all' ? [] : selectedIds);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white rounded-2xl border border-zinc-200 p-6 shadow-xl space-y-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              열람 권한 변경
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5 truncate max-w-[280px]">
              {item.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 text-zinc-400 hover:text-[#111111] rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg">
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              scope === 'all' ? 'bg-white text-[#111111] shadow-xs' : 'text-zinc-600'
            }`}
          >
            초대자 전체 허용
          </button>
          <button
            type="button"
            onClick={() => setScope('selected')}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              scope === 'selected' ? 'bg-white text-[#111111] shadow-xs' : 'text-zinc-600'
            }`}
          >
            특정 사람만 허용
          </button>
        </div>

        {scope === 'selected' && (
          <div className="space-y-2 max-h-52 overflow-y-auto">
            {passes.map((pass) => (
              <label
                key={pass.id}
                className="flex items-center gap-3 p-2.5 rounded-lg border border-zinc-200 text-sm cursor-pointer hover:bg-zinc-50"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(pass.id)}
                  onChange={() => toggle(pass.id)}
                  className="accent-[#1D4ED8] w-4 h-4"
                />
                <span className="font-medium text-[#111111]">{pass.name}</span>
                {!pass.active && (
                  <span className="text-xs text-zinc-400 ml-auto">비활성</span>
                )}
              </label>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-zinc-600 hover:text-[#111111] cursor-pointer"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={saving || (scope === 'selected' && selectedIds.length === 0)}
            className="px-4 py-2 text-xs font-semibold bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF] disabled:opacity-45 cursor-pointer"
          >
            {saving ? '적용 중...' : '권한 저장'}
          </button>
        </div>
      </form>
    </div>
  );
};
