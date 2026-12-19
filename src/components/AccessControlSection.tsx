import React, { useState } from 'react';
import { Check, Copy, KeyRound, Link2, RefreshCw, ShieldOff, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import type { VaultSettings, ViewerPass } from '../types/vault';
import { buildInviteUrl, generateSecretPasscode } from '../lib/crypto';

interface AccessControlSectionProps {
  passes: ViewerPass[];
  settings: VaultSettings;
  onAddPass: (pass: ViewerPass) => Promise<void>;
  onUpdatePass: (pass: ViewerPass) => Promise<void>;
  onDeletePass: (id: string) => Promise<void>;
  onUpdateSettings: (settings: VaultSettings) => Promise<void>;
}

export const AccessControlSection: React.FC<AccessControlSectionProps> = ({
  passes,
  settings,
  onAddPass,
  onUpdatePass,
  onDeletePass,
  onUpdateSettings,
}) => {
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [secretCode, setSecretCode] = useState(() => generateSecretPasscode());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [titleDraft, setTitleDraft] = useState(settings.galleryTitle);
  const [subtitleDraft, setSubtitleDraft] = useState(settings.gallerySubtitle);
  const [allowDownload, setAllowDownload] = useState(settings.allowDownload);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const copyText = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleCreatePass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !secretCode.trim()) return;
    await onAddPass({
      id: `pass-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      note: note.trim(),
      secretCode: secretCode.trim(),
      active: true,
      createdAt: Date.now(),
    });
    setName('');
    setNote('');
    setSecretCode(generateSecretPasscode());
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateSettings({
      ...settings,
      galleryTitle: titleDraft.trim() || '프라이빗 아카이브',
      gallerySubtitle: subtitleDraft.trim(),
      allowDownload,
      updatedAt: Date.now(),
    });
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 2000);
  };

  return (
    <section id="access" className="max-w-[1200px] mx-auto px-6 py-16 border-t border-zinc-200/80">
      <div className="mb-10">
        <p className="text-xs font-medium text-zinc-500 mb-2">초대자 관리</p>
        <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#111111]">
          열람 허용 대상 및 초대 링크
        </h2>
        <p className="mt-2.5 text-sm text-zinc-600 max-w-2xl leading-relaxed">
          사람마다 고유한 암호화 패스와 원클릭 초대 링크를 발급합니다. 특정 사람의 접근을 차단하려면 해당 패스를 &lsquo;철회&rsquo;한 뒤 GitHub에 다시 배포하세요.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Add Pass & Settings */}
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleCreatePass}
            className="bg-white border border-zinc-200/90 rounded-2xl p-6 space-y-4"
          >
            <h3 className="font-display text-base font-semibold text-[#111111] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#1D4ED8]" />
              새 초대자 추가
            </h3>

            <div>
              <label
                htmlFor="viewer-name"
                className="block text-xs font-semibold text-zinc-700 mb-1.5"
              >
                초대할 사람 · 그룹 이름
              </label>
              <input
                id="viewer-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: 서연, 대학 동기 모임"
                className="w-full h-10 px-3.5 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <label
                htmlFor="viewer-note"
                className="block text-xs font-semibold text-zinc-700 mb-1.5"
              >
                메모 (선택)
              </label>
              <input
                id="viewer-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="예: 제주 여행 영상만 공유"
                className="w-full h-10 px-3.5 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="viewer-code"
                  className="text-xs font-semibold text-zinc-700"
                >
                  접근 비밀 코드
                </label>
                <button
                  type="button"
                  onClick={() => setSecretCode(generateSecretPasscode())}
                  className="inline-flex items-center gap-1 text-xs text-[#1D4ED8] hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  새 코드 생성
                </button>
              </div>
              <input
                id="viewer-code"
                type="text"
                required
                value={secretCode}
                onChange={(e) => setSecretCode(e.target.value)}
                className="w-full h-10 px-3.5 text-sm font-mono-tabular bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <button
              type="submit"
              className="w-full h-10 bg-[#111111] hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              초대 패스 발급하기
            </button>
          </form>

          {/* Gallery Settings */}
          <form
            onSubmit={handleSaveSettings}
            className="bg-white border border-zinc-200/90 rounded-2xl p-6 space-y-4"
          >
            <h3 className="font-display text-base font-semibold text-[#111111]">
              공유 갤러리 정보
            </h3>

            <div>
              <label
                htmlFor="gallery-title"
                className="block text-xs font-semibold text-zinc-700 mb-1.5"
              >
                잠금 화면 · 갤러리 제목
              </label>
              <input
                id="gallery-title"
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                className="w-full h-10 px-3.5 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <label
                htmlFor="gallery-subtitle"
                className="block text-xs font-semibold text-zinc-700 mb-1.5"
              >
                안내 문구
              </label>
              <textarea
                id="gallery-subtitle"
                rows={2}
                value={subtitleDraft}
                onChange={(e) => setSubtitleDraft(e.target.value)}
                className="w-full p-3 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8] resize-none"
              />
            </div>

            <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
              <span className="text-xs font-medium text-zinc-700">
                초대자에게 원본 파일 다운로드 허용
              </span>
              <input
                type="checkbox"
                checked={allowDownload}
                onChange={(e) => setAllowDownload(e.target.checked)}
                className="accent-[#1D4ED8] w-4 h-4"
              />
            </label>

            <div className="flex items-center justify-between pt-1">
              {settingsSaved ? (
                <span className="text-xs font-medium text-[#1D4ED8]">저장되었습니다</span>
              ) : (
                <span />
              )}
              <button
                type="submit"
                className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-[#111111] text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                설정 저장
              </button>
            </div>
          </form>
        </div>

        {/* Right: Pass List */}
        <div className="lg:col-span-7 bg-white border border-zinc-200/90 rounded-2xl divide-y divide-zinc-100">
          <div className="px-6 py-4 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#111111]">
              발급된 초대 패스 ({passes.length})
            </h3>
            <span className="text-xs text-zinc-500 font-mono-tabular">
              활성 {passes.filter((p) => p.active).length}명
            </span>
          </div>

          {passes.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500">
              아직 발급된 초대 패스가 없습니다. 왼쪽 양식에서 첫 번째 초대자를 등록하세요.
            </div>
          ) : (
            passes.map((pass) => {
              const inviteUrl = buildInviteUrl(pass.secretCode);
              const dateLabel = new Date(pass.createdAt).toLocaleDateString('ko-KR');

              return (
                <div
                  key={pass.id}
                  className={`p-6 transition-colors ${
                    pass.active ? '' : 'bg-zinc-50/70 opacity-75'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <span className="text-base font-semibold text-[#111111] truncate">
                          {pass.name}
                        </span>
                        <span
                          className={`text-xs font-medium inline-flex items-center gap-1 ${
                            pass.active ? 'text-[#1D4ED8]' : 'text-zinc-500'
                          }`}
                        >
                          {pass.active ? (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5" />
                              열람 가능
                            </>
                          ) : (
                            <>
                              <ShieldOff className="w-3.5 h-3.5" />
                              접근 철회됨
                            </>
                          )}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
                        <span className="font-mono-tabular inline-flex items-center gap-1">
                          <KeyRound className="w-3 h-3" />
                          {pass.secretCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">발급 {dateLabel}</span>
                        {pass.note && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{pass.note}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => copyText(pass.secretCode, `code-${pass.id}`)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-zinc-100 hover:bg-zinc-200 text-[#111111] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {copiedKey === `code-${pass.id}` ? (
                          <Check className="w-3.5 h-3.5 text-[#1D4ED8]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        코드 복사
                      </button>

                      <button
                        type="button"
                        onClick={() => copyText(inviteUrl, `url-${pass.id}`)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1D4ED8]/10 hover:bg-[#1D4ED8]/15 text-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {copiedKey === `url-${pass.id}` ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Link2 className="w-3.5 h-3.5" />
                        )}
                        초대 링크
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePass({ ...pass, active: !pass.active })
                        }
                        className="px-3 py-1.5 text-xs font-medium border border-zinc-200 hover:bg-zinc-100 text-zinc-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {pass.active ? '철회' : '다시 허용'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeletePass(pass.id)}
                        aria-label={`${pass.name} 패스 삭제`}
                        className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
};
