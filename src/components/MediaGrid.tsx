import React, { useState } from 'react';
import { Film, Image as ImageIcon, Lock, Play, Trash2, Users } from 'lucide-react';
import type { MediaItemView, ViewerPass } from '../types/vault';

interface MediaGridProps {
  items: MediaItemView[];
  passes: ViewerPass[];
  readOnly?: boolean;
  onSelectItem: (item: MediaItemView) => void;
  onEditPermissions?: (item: MediaItemView) => void;
  onDeleteItem?: (id: string) => void;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const MediaGrid: React.FC<MediaGridProps> = ({
  items,
  passes,
  readOnly = false,
  onSelectItem,
  onEditPermissions,
  onDeleteItem,
}) => {
  const [kindFilter, setKindFilter] = useState<'all' | 'image' | 'video'>('all');
  const [viewerFilter, setViewerFilter] = useState<string>('all');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const passMap = new Map(passes.map((p) => [p.id, p]));

  const filteredItems = items.filter((item) => {
    if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
    if (!readOnly && viewerFilter !== 'all') {
      const allowedAll = item.allowedViewerIds.length === 0;
      if (!allowedAll && !item.allowedViewerIds.includes(viewerFilter)) {
        return false;
      }
    }
    return true;
  });

  const getVisibilityLabel = (item: MediaItemView): string => {
    if (item.allowedViewerIds.length === 0) return '활성 초대자 전체';
    const names = item.allowedViewerIds
      .map((id) => passMap.get(id)?.name)
      .filter((name): name is string => Boolean(name));
    if (names.length === 0) return '지정된 열람자 없음';
    if (names.length <= 2) return names.join(', ');
    return `${names[0]} 외 ${names.length - 1}명`;
  };

  return (
    <section id="gallery" className="max-w-[1200px] mx-auto px-6 py-16 border-t border-zinc-200/80">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
        <div>
          <p className="text-xs font-medium text-zinc-500 mb-2">
            큐레이션 아카이브
          </p>
          <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#111111]">
            사진 및 동영상 컬렉션
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Interactive segmented filter tabs */}
          <div
            role="tablist"
            aria-label="미디어 유형 필터"
            className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg border border-zinc-200/70"
          >
            <button
              type="button"
              role="tab"
              aria-selected={kindFilter === 'all'}
              onClick={() => setKindFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                kindFilter === 'all'
                  ? 'bg-white text-[#111111] shadow-xs'
                  : 'text-zinc-600 hover:text-[#111111]'
              }`}
            >
              전체 ({items.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={kindFilter === 'image'}
              onClick={() => setKindFilter('image')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                kindFilter === 'image'
                  ? 'bg-white text-[#111111] shadow-xs'
                  : 'text-zinc-600 hover:text-[#111111]'
              }`}
            >
              사진 ({items.filter((i) => i.kind === 'image').length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={kindFilter === 'video'}
              onClick={() => setKindFilter('video')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                kindFilter === 'video'
                  ? 'bg-white text-[#111111] shadow-xs'
                  : 'text-zinc-600 hover:text-[#111111]'
              }`}
            >
              동영상 ({items.filter((i) => i.kind === 'video').length})
            </button>
          </div>

          {!readOnly && passes.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-zinc-600">
              <span className="sr-only">초대자별 열람 가능 항목 보기</span>
              <select
                value={viewerFilter}
                onChange={(e) => setViewerFilter(e.target.value)}
                className="h-9 px-3 bg-white border border-zinc-200 rounded-lg text-xs font-medium text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] cursor-pointer"
              >
                <option value="all">모든 열람 권한 보기</option>
                {passes.map((pass) => (
                  <option key={pass.id} value={pass.id}>
                    {pass.name}에게 보이는 항목
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <div className="py-20 text-center border border-dashed border-zinc-300 rounded-2xl bg-white/60">
          <p className="text-base font-medium text-[#111111] mb-1">
            표시할 사진이나 동영상이 없습니다
          </p>
          <p className="text-sm text-zinc-500">
            다른 필터를 선택하거나 새 미디어를 추가해 보세요.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {filteredItems.map((item, idx) => {
            const isHeroTile = idx === 0 && filteredItems.length >= 4;
            const hasFailed = failedImages[item.id];

            return (
              <article
                key={item.id}
                className={`group flex flex-col ${
                  isHeroTile ? 'sm:col-span-2 lg:col-span-2' : ''
                }`}
              >
                <div
                  onClick={() => onSelectItem(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectItem(item);
                    }
                  }}
                  aria-label={`${item.title} 자세히 보기`}
                  className={`relative overflow-hidden rounded-2xl bg-zinc-100 border border-zinc-200/80 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                    isHeroTile ? 'aspect-[16/10]' : 'aspect-[4/3]'
                  }`}
                >
                  {!hasFailed ? (
                    item.kind === 'video' && item.thumbnailUrl === item.mediaUrl ? (
                      <video
                        src={item.mediaUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
                      />
                    ) : (
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
                      />
                    )
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-zinc-100 to-zinc-200 text-zinc-500 p-6 text-center">
                      {item.kind === 'video' ? (
                        <Film className="w-7 h-7 mb-2 text-zinc-400" />
                      ) : (
                        <ImageIcon className="w-7 h-7 mb-2 text-zinc-400" />
                      )}
                      <span className="text-sm font-medium text-zinc-700">
                        {item.title}
                      </span>
                    </div>
                  )}

                  {/* Measured contrast scrim on hover + video play button */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none" />

                  {item.kind === 'video' && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="w-12 h-12 rounded-full bg-black/65 backdrop-blur-sm text-white flex items-center justify-center border border-white/25 transition-transform duration-200 group-hover:scale-105">
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </div>
                    </div>
                  )}

                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-white/95 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
                    <span className="font-mono-tabular">
                      {item.kind === 'video'
                        ? `동영상 · ${formatDuration(item.durationSeconds)}`
                        : `${item.width}×${item.height}`}
                    </span>
                    <span>크게 보기</span>
                  </div>
                </div>

                {/* Editorial metadata row (Zero-Pill Discipline) */}
                <div className="pt-3.5 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3
                      onClick={() => onSelectItem(item)}
                      className="text-base font-semibold text-[#111111] truncate cursor-pointer hover:text-[#1D4ED8] transition-colors"
                    >
                      {item.title}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
                      <span>{item.kind === 'video' ? '동영상' : '사진'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{item.capturedAt}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{formatBytes(item.fileSize)}</span>
                      {!readOnly && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-zinc-700 font-medium inline-flex items-center gap-1">
                            <Lock className="w-3 h-3 text-zinc-400" />
                            {getVisibilityLabel(item)}
                          </span>
                        </>
                      )}
                    </div>
                    {item.caption && (
                      <p className="mt-1.5 text-sm text-zinc-600 line-clamp-2 leading-relaxed">
                        {item.caption}
                      </p>
                    )}
                  </div>

                  {!readOnly && (
                    <div className="flex items-center gap-1 shrink-0">
                      {onEditPermissions && (
                        <button
                          type="button"
                          onClick={() => onEditPermissions(item)}
                          title="볼 수 있는 사람 변경"
                          aria-label={`${item.title} 접근 권한 변경`}
                          className="p-2 text-zinc-500 hover:text-[#1D4ED8] hover:bg-zinc-100 rounded-lg transition-colors cursor-pointer"
                        >
                          <Users className="w-4 h-4" />
                        </button>
                      )}
                      {onDeleteItem && (
                        <button
                          type="button"
                          onClick={() => onDeleteItem(item.id)}
                          title="항목 삭제"
                          aria-label={`${item.title} 삭제`}
                          className="p-2 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
