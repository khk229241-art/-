import React from 'react';

interface TopBarProps {
  isLockedView: boolean;
  isDeployedVault: boolean;
  onToggleLockPreview: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  isLockedView,
  isDeployedVault,
  onToggleLockPreview,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-[#FAFAF9]/92 backdrop-blur-md border-b border-zinc-200/80">
      <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="#top"
          className="font-display text-lg font-bold tracking-tight text-[#111111] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
        >
          Vellum Archive
        </a>

        {/* Zone 2: 4 concise single-line navigation links */}
        {!isLockedView && !isDeployedVault ? (
          <nav
            aria-label="주요 메뉴"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600"
          >
            <a
              href="#gallery"
              className="hover:text-[#111111] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              갤러리
            </a>
            <a
              href="#upload"
              className="hover:text-[#111111] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              미디어 추가
            </a>
            <a
              href="#access"
              className="hover:text-[#111111] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              접근 권한
            </a>
            <a
              href="#deploy"
              className="hover:text-[#111111] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              GitHub 배포
            </a>
          </nav>
        ) : (
          <div className="hidden md:block" aria-hidden="true" />
        )}

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          {!isDeployedVault ? (
            <button
              type="button"
              onClick={onToggleLockPreview}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1D4ED8] ${
                isLockedView
                  ? 'bg-[#111111] text-white hover:bg-zinc-800'
                  : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
              }`}
            >
              {isLockedView ? '관리자 모드로 돌아가기' : '잠금 화면 미리보기'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleLockPreview}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#111111] text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isLockedView ? '관리자 스튜디오 열기' : '다시 잠그기'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
