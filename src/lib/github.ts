import type { GitHubRepoSource, MediaItemView } from '../types/vault';
import { uint8ToBase64 } from './crypto';

export interface GitHubPushParams {
  owner: string;
  repo: string;
  branch: string;
  token: string;
  filePath: string;
  jsonContent: string;
  commitMessage: string;
}

export interface GitHubPushResult {
  commitUrl: string;
  pagesUrl: string;
}

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif']);
const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov', 'm4v', 'ogv']);

function getExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function getMimeFromExt(ext: string, kind: 'image' | 'video'): string {
  if (kind === 'image') {
    if (ext === 'png') return 'image/png';
    if (ext === 'webp') return 'image/webp';
    if (ext === 'gif') return 'image/gif';
    if (ext === 'avif') return 'image/avif';
    return 'image/jpeg';
  }
  if (ext === 'webm') return 'video/webm';
  if (ext === 'mov') return 'video/quicktime';
  if (ext === 'ogv') return 'video/ogg';
  return 'video/mp4';
}

interface GitHubContentItem {
  name: string;
  path: string;
  size: number;
  type: 'file' | 'dir';
  download_url: string | null;
}

export async function fetchGitHubRepoMedia(
  source: GitHubRepoSource,
  token?: string
): Promise<MediaItemView[]> {
  const cleanOwner = source.owner.trim();
  const cleanRepo = source.repo.trim();
  const cleanBranch = source.branch.trim() || 'main';
  const cleanPath = source.path.trim().replace(/^\/+|\/+$/g, '');

  if (!cleanOwner || !cleanRepo) {
    throw new Error('GitHub 사용자명과 저장소 이름을 입력해 주세요.');
  }

  const endpoint = `https://api.github.com/repos/${encodeURIComponent(cleanOwner)}/${encodeURIComponent(cleanRepo)}/contents/${cleanPath}?ref=${encodeURIComponent(cleanBranch)}`;

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };
  if (token && token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }

  const resp = await fetch(endpoint, { headers });
  if (!resp.ok) {
    if (resp.status === 404) {
      throw new Error('저장소 또는 지정한 폴더 경로를 찾을 수 없습니다.');
    }
    throw new Error(`GitHub API 요청 실패 (${resp.status})`);
  }

  const data = (await resp.json()) as GitHubContentItem[] | GitHubContentItem;
  const entries = Array.isArray(data) ? data : [data];

  const items: MediaItemView[] = [];
  for (const entry of entries) {
    if (entry.type !== 'file' || !entry.download_url) continue;
    const ext = getExtension(entry.name);
    const isImage = IMAGE_EXTENSIONS.has(ext);
    const isVideo = VIDEO_EXTENSIONS.has(ext);
    if (!isImage && !isVideo) continue;

    const kind: 'image' | 'video' = isVideo ? 'video' : 'image';
    const title = entry.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');

    items.push({
      id: `gh-${entry.path}`,
      kind,
      title,
      caption: `${cleanOwner}/${cleanRepo} · ${entry.path}`,
      capturedAt: cleanBranch,
      fileName: entry.name,
      mimeType: getMimeFromExt(ext, kind),
      fileSize: entry.size || 0,
      width: 1280,
      height: 960,
      allowedViewerIds: [],
      mediaUrl: entry.download_url,
      thumbnailUrl: entry.download_url,
      createdAt: Date.now(),
    });
  }

  return items;
}

export async function fetchPublicMediaManifest(): Promise<MediaItemView[]> {
  try {
    const resp = await fetch('./media-manifest.json', { cache: 'no-store' });
    if (!resp.ok) return [];
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return [];
    const list = (await resp.json()) as Array<{
      fileName: string;
      url: string;
      kind: 'image' | 'video';
      size: number;
      mimeType: string;
    }>;
    if (!Array.isArray(list)) return [];
    return list.map((entry, idx) => ({
      id: `public-media-${idx}-${entry.fileName}`,
      kind: entry.kind,
      title: entry.fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '),
      caption: `저장소 미디어 · ${entry.fileName}`,
      capturedAt: 'GitHub Pages',
      fileName: entry.fileName,
      mimeType: entry.mimeType,
      fileSize: entry.size,
      width: 1280,
      height: 960,
      allowedViewerIds: [],
      mediaUrl: entry.url,
      thumbnailUrl: entry.url,
      createdAt: Date.now() - idx,
    }));
  } catch {
    return [];
  }
}

export async function pushVaultToGitHub(params: GitHubPushParams): Promise<GitHubPushResult> {
  const { owner, repo, branch, token, filePath, jsonContent, commitMessage } = params;
  const cleanOwner = owner.trim();
  const cleanRepo = repo.trim();
  const cleanBranch = branch.trim() || 'main';
  const cleanPath = filePath.replace(/^\/+/, '');

  if (!cleanOwner || !cleanRepo || !token.trim()) {
    throw new Error('GitHub 사용자명, 저장소 이름, 액세스 토큰을 모두 입력해 주세요.');
  }

  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(cleanOwner)}/${encodeURIComponent(cleanRepo)}/contents/${cleanPath}`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };

  let existingSha: string | undefined;
  const getResp = await fetch(`${apiUrl}?ref=${encodeURIComponent(cleanBranch)}`, {
    method: 'GET',
    headers,
  });

  if (getResp.ok) {
    const existing = (await getResp.json()) as { sha?: string };
    existingSha = existing.sha;
  } else if (getResp.status !== 404) {
    const errText = await getResp.text();
    throw new Error(`GitHub 저장소 조회 실패 (${getResp.status}): ${errText}`);
  }

  const utf8Bytes = new TextEncoder().encode(jsonContent);
  const contentBase64 = uint8ToBase64(utf8Bytes);

  const putResp = await fetch(apiUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      message: commitMessage,
      content: contentBase64,
      branch: cleanBranch,
      ...(existingSha ? { sha: existingSha } : {}),
    }),
  });

  if (!putResp.ok) {
    const errBody = await putResp.json().catch(() => ({ message: putResp.statusText }));
    throw new Error(
      `GitHub 업로드 실패 (${putResp.status}): ${errBody.message || '권한을 확인해 주세요.'}`
    );
  }

  const result = (await putResp.json()) as {
    commit?: { html_url?: string };
  };

  return {
    commitUrl:
      result.commit?.html_url ||
      `https://github.com/${cleanOwner}/${cleanRepo}/commits/${cleanBranch}`,
    pagesUrl: `https://${cleanOwner}.github.io/${cleanRepo}/`,
  };
}
