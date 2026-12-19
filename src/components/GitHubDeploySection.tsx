import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FolderGit2,
  GitBranch,
  KeyRound,
  Lock,
  Send,
} from 'lucide-react';
import type {
  EncryptedVaultBundle,
  GitHubRepoSource,
  MediaItemRecord,
  MediaItemView,
  SimpleGalleryConfig,
  VaultSettings,
  ViewerPass,
} from '../types/vault';
import {
  buildEncryptedVaultBundle,
  generateSaltBase64,
  hashPasswordWithSalt,
} from '../lib/crypto';
import { fetchGitHubRepoMedia, pushVaultToGitHub } from '../lib/github';
import { formatBytes } from './MediaGrid';

interface GitHubDeploySectionProps {
  records: MediaItemRecord[];
  passes: ViewerPass[];
  settings: VaultSettings;
  onImportGitHubItems: (items: MediaItemView[]) => void;
  onTestBundleInLockScreen: (bundle: EncryptedVaultBundle) => void;
  onTestPasswordGate: (config: SimpleGalleryConfig) => void;
}

export const GitHubDeploySection: React.FC<GitHubDeploySectionProps> = ({
  records,
  passes,
  settings,
  onImportGitHubItems,
  onTestBundleInLockScreen,
  onTestPasswordGate,
}) => {
  const [deployMode, setDeployMode] = useState<'password-gate' | 'encrypted-vault'>(
    'password-gate'
  );

  // Mode A: Simple Password Gate + GitHub Repo / public/media
  const [gatePassword, setGatePassword] = useState('');
  const [repoOwner, setRepoOwner] = useState('');
  const [repoName, setRepoName] = useState('');
  const [repoBranch, setRepoBranch] = useState('main');
  const [repoFolder, setRepoFolder] = useState('public/media');
  const [isFetchingRepo, setIsFetchingRepo] = useState(false);
  const [repoFetchMsg, setRepoFetchMsg] = useState<string | null>(null);

  // Mode B: Encrypted Vault
  const [progress, setProgress] = useState<number | null>(null);
  const [progressLabel, setProgressLabel] = useState('');
  const [lastBundle, setLastBundle] = useState<EncryptedVaultBundle | null>(null);
  const [lastBundleJson, setLastBundleJson] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Optional direct GitHub push
  const [showDirectPush, setShowDirectPush] = useState(false);
  const [ghToken, setGhToken] = useState('');
  const [isPushing, setIsPushing] = useState(false);
  const [pushResult, setPushResult] = useState<{ commitUrl: string; pagesUrl: string } | null>(null);

  const buildSimpleConfig = async (): Promise<SimpleGalleryConfig | null> => {
    setError(null);
    if (gatePassword.trim().length < 4) {
      setError('GitHub Pages 잠금에 사용할 비밀번호를 4자 이상 입력해 주세요.');
      return null;
    }
    const salt = generateSaltBase64();
    const passwordHash = await hashPasswordWithSalt(gatePassword, salt);
    const hasRepo = Boolean(repoOwner.trim() && repoName.trim());

    const githubRepo: GitHubRepoSource | undefined = hasRepo
      ? {
          owner: repoOwner.trim(),
          repo: repoName.trim(),
          branch: repoBranch.trim() || 'main',
          path: repoFolder.trim() || 'public/media',
        }
      : undefined;

    return {
      version: 1,
      mode: 'password-gate',
      galleryTitle: settings.galleryTitle,
      gallerySubtitle: settings.gallerySubtitle,
      allowDownload: settings.allowDownload,
      salt,
      passwordHash,
      sourceType: hasRepo ? 'both' : 'public-media',
      githubRepo,
      updatedAt: new Date().toISOString(),
    };
  };

  const handleLoadFromGitHubRepo = async () => {
    setError(null);
    setRepoFetchMsg(null);
    setIsFetchingRepo(true);
    try {
      const items = await fetchGitHubRepoMedia(
        {
          owner: repoOwner,
          repo: repoName,
          branch: repoBranch,
          path: repoFolder,
        },
        ghToken || undefined
      );
      if (items.length === 0) {
        setRepoFetchMsg('지정한 경로에 사진 또는 동영상 파일이 없습니다.');
      } else {
        onImportGitHubItems(items);
        setRepoFetchMsg(
          `${items.length}개의 GitHub 저장소 미디어를 위 갤러리에 불러왔습니다.`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'GitHub 저장소 미디어를 불러오지 못했습니다.'
      );
    } finally {
      setIsFetchingRepo(false);
    }
  };

  const triggerDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadSimpleConfig = async () => {
    const cfg = await buildSimpleConfig();
    if (!cfg) return;
    triggerDownload('gallery-config.json', JSON.stringify(cfg, null, 2));
  };

  const handlePreviewPasswordGate = async () => {
    const cfg = await buildSimpleConfig();
    if (!cfg) return;
    onTestPasswordGate(cfg);
  };

  const generateBundle = async (): Promise<{
    bundle: EncryptedVaultBundle;
    json: string;
  } | null> => {
    setError(null);
    setProgress(5);
    setProgressLabel('암호화 준비 중...');
    try {
      const bundle = await buildEncryptedVaultBundle(
        records,
        passes,
        settings,
        (pct, label) => {
          setProgress(pct);
          setProgressLabel(label);
        }
      );
      const json = JSON.stringify(bundle);
      setLastBundle(bundle);
      setLastBundleJson(json);
      return { bundle, json };
    } catch (err) {
      setError(err instanceof Error ? err.message : '암호화 번들 생성에 실패했습니다.');
      return null;
    } finally {
      setTimeout(() => setProgress(null), 900);
    }
  };

  const handleDownloadVault = async () => {
    const generated = await generateBundle();
    if (!generated) return;
    triggerDownload('vault.json', generated.json);
  };

  const handlePreviewEncrypted = async () => {
    const generated = lastBundle
      ? { bundle: lastBundle, json: lastBundleJson! }
      : await generateBundle();
    if (!generated) return;
    onTestBundleInLockScreen(generated.bundle);
  };

  const handleDirectPush = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPushResult(null);
    setIsPushing(true);
    try {
      if (deployMode === 'password-gate') {
        const cfg = await buildSimpleConfig();
        if (!cfg) return;
        const result = await pushVaultToGitHub({
          owner: repoOwner,
          repo: repoName,
          branch: repoBranch,
          token: ghToken,
          filePath: 'public/gallery-config.json',
          jsonContent: JSON.stringify(cfg, null, 2),
          commitMessage: 'Configure GitHub Pages password gate',
        });
        setPushResult(result);
      } else {
        const generated = await generateBundle();
        if (!generated) return;
        const result = await pushVaultToGitHub({
          owner: repoOwner,
          repo: repoName,
          branch: repoBranch,
          token: ghToken,
          filePath: 'public/vault.json',
          jsonContent: generated.json,
          commitMessage: `Update encrypted vault (${records.length} items)`,
        });
        setPushResult(result);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GitHub 업로드 중 오류가 발생했습니다.');
    } finally {
      setIsPushing(false);
    }
  };

  const activePassCount = passes.filter((p) => p.active).length;

  return (
    <section id="deploy" className="max-w-[1200px] mx-auto px-6 py-16 border-t border-zinc-200/80">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-5">
          <p className="text-xs font-medium text-zinc-500 mb-2">GitHub Pages 배포</p>
          <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#111111]">
            저장소 연동 및 비밀번호 잠금 배포
          </h2>
          <p className="mt-3 text-sm text-zinc-600 leading-relaxed">
            GitHub 저장소에 올린 사진·동영상을 반응형 갤러리로 자동 수집하거나, 파일 자체를 암호화하여 GitHub Pages에서 비밀번호 인증 후에만 열람하도록 배포할 수 있습니다.
          </p>

          <ol className="mt-7 space-y-4 text-sm text-zinc-700">
            <li className="flex gap-3.5">
              <span className="font-mono-tabular text-xs font-semibold text-[#1D4ED8] pt-0.5 shrink-0">
                01.
              </span>
              <span>
                사진·동영상 파일을 저장소의 <code className="font-mono-tabular text-xs bg-zinc-100 px-1.5 py-0.5 rounded">public/media/</code> 폴더에 올리거나 아래에서 GitHub 저장소 경로를 연결합니다.
              </span>
            </li>
            <li className="flex gap-3.5">
              <span className="font-mono-tabular text-xs font-semibold text-[#1D4ED8] pt-0.5 shrink-0">
                02.
              </span>
              <span>
                생성된 <code className="font-mono-tabular text-xs bg-zinc-100 px-1.5 py-0.5 rounded">gallery-config.json</code> (비밀번호 잠금) 또는 <code className="font-mono-tabular text-xs bg-zinc-100 px-1.5 py-0.5 rounded">vault.json</code> (파일 암호화)을 <code className="font-mono-tabular text-xs bg-zinc-100 px-1.5 py-0.5 rounded">public/</code> 폴더에 넣고 푸시합니다.
              </span>
            </li>
            <li className="flex gap-3.5">
              <span className="font-mono-tabular text-xs font-semibold text-[#1D4ED8] pt-0.5 shrink-0">
                03.
              </span>
              <span>
                저장소 <strong>Settings &rarr; Pages &rarr; Source: GitHub Actions</strong>를 설정한 뒤, <strong>Releases &rarr; Draft a new release</strong>에서 새 릴리스를 발행하면 자동 빌드 및 배포가 완료됩니다.
              </span>
            </li>
          </ol>
        </div>

        <div className="lg:col-span-7 space-y-5">
          {/* Mode selector */}
          <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-xl border border-zinc-200/70">
            <button
              type="button"
              onClick={() => {
                setDeployMode('password-gate');
                setError(null);
              }}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                deployMode === 'password-gate'
                  ? 'bg-white text-[#111111] shadow-xs'
                  : 'text-zinc-600 hover:text-[#111111]'
              }`}
            >
              저장소 폴더 + 비밀번호 인증
            </button>
            <button
              type="button"
              onClick={() => {
                setDeployMode('encrypted-vault');
                setError(null);
              }}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                deployMode === 'encrypted-vault'
                  ? 'bg-white text-[#111111] shadow-xs'
                  : 'text-zinc-600 hover:text-[#111111]'
              }`}
            >
              파일 전체 암호화 볼트 (AES-256)
            </button>
          </div>

          {deployMode === 'password-gate' ? (
            <div className="bg-white border border-zinc-200/90 rounded-2xl p-6 md:p-8 space-y-6">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#111111] flex items-center gap-2">
                  <FolderGit2 className="w-4 h-4 text-[#1D4ED8]" />
                  GitHub 저장소 미디어 연결 및 비밀번호 잠금
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  저장소 경로를 연결하면 업로드한 사진·동영상을 바로 모아볼 수 있으며, 비밀번호는 PBKDF2-SHA256 해시로 안전하게 저장됩니다.
                </p>
              </div>

              {/* GitHub Repo Connector */}
              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200/80 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      GitHub 아이디
                    </label>
                    <input
                      type="text"
                      value={repoOwner}
                      onChange={(e) => setRepoOwner(e.target.value)}
                      placeholder="예: octocat"
                      className="w-full h-9 px-3 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      저장소 이름
                    </label>
                    <input
                      type="text"
                      value={repoName}
                      onChange={(e) => setRepoName(e.target.value)}
                      placeholder="예: my-photo-gallery"
                      className="w-full h-9 px-3 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      브랜치
                    </label>
                    <input
                      type="text"
                      value={repoBranch}
                      onChange={(e) => setRepoBranch(e.target.value)}
                      placeholder="main"
                      className="w-full h-9 px-3 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      사진·동영상 폴더 경로
                    </label>
                    <input
                      type="text"
                      value={repoFolder}
                      onChange={(e) => setRepoFolder(e.target.value)}
                      placeholder="public/media"
                      className="w-full h-9 px-3 text-xs font-mono-tabular bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-zinc-500">
                    공개 저장소 폴더의 이미지·영상을 즉시 불러옵니다.
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleLoadFromGitHubRepo()}
                    disabled={isFetchingRepo || !repoOwner.trim() || !repoName.trim()}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-[#111111] hover:bg-zinc-800 text-white rounded-lg transition-colors disabled:opacity-45 cursor-pointer"
                  >
                    {isFetchingRepo ? '불러오는 중...' : '저장소 미디어 불러오기'}
                  </button>
                </div>

                {repoFetchMsg && (
                  <p className="text-xs font-medium text-[#1D4ED8]">{repoFetchMsg}</p>
                )}
              </div>

              {/* Password Input */}
              <div>
                <label
                  htmlFor="simple-gate-password"
                  className="block text-xs font-semibold text-zinc-700 mb-1.5"
                >
                  GitHub Pages 접속 비밀번호 설정
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="simple-gate-password"
                    type="password"
                    value={gatePassword}
                    onChange={(e) => setGatePassword(e.target.value)}
                    placeholder="4자 이상의 비밀번호 입력"
                    className="w-full h-10 pl-10 pr-3.5 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>
              </div>

              {error && (
                <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200/80 rounded-lg px-3.5 py-2.5">
                  {error}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleDownloadSimpleConfig()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white rounded-lg transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  gallery-config.json 다운로드
                </button>
                <button
                  type="button"
                  onClick={() => void handlePreviewPasswordGate()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-zinc-100 hover:bg-zinc-200 text-[#111111] rounded-lg transition-colors cursor-pointer"
                >
                  비밀번호 인증 화면 미리보기
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-zinc-200/90 rounded-2xl p-6 md:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-zinc-100">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#111111] flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#1D4ED8]" />
                    배포용 암호화 볼트 생성
                  </h3>
                  <p className="text-xs text-zinc-500 mt-1 font-mono-tabular">
                    미디어 {records.length}개 · 활성 초대자 {activePassCount}명
                    {lastBundleJson ? ` · 번들 크기 ${formatBytes(lastBundleJson.length)}` : ''}
                  </p>
                </div>
              </div>

              {progress !== null && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-700 font-medium">{progressLabel}</span>
                    <span className="font-mono-tabular text-zinc-500">{progress}%</span>
                  </div>
                  <div className="w-full h-2 bg-zinc-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1D4ED8] transition-all duration-200"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              {error && (
                <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200/80 rounded-lg px-3.5 py-2.5">
                  {error}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleDownloadVault()}
                  disabled={progress !== null}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  암호화된 vault.json 다운로드
                </button>

                <button
                  type="button"
                  onClick={() => void handlePreviewEncrypted()}
                  disabled={progress !== null}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-zinc-100 hover:bg-zinc-200 text-[#111111] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  실제 복호화 잠금 테스트
                </button>
              </div>
            </div>
          )}

          {/* Optional direct GitHub API commit */}
          <div className="bg-white border border-zinc-200/90 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowDirectPush((v) => !v)}
              className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-zinc-50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <GitBranch className="w-4 h-4 text-zinc-500" />
                <span className="text-sm font-semibold text-[#111111]">
                  GitHub 저장소에 바로 커밋 · 배포 트리거 (선택)
                </span>
              </div>
              {showDirectPush ? (
                <ChevronUp className="w-4 h-4 text-zinc-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-zinc-500" />
              )}
            </button>

            {showDirectPush && (
              <form
                onSubmit={handleDirectPush}
                className="px-6 pb-6 pt-2 border-t border-zinc-100 space-y-4"
              >
                <p className="text-xs text-zinc-500 leading-relaxed">
                  GitHub Fine-grained Personal Access Token(Contents: Read &amp; Write 권한)을 입력하면 현재 선택된 설정 파일(<code className="font-mono-tabular">{deployMode === 'password-gate' ? 'public/gallery-config.json' : 'public/vault.json'}</code>)을 저장소에 바로 커밋합니다.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      GitHub 아이디
                    </label>
                    <input
                      type="text"
                      required
                      value={repoOwner}
                      onChange={(e) => setRepoOwner(e.target.value)}
                      placeholder="username"
                      className="w-full h-9 px-3 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      저장소 이름
                    </label>
                    <input
                      type="text"
                      required
                      value={repoName}
                      onChange={(e) => setRepoName(e.target.value)}
                      placeholder="private-gallery"
                      className="w-full h-9 px-3 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      브랜치
                    </label>
                    <input
                      type="text"
                      required
                      value={repoBranch}
                      onChange={(e) => setRepoBranch(e.target.value)}
                      placeholder="main"
                      className="w-full h-9 px-3 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Personal Access Token
                  </label>
                  <input
                    type="password"
                    required
                    value={ghToken}
                    onChange={(e) => setGhToken(e.target.value)}
                    placeholder="github_pat_..."
                    className="w-full h-9 px-3 text-xs font-mono-tabular bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>

                {pushResult && (
                  <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs space-y-1.5">
                    <p className="font-semibold text-[#111111]">
                      GitHub 저장소에 설정 파일을 커밋했습니다.
                    </p>
                    <div className="flex flex-wrap gap-4">
                      <a
                        href={pushResult.commitUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline"
                      >
                        커밋 확인 <ExternalLink className="w-3 h-3" />
                      </a>
                      <a
                        href={pushResult.pagesUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline"
                      >
                        GitHub Pages 주소 <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isPushing}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#111111] hover:bg-zinc-800 text-white rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {isPushing
                      ? '푸시 중...'
                      : deployMode === 'password-gate'
                      ? 'public/gallery-config.json 커밋'
                      : 'public/vault.json 커밋'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
