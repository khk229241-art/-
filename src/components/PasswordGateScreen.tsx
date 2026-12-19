import React, { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Lock, ShieldAlert, Unlock } from 'lucide-react';
import type { MediaItemView, SimpleGalleryConfig } from '../types/vault';
import { verifyPasswordHash } from '../lib/crypto';
import { fetchGitHubRepoMedia, fetchPublicMediaManifest } from '../lib/github';
import { MediaGrid } from './MediaGrid';
import { LightboxModal } from './LightboxModal';

interface PasswordGateScreenProps {
  config: SimpleGalleryConfig;
  isPreviewMode: boolean;
  previewItems?: MediaItemView[];
  onExitPreview?: () => void;
}

const SESSION_UNLOCK_PREFIX = 'vellum_pw_unlocked_';

export const PasswordGateScreen: React.FC<PasswordGateScreenProps> = ({
  config,
  isPreviewMode,
  previewItems,
  onExitPreview,
}) => {
  const sessionKey = `${SESSION_UNLOCK_PREFIX}${config.passwordHash.slice(0, 16)}`;
  const [password, setPassword] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [isLoadingMedia, setIsLoadingMedia] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(() => {
    if (isPreviewMode) return false;
    return sessionStorage.getItem(sessionKey) === '1';
  });
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<MediaItemView[]>([]);
  const [activeLightbox, setActiveLightbox] = useState<MediaItemView | null>(null);

  const loadAuthorizedMedia = async () => {
    if (isPreviewMode && previewItems) {
      setItems(previewItems);
      return;
    }

    setIsLoadingMedia(true);
    try {
      const collected: MediaItemView[] = [];
      if (config.sourceType === 'public-media' || config.sourceType === 'both') {
        const publicItems = await fetchPublicMediaManifest();
        collected.push(...publicItems);
      }
      if (
        (config.sourceType === 'github-repo' || config.sourceType === 'both') &&
        config.githubRepo
      ) {
        const repoItems = await fetchGitHubRepoMedia(config.githubRepo);
        collected.push(...repoItems);
      }
      setItems(collected);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : '미디어 목록을 불러오는 중 오류가 발생했습니다.'
      );
    } finally {
      setIsLoadingMedia(false);
    }
  };

  useEffect(() => {
    if (isUnlocked) {
      void loadAuthorizedMedia();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isUnlocked]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsChecking(true);
    try {
      const ok = await verifyPasswordHash(password, config.salt, config.passwordHash);
      if (!ok) {
        setError('비밀번호가 올바르지 않습니다. 다시 확인해 주세요.');
        return;
      }
      if (!isPreviewMode) {
        sessionStorage.setItem(sessionKey, '1');
      }
      setIsUnlocked(true);
      setPassword('');
    } finally {
      setIsChecking(false);
    }
  };

  const handleLock = () => {
    if (!isPreviewMode) {
      sessionStorage.removeItem(sessionKey);
    }
    setIsUnlocked(false);
    setItems([]);
    setActiveLightbox(null);
    setError(null);
  };

  if (isUnlocked) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-[#FAFAF9]">
        <div className="max-w-[1200px] mx-auto px-6 pt-12 pb-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <p className="text-xs font-medium text-[#1D4ED8] inline-flex items-center gap-1.5 mb-2">
                <Unlock className="w-3.5 h-3.5" />
                비밀번호 인증 완료
              </p>
              <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-[#111111]">
                {config.galleryTitle}
              </h1>
              {config.gallerySubtitle && (
                <p className="mt-2.5 text-sm md:text-base text-zinc-600 max-w-2xl leading-relaxed">
                  {config.gallerySubtitle}
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleLock}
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

        {isLoadingMedia ? (
          <div className="max-w-[1200px] mx-auto px-6 py-20 text-center text-sm text-zinc-500">
            저장소의 사진과 동영상을 불러오는 중...
          </div>
        ) : (
          <MediaGrid
            items={items}
            passes={[]}
            readOnly
            onSelectItem={setActiveLightbox}
          />
        )}

        <LightboxModal
          item={activeLightbox}
          items={items}
          passes={[]}
          allowDownload={config.allowDownload}
          readOnly
          onClose={() => setActiveLightbox(null)}
          onNavigate={setActiveLightbox}
        />
      </div>
    );
  }

  return (
    <main className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-6 py-16 bg-[#FAFAF9]">
      <div className="w-full max-w-md bg-white border border-zinc-200/90 rounded-2xl p-8 md:p-10 space-y-6">
        <div className="w-12 h-12 rounded-xl bg-zinc-100 text-[#111111] flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>

        <div>
          <p className="text-xs font-medium text-zinc-500 mb-1.5">
            {isPreviewMode ? '비밀번호 인증 화면 미리보기' : '접근 제한 갤러리'}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#111111] text-balance">
            {config.galleryTitle}
          </h1>
          <p className="mt-2.5 text-sm text-zinc-600 leading-relaxed">
            이 갤러리의 사진과 동영상은 허용된 사용자만 볼 수 있습니다. 올바른 비밀번호를 입력해 주세요.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="gallery-password-input"
              className="block text-xs font-semibold text-zinc-700 mb-1.5"
            >
              비밀번호
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="gallery-password-input"
                type="password"
                required
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="비밀번호 입력"
                className="w-full h-11 pl-10 pr-4 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]"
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
            disabled={isChecking || !password.trim()}
            className="w-full h-11 inline-flex items-center justify-center gap-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isChecking ? '확인 중...' : '갤러리 열기'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {isPreviewMode && onExitPreview && (
          <div className="pt-3 border-t border-zinc-100 flex justify-end">
            <button
              type="button"
              onClick={onExitPreview}
              className="text-xs font-medium text-zinc-500 hover:text-[#111111] cursor-pointer"
            >
              관리자 모드로 돌아가기
            </button>
          </div>
        )}
      </div>
    </main>
  );
};
