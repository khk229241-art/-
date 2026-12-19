import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownRight } from 'lucide-react';
import type {
  EncryptedVaultBundle,
  MediaItemRecord,
  MediaItemView,
  SimpleGalleryConfig,
  VaultSettings,
  ViewerPass,
} from './types/vault';
import {
  DEFAULT_SETTINGS,
  HERO_IMAGE_PATH,
  createViewFromRecord,
  deleteMediaRecord,
  deletePass,
  ensureInitialSeed,
  loadAllMediaRecords,
  loadAllPasses,
  loadVaultSettings,
  saveMediaRecord,
  savePass,
  saveVaultSettings,
} from './lib/storage';
import { buildEncryptedVaultBundle } from './lib/crypto';
import { fetchPublicMediaManifest } from './lib/github';
import { TopBar } from './components/TopBar';
import { MediaGrid } from './components/MediaGrid';
import { LightboxModal } from './components/LightboxModal';
import { PermissionEditModal, UploadSection } from './components/MediaUploadModal';
import { AccessControlSection } from './components/AccessControlSection';
import { GitHubDeploySection } from './components/GitHubDeploySection';
import { VaultLockScreen } from './components/VaultLockScreen';
import { PasswordGateScreen } from './components/PasswordGateScreen';

export default function App() {
  const [isBooting, setIsBooting] = useState(true);
  const [deployedBundle, setDeployedBundle] = useState<EncryptedVaultBundle | null>(null);
  const [deployedPasswordConfig, setDeployedPasswordConfig] =
    useState<SimpleGalleryConfig | null>(null);
  const [forceStudioMode, setForceStudioMode] = useState(false);

  const [records, setRecords] = useState<MediaItemRecord[]>([]);
  const [repoImportedItems, setRepoImportedItems] = useState<MediaItemView[]>([]);
  const [passes, setPasses] = useState<ViewerPass[]>([]);
  const [settings, setSettings] = useState<VaultSettings>(DEFAULT_SETTINGS);

  const [previewBundle, setPreviewBundle] = useState<EncryptedVaultBundle | null>(null);
  const [previewPasswordConfig, setPreviewPasswordConfig] =
    useState<SimpleGalleryConfig | null>(null);
  const [isBuildingPreview, setIsBuildingPreview] = useState(false);

  const [lightboxItem, setLightboxItem] = useState<MediaItemView | null>(null);
  const [editingPermissionItem, setEditingPermissionItem] =
    useState<MediaItemView | null>(null);

  const refreshLocalVault = useCallback(async () => {
    await ensureInitialSeed();
    const [loadedMedia, loadedPasses, loadedSettings] = await Promise.all([
      loadAllMediaRecords(),
      loadAllPasses(),
      loadVaultSettings(),
    ]);
    setRecords(loadedMedia);
    setPasses(loadedPasses);
    setSettings(loadedSettings);
  }, []);

  useEffect(() => {
    let active = true;
    const boot = async () => {
      // 1. Check for encrypted vault.json (GitHub Pages full encryption mode)
      try {
        const resp = await fetch('./vault.json', { cache: 'no-store' });
        if (resp.ok) {
          const contentType = resp.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const json = (await resp.json()) as EncryptedVaultBundle;
            if (json && json.version === 1 && Array.isArray(json.viewerSlots)) {
              if (active) setDeployedBundle(json);
            }
          }
        }
      } catch {
        // Not deployed with vault.json
      }

      // 2. Check for simple password-gate config (GitHub Pages password auth mode)
      try {
        const cfgResp = await fetch('./gallery-config.json', { cache: 'no-store' });
        if (cfgResp.ok) {
          const contentType = cfgResp.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const cfg = (await cfgResp.json()) as SimpleGalleryConfig;
            if (cfg && cfg.mode === 'password-gate' && cfg.passwordHash) {
              if (active) setDeployedPasswordConfig(cfg);
            }
          }
        }
      } catch {
        // Not deployed with gallery-config.json
      }

      const publicMedia = await fetchPublicMediaManifest();
      if (active && publicMedia.length > 0) {
        setRepoImportedItems(publicMedia);
      }

      await refreshLocalVault();
      if (active) setIsBooting(false);
    };
    void boot();
    return () => {
      active = false;
    };
  }, [refreshLocalVault]);

  const localViews = useMemo(() => {
    return records.map((rec) => createViewFromRecord(rec));
  }, [records]);

  const mediaViews = useMemo(() => {
    return [...repoImportedItems, ...localViews];
  }, [repoImportedItems, localViews]);

  useEffect(() => {
    return () => {
      localViews.forEach((view) => {
        if (view.mediaUrl.startsWith('blob:')) URL.revokeObjectURL(view.mediaUrl);
        if (view.thumbnailUrl !== view.mediaUrl && view.thumbnailUrl.startsWith('blob:')) {
          URL.revokeObjectURL(view.thumbnailUrl);
        }
      });
    };
  }, [localViews]);

  const handleAddMedia = async (newRecords: MediaItemRecord[]) => {
    for (const rec of newRecords) {
      await saveMediaRecord(rec);
    }
    await refreshLocalVault();
  };

  const handleDeleteMedia = async (id: string) => {
    if (id.startsWith('gh-')) {
      setRepoImportedItems((prev) => prev.filter((item) => item.id !== id));
      if (lightboxItem?.id === id) setLightboxItem(null);
      return;
    }
    await deleteMediaRecord(id);
    if (lightboxItem?.id === id) setLightboxItem(null);
    await refreshLocalVault();
  };

  const handleSavePermissions = async (itemId: string, allowedViewerIds: string[]) => {
    const target = records.find((r) => r.id === itemId);
    if (!target) return;
    await saveMediaRecord({ ...target, allowedViewerIds });
    await refreshLocalVault();
  };

  const handleAddPass = async (pass: ViewerPass) => {
    await savePass(pass);
    await refreshLocalVault();
  };

  const handleUpdatePass = async (pass: ViewerPass) => {
    await savePass(pass);
    await refreshLocalVault();
  };

  const handleDeletePass = async (id: string) => {
    await deletePass(id);
    await refreshLocalVault();
  };

  const handleUpdateSettings = async (nextSettings: VaultSettings) => {
    await saveVaultSettings(nextSettings);
    setSettings(nextSettings);
  };

  const handleToggleLockPreview = async () => {
    if (deployedBundle || deployedPasswordConfig) {
      setForceStudioMode((prev) => !prev);
      return;
    }

    if (previewBundle || previewPasswordConfig) {
      setPreviewBundle(null);
      setPreviewPasswordConfig(null);
      return;
    }

    setIsBuildingPreview(true);
    try {
      const bundle = await buildEncryptedVaultBundle(records, passes, settings);
      setPreviewBundle(bundle);
    } catch {
      document.getElementById('access')?.scrollIntoView({ behavior: 'smooth' });
    } finally {
      setIsBuildingPreview(false);
    }
  };

  if (isBooting) {
    return (
      <div className="min-h-screen bg-[#FAFAF9] flex items-center justify-center">
        <p className="text-sm text-zinc-500">아카이브를 불러오는 중...</p>
      </div>
    );
  }

  const isDeployedSite = Boolean(deployedBundle || deployedPasswordConfig);
  const isDeployedLocked = isDeployedSite && !forceStudioMode;
  const activeLockBundle = isDeployedLocked ? deployedBundle : previewBundle;
  const activePasswordConfig = isDeployedLocked
    ? deployedPasswordConfig
    : previewPasswordConfig;

  const isLockedView = Boolean(activeLockBundle || activePasswordConfig);

  return (
    <div id="top" className="min-h-screen bg-[#FAFAF9] text-[#111111]">
      <TopBar
        isLockedView={isLockedView}
        isDeployedVault={isDeployedSite}
        onToggleLockPreview={() => void handleToggleLockPreview()}
      />

      {activeLockBundle ? (
        <VaultLockScreen
          bundle={activeLockBundle}
          isPreviewMode={!isDeployedLocked}
          previewPasses={passes}
          galleryTitleFallback={settings.galleryTitle}
          onExitPreview={() => setPreviewBundle(null)}
        />
      ) : activePasswordConfig ? (
        <PasswordGateScreen
          config={activePasswordConfig}
          isPreviewMode={!isDeployedLocked}
          previewItems={mediaViews}
          onExitPreview={() => setPreviewPasswordConfig(null)}
        />
      ) : (
        <main>
          {/* Editorial Split Hero */}
          <section className="max-w-[1200px] mx-auto px-6 pt-12 pb-14">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between py-2">
                <div>
                  <p className="text-xs font-medium text-zinc-500 mb-4">
                    프라이빗 사진 · 동영상 볼트 · GitHub Pages 지원
                  </p>
                  <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight text-[#111111] leading-[1.12] text-balance">
                    허용된 사람에게만 열리는 나만의 사진과 동영상 아카이브
                  </h1>
                  <p className="mt-5 text-base text-zinc-600 leading-relaxed max-w-xl">
                    GitHub 저장소에 업로드한 사진과 동영상을 깔끔한 반응형 갤러리로 모아보고, GitHub Pages 접속 시 비밀번호 입력 또는 초대 키 인증을 거쳐야만 열람할 수 있도록 구성합니다.
                  </p>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <a
                    href="#upload"
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold bg-[#111111] hover:bg-zinc-800 text-white rounded-lg transition-colors whitespace-nowrap"
                  >
                    사진 · 동영상 추가하기
                    <ArrowDownRight className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    disabled={isBuildingPreview}
                    onClick={() => void handleToggleLockPreview()}
                    className="px-5 py-3 text-sm font-semibold border border-zinc-300 bg-white hover:bg-zinc-100 text-[#111111] rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {isBuildingPreview ? '잠금 화면 준비 중...' : '잠금 화면 미리보기'}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full min-h-[280px] lg:min-h-[400px] rounded-2xl overflow-hidden border border-zinc-200/80 bg-zinc-100">
                  <img
                    src={HERO_IMAGE_PATH}
                    alt="자연광이 스며드는 미니멀한 프라이빗 사진 아카이브 공간"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>

            {/* 4-column unboxed editorial metric strip directly below hero split */}
            <div className="mt-12 pt-8 border-t border-zinc-200/80 grid grid-cols-2 lg:grid-cols-4 gap-8">
              <div>
                <p className="text-xs text-zinc-500">보관된 미디어</p>
                <p className="mt-1 font-display text-2xl font-semibold font-mono-tabular text-[#111111]">
                  {mediaViews.length}개
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  사진 {mediaViews.filter((r) => r.kind === 'image').length} · 동영상{' '}
                  {mediaViews.filter((r) => r.kind === 'video').length}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">활성 초대 대상</p>
                <p className="mt-1 font-display text-2xl font-semibold font-mono-tabular text-[#111111]">
                  {passes.filter((p) => p.active).length}명
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  개별 초대 코드 · 비밀번호 잠금
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">보안 인증</p>
                <p className="mt-1 font-display text-2xl font-semibold font-mono-tabular text-[#111111]">
                  AES-256 / SHA-256
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  PBKDF2 키 래핑 및 비밀번호 검증
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">배포 방식</p>
                <p className="mt-1 font-display text-2xl font-semibold text-[#111111]">
                  GitHub Pages
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Actions 자동 빌드 · 폴더 자동 스캔
                </p>
              </div>
            </div>
          </section>

          <MediaGrid
            items={mediaViews}
            passes={passes}
            onSelectItem={setLightboxItem}
            onEditPermissions={setEditingPermissionItem}
            onDeleteItem={(id) => void handleDeleteMedia(id)}
          />

          <UploadSection passes={passes} onAddMedia={handleAddMedia} />

          <AccessControlSection
            passes={passes}
            settings={settings}
            onAddPass={handleAddPass}
            onUpdatePass={handleUpdatePass}
            onDeletePass={handleDeletePass}
            onUpdateSettings={handleUpdateSettings}
          />

          <GitHubDeploySection
            records={records}
            passes={passes}
            settings={settings}
            onImportGitHubItems={(items) => setRepoImportedItems(items)}
            onTestBundleInLockScreen={(bundle) => {
              setPreviewPasswordConfig(null);
              setPreviewBundle(bundle);
            }}
            onTestPasswordGate={(cfg) => {
              setPreviewBundle(null);
              setPreviewPasswordConfig(cfg);
            }}
          />
        </main>
      )}

      <footer className="border-t border-zinc-200/80 py-8 px-6">
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <span>Vellum Archive · 클라이언트 암호화 기반 프라이빗 미디어 공유</span>
          <span>정적 GitHub Pages 배포용으로 설계됨</span>
        </div>
      </footer>

      <LightboxModal
        item={lightboxItem}
        items={mediaViews}
        passes={passes}
        allowDownload={settings.allowDownload}
        readOnly={false}
        onClose={() => setLightboxItem(null)}
        onNavigate={setLightboxItem}
      />

      <PermissionEditModal
        key={editingPermissionItem?.id || 'closed'}
        item={editingPermissionItem}
        passes={passes}
        onClose={() => setEditingPermissionItem(null)}
        onSave={handleSavePermissions}
      />
    </div>
  );
}
