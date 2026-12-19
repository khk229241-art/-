export type MediaKind = 'image' | 'video';

export interface MediaItemRecord {
  id: string;
  kind: MediaKind;
  title: string;
  caption: string;
  capturedAt: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  width: number;
  height: number;
  durationSeconds?: number;
  /** Empty array means all active invited viewers can access; non-empty restricts to listed pass IDs */
  allowedViewerIds: string[];
  /** Present when stored as a local IndexedDB Blob or static sample path */
  blob?: Blob;
  thumbnailBlob?: Blob;
  sampleAssetPath?: string;
  createdAt: number;
}

export interface MediaItemView {
  id: string;
  kind: MediaKind;
  title: string;
  caption: string;
  capturedAt: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  width: number;
  height: number;
  durationSeconds?: number;
  allowedViewerIds: string[];
  mediaUrl: string;
  thumbnailUrl: string;
  createdAt: number;
  isSample?: boolean;
}

export interface ViewerPass {
  id: string;
  name: string;
  note: string;
  secretCode: string;
  active: boolean;
  createdAt: number;
}

export interface VaultSettings {
  galleryTitle: string;
  gallerySubtitle: string;
  ownerName: string;
  allowDownload: boolean;
  updatedAt: number;
}

export interface EncryptedPayload {
  iv: string;
  cipher: string;
}

export interface ViewerKeySlot {
  viewerId: string;
  viewerName: string;
  salt: string;
  /** AES-GCM encrypted JSON: { galleryTitle, gallerySubtitle, ownerName, allowDownload, itemKeys: Record<string, string> } */
  encryptedManifest: EncryptedPayload;
}

export interface EncryptedMediaEntry {
  id: string;
  kind: MediaKind;
  mimeType: string;
  thumbnailMimeType?: string;
  /** AES-GCM encrypted JSON metadata (title, caption, capturedAt, fileName, fileSize, width, height, durationSeconds) */
  encryptedMeta: EncryptedPayload;
  /** AES-GCM encrypted binary media file */
  encryptedMedia: EncryptedPayload;
  /** AES-GCM encrypted video poster frame (optional) */
  encryptedThumbnail?: EncryptedPayload;
}

export interface EncryptedVaultBundle {
  version: 1;
  algorithm: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  exportedAt: string;
  viewerCount: number;
  itemCount: number;
  viewerSlots: ViewerKeySlot[];
  items: EncryptedMediaEntry[];
}

export interface DecryptedMediaMeta {
  title: string;
  caption: string;
  capturedAt: string;
  fileName: string;
  fileSize: number;
  width: number;
  height: number;
  durationSeconds?: number;
}

export interface DecryptedViewerManifest {
  viewerId: string;
  viewerName: string;
  galleryTitle: string;
  gallerySubtitle: string;
  ownerName: string;
  allowDownload: boolean;
  itemKeys: Record<string, string>;
}

export interface GitHubRepoSource {
  owner: string;
  repo: string;
  branch: string;
  path: string;
}

export interface SimpleGalleryConfig {
  version: 1;
  mode: 'password-gate';
  galleryTitle: string;
  gallerySubtitle: string;
  allowDownload: boolean;
  salt: string;
  passwordHash: string;
  sourceType: 'public-media' | 'github-repo' | 'both';
  githubRepo?: GitHubRepoSource;
  updatedAt: string;
}

