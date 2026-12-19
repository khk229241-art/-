import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight, Download, Lock, X } from 'lucide-react';
import type { MediaItemView, ViewerPass } from '../types/vault';
import { formatBytes, formatDuration } from './MediaGrid';

interface LightboxModalProps {
  item: MediaItemView | null;
  items: MediaItemView[];
  passes: ViewerPass[];
  allowDownload: boolean;
  readOnly: boolean;
  onClose: () => void;
  onNavigate: (item: MediaItemView) => void;
}

export const LightboxModal: React.FC<LightboxModalProps> = ({
  item,
  items,
  passes,
  allowDownload,
  readOnly,
  onClose,
  onNavigate,
}) => {
  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        const idx = items.findIndex((i) => i.id === item.id);
        if (idx >= 0 && idx < items.length - 1) {
          onNavigate(items[idx + 1]);
        }
      } else if (e.key === 'ArrowLeft') {
        const idx = items.findIndex((i) => i.id === item.id);
        if (idx > 0) {
          onNavigate(items[idx - 1]);
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [item, items, onClose, onNavigate]);

  if (!item) return null;

  const currentIdx = items.findIndex((i) => i.id === item.id);
  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx >= 0 && currentIdx < items.length - 1;
  const passMap = new Map(passes.map((p) => [p.id, p.name]));
  const visibilityText =
    item.allowedViewerIds.length === 0
      ? '활성 초대자 전체'
      : item.allowedViewerIds.map((id) => passMap.get(id) || id).join(', ');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      className="fixed inset-0 z-50 bg-[#0A0A0B]/95 text-white flex flex-col"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
        <div className="min-w-0">
          <h3 className="font-display text-base font-semibold truncate">
            {item.title}
          </h3>
          <p className="text-xs text-zinc-400 font-mono-tabular mt-0.5">
            {currentIdx + 1} / {items.length} · {item.capturedAt} ·{' '}
            {item.kind === 'video'
              ? `동영상 ${formatDuration(item.durationSeconds)}`
              : `${item.width}×${item.height}`}{' '}
            · {formatBytes(item.fileSize)}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {allowDownload && (
            <a
              href={item.mediaUrl}
              download={item.fileName}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white/10 hover:bg-white/20 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              원본 저장
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-2 text-zinc-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Stage */}
      <div className="relative flex-1 flex items-center justify-center p-4 md:p-10 min-h-0">
        {hasPrev && (
          <button
            type="button"
            onClick={() => onNavigate(items[currentIdx - 1])}
            aria-label="이전 미디어"
            className="absolute left-3 md:left-6 z-10 p-3 rounded-full bg-black/50 hover:bg-black/80 text-white border border-white/15 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        <div className="max-w-5xl max-h-full w-full h-full flex items-center justify-center">
          {item.kind === 'video' ? (
            <video
              key={item.id}
              src={item.mediaUrl}
              controls
              autoPlay
              playsInline
              className="max-w-full max-h-full rounded-xl bg-black shadow-2xl"
            />
          ) : (
            <img
              key={item.id}
              src={item.mediaUrl}
              alt={item.title}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
            />
          )}
        </div>

        {hasNext && (
          <button
            type="button"
            onClick={() => onNavigate(items[currentIdx + 1])}
            aria-label="다음 미디어"
            className="absolute right-3 md:right-6 z-10 p-3 rounded-full bg-black/50 hover:bg-black/80 text-white border border-white/15 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Footer Caption */}
      <div className="px-6 py-4 border-t border-white/10 bg-black/40">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
          <p className="text-zinc-200 leading-relaxed">
            {item.caption || item.fileName}
          </p>
          {!readOnly && (
            <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400 shrink-0">
              <Lock className="w-3.5 h-3.5" />
              열람 허용: {visibilityText}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
