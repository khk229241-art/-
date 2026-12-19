import React, { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Lock, ShieldAlert, Unlock } from 'lucide-react';
import type {
  DecryptedViewerManifest,
  EncryptedVaultBundle,
  MediaItemView,
  ViewerPass,
} from '../types/vault';
import { readInviteCodeFromHash, unlockEncryptedVaultBundle } from '../lib/crypto';
import { MediaGrid } from './MediaGrid';
import { LightboxModal } from './LightboxModal';

interface VaultLockScreenProps {
  bundle: EncryptedVaultBundle;
  isPreviewMode: boolean;
  previewPasses?: ViewerPass[];
  galleryTitleFallback: string;
  onExitPreview?: () => void;
}

export const VaultLockScreen: React.FC<VaultLockScreenProps> = ({
  bundle,
  isPreviewMode,
  previewPasses = [],
  galleryTitleFallback,
  onExitPreview,
}) => {
  const [passcode, setPasscode] = useState(() => readInviteCodeFromHash() || '');
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unlockedManifest, setUnlockedManifest] =
    useState<DecryptedViewerManifest | null>(null);
  const [unlockedItems, setUnlockedItems] = useState<MediaItemView[]>([]);
  const [activeLightbox, setActiveLightbox] = useState<MediaItemView | null>(null);

  const attemptUnlock = async (codeToTry: string) => {
    setError(null);
    setIsUnlocking(true);
    try {
      const result = await unlockEncryptedVaultBundle(bundle, codeToTry);
      setUnlockedManifest(result.manifest);
      setUnlockedItems(result.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '초대 코드가 올바르지 않거나 접근 권한이 없습니다.'
      );
    } finally {
      setIsUnlocking(false);
    }
  };

  useEffect(() => {
    const hashCode = readInviteCodeFromHash();
    if (hashCode && !unlockedManifest) {
      void attemptUnlock(hashCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLockAgain = () => {
    unlockedItems.forEach((item) => {
      if (item.mediaUrl.startsWith('blob:')) URL.revokeObjectURL(item.mediaUrl);
      if (item.thumbnailUrl !== item.mediaUrl && item.thumbnailUrl.startsWith('blob:')) {
        URL.revokeObjectURL(item.thumbnailUrl);
      }
    });
    setUnlockedManifest(null);
    setUnlockedItems([]);
    setActiveLightbox(null);
    setError(null);
  };

  if (unlockedManifest) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#FAFAF9]">
        <div className="max-w-[1200px] mx-auto px-6 pt-12 pb-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <p className="text-xs font-medium text-[#1D4ED8] inline-flex items-center gap-1.5 mb-2">
                <Unlock className="w-3.5 h-3.5" />
                {unlockedManifest.viewerName}님에게 허용된 프라이빗 아카이브
              </p>
              <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-[#111111]">
                {unlockedManifest.galleryTitle || galleryTitleFallback}
              </h1>
              {unlockedManifest.gallerySubtitle && (
                <p className="mt-2.5 text-sm md:text-base text-zinc-600 max-w-2xl leading-relaxed">
                  {unlockedManifest.gallerySubtitle}
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleLockAgain}
                className="px-4 py-2 text-xs font-semibold border border-zinc-300 bg-white hover:bg-zinc-100 text-[#111111] rounded-lg transition-colors cursor-pointer"
              >
                다시 잠그기
              </button>
              {isPreviewMode && onExitPreview && (
                <button
                  type="button"
                  onClick={onExitPreview}
                  className="px-4 py-2 text-xs font-semibold bg-[#111111] hover:bg-zinc-800 text-white rounded-lg transition-colors cursor-pointer"
                >
                  관리자 모드 복귀
                </button>
              )}
            </div>
          </div>
        </div>

        <MediaGrid
          items={unlockedItems}
          passes={[]}
          readOnly
          onSelectItem={setActiveLightbox}
        />

        <LightboxModal
          item={activeLightbox}
          items={unlockedItems}
          passes={[]}
          allowDownload={unlockedManifest.allowDownload}
          readOnly
          onClose={() => setActiveLightbox(null)}
          onNavigate={setActiveLightbox}
        />
      </div>
    );
  }

  return (
    <main className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-6 py-16 bg-[#FAFAF9]">
      <div className="w-full max-w-lg bg-white border border-zinc-200/90 rounded-2xl p-8 md:p-10 space-y-6">
        <div className="w-12 h-12 rounded-xl bg-zinc-100 text-[#111111] flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>

        <div>
          <p className="text-xs font-medium text-zinc-500 mb-1.5">
            {isPreviewMode ? '방문자 잠금 화면 미리보기' : '초대 전용 아카이브'}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#111111] text-balance">
            {galleryTitleFallback}
          </h1>
          <p className="mt-2.5 text-sm text-zinc-600 leading-relaxed">
            이 아카이브의 모든 사진과 동영상({bundle.itemCount}개)은 암호화되어 있습니다. 전달받은 초대 링크를 열거나 개인 접근 코드를 입력해 주세요.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void attemptUnlock(passcode);
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="vault-passcode-input"
              className="block text-xs font-semibold text-zinc-700 mb-1.5"
            >
              개인 접근 코드
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="vault-passcode-input"
                type="text"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="XXXX-XXXX-XXXX"
                className="w-full h-11 pl-10 pr-4 text-sm font-mono-tabular bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isUnlocking || !passcode.trim()}
            className="w-full h-11 inline-flex items-center justify-center gap-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isUnlocking ? '복호화 중...' : '아카이브 열기'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Quick-test helpers only visible in Owner Preview Mode */}
        {isPreviewMode && previewPasses.length > 0 && (
          <div className="pt-5 border-t border-zinc-100 space-y-2.5">
            <p className="text-xs font-medium text-zinc-500">
              관리자 테스트: 특정 초대자 시점으로 열어보기
            </p>
            <div className="flex flex-wrap gap-2">
              {previewPasses.map((pass) => (
                <button
                  key={pass.id}
                  type="button"
                  onClick={() => {
                    setPasscode(pass.secretCode);
                    void attemptUnlock(pass.secretCode);
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-zinc-100 hover:bg-zinc-200 text-[#111111] rounded-lg transition-colors cursor-pointer"
                >
                  {pass.name} {!pass.active ? '(철회됨 테스트)' : ''}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
};
