import type {
  DecryptedMediaMeta,
  DecryptedViewerManifest,
  EncryptedMediaEntry,
  EncryptedPayload,
  EncryptedVaultBundle,
  MediaItemRecord,
  MediaItemView,
  VaultSettings,
  ViewerKeySlot,
  ViewerPass,
} from '../types/vault';

const PBKDF2_ITERATIONS = 150_000;

export function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

export function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function generateAesKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

async function exportKeyBase64(key: CryptoKey): Promise<string> {
  const raw = await crypto.subtle.exportKey('raw', key);
  return uint8ToBase64(new Uint8Array(raw));
}

async function importAesKeyBase64(keyBase64: string): Promise<CryptoKey> {
  const raw = base64ToUint8(keyBase64);
  return crypto.subtle.importKey(
    'raw',
    toArrayBuffer(raw),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function derivePassKey(passcode: string, salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passcode.trim()),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptBytes(key: CryptoKey, data: Uint8Array): Promise<EncryptedPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(data)
  );
  return {
    iv: uint8ToBase64(iv),
    cipher: uint8ToBase64(new Uint8Array(cipherBuffer)),
  };
}

async function decryptBytes(key: CryptoKey, payload: EncryptedPayload): Promise<Uint8Array> {
  const iv = base64ToUint8(payload.iv);
  const cipher = base64ToUint8(payload.cipher);
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(cipher)
  );
  return new Uint8Array(plainBuffer);
}

async function encryptJson(key: CryptoKey, value: unknown): Promise<EncryptedPayload> {
  const encoder = new TextEncoder();
  return encryptBytes(key, encoder.encode(JSON.stringify(value)));
}

async function decryptJson<T>(key: CryptoKey, payload: EncryptedPayload): Promise<T> {
  const bytes = await decryptBytes(key, payload);
  const decoder = new TextDecoder();
  return JSON.parse(decoder.decode(bytes)) as T;
}

export function generateSecretPasscode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const random = crypto.getRandomValues(new Uint8Array(12));
  const chars = Array.from(random, (n) => alphabet[n % alphabet.length]);
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

export function buildInviteUrl(secretCode: string): string {
  const baseUrl = window.location.href.split('#')[0];
  const encoded = encodeURIComponent(secretCode.trim());
  return `${baseUrl}#invite=${encoded}`;
}

export function readInviteCodeFromHash(): string | null {
  const hash = window.location.hash;
  if (!hash || !hash.includes('invite=')) return null;
  const match = hash.match(/invite=([^&]+)/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function generateSaltBase64(): string {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return uint8ToBase64(salt);
}

export async function hashPasswordWithSalt(password: string, saltBase64: string): Promise<string> {
  const encoder = new TextEncoder();
  const saltBytes = base64ToUint8(saltBase64);
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password.trim()),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(saltBytes),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return uint8ToBase64(new Uint8Array(bits));
}

export async function verifyPasswordHash(
  password: string,
  saltBase64: string,
  expectedHash: string
): Promise<boolean> {
  const computed = await hashPasswordWithSalt(password, saltBase64);
  if (computed.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) {
    diff |= computed.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

async function readRecordBytes(record: MediaItemRecord): Promise<Uint8Array> {
  if (record.blob) {
    return new Uint8Array(await record.blob.arrayBuffer());
  }
  if (record.sampleAssetPath) {
    const response = await fetch(record.sampleAssetPath);
    if (!response.ok) {
      throw new Error(`샘플 미디어(${record.title})를 불러오지 못했습니다.`);
    }
    return new Uint8Array(await response.arrayBuffer());
  }
  throw new Error(`미디어 파일(${record.title}) 데이터가 비어 있습니다.`);
}

export async function buildEncryptedVaultBundle(
  records: MediaItemRecord[],
  passes: ViewerPass[],
  settings: VaultSettings,
  onProgress?: (percent: number, label: string) => void
): Promise<EncryptedVaultBundle> {
  const activePasses = passes.filter((p) => p.active && p.secretCode.trim().length > 0);
  if (activePasses.length === 0) {
    throw new Error('활성화된 초대 패스가 최소 1개 이상 필요합니다.');
  }
  if (records.length === 0) {
    throw new Error('내보낼 사진이나 동영상이 없습니다.');
  }

  const itemKeysById = new Map<string, CryptoKey>();
  const itemKeyStringsById = new Map<string, string>();
  const encryptedItems: EncryptedMediaEntry[] = [];

  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    const progressPct = Math.round(((i + 0.5) / (records.length + activePasses.length)) * 90);
    onProgress?.(progressPct, `암호화 중: ${record.title}`);

    const itemKey = await generateAesKey();
    const itemKeyStr = await exportKeyBase64(itemKey);
    itemKeysById.set(record.id, itemKey);
    itemKeyStringsById.set(record.id, itemKeyStr);

    const mediaBytes = await readRecordBytes(record);
    const metaPayload: DecryptedMediaMeta = {
      title: record.title,
      caption: record.caption,
      capturedAt: record.capturedAt,
      fileName: record.fileName,
      fileSize: record.fileSize,
      width: record.width,
      height: record.height,
      durationSeconds: record.durationSeconds,
    };

    const encryptedMeta = await encryptJson(itemKey, metaPayload);
    const encryptedMedia = await encryptBytes(itemKey, mediaBytes);

    let encryptedThumbnail: EncryptedPayload | undefined;
    let thumbnailMimeType: string | undefined;
    if (record.thumbnailBlob) {
      const thumbBytes = new Uint8Array(await record.thumbnailBlob.arrayBuffer());
      encryptedThumbnail = await encryptBytes(itemKey, thumbBytes);
      thumbnailMimeType = record.thumbnailBlob.type || 'image/jpeg';
    }

    encryptedItems.push({
      id: record.id,
      kind: record.kind,
      mimeType: record.mimeType,
      thumbnailMimeType,
      encryptedMeta,
      encryptedMedia,
      encryptedThumbnail,
    });
  }

  const viewerSlots: ViewerKeySlot[] = [];

  for (let i = 0; i < activePasses.length; i++) {
    const pass = activePasses[i];
    const progressPct = Math.round(
      ((records.length + i + 1) / (records.length + activePasses.length)) * 95
    );
    onProgress?.(progressPct, `접근 키 생성 중: ${pass.name}`);

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const wrappingKey = await derivePassKey(pass.secretCode, salt);

    // Only include keys for items this specific viewer is authorized to see
    const allowedItemKeys: Record<string, string> = {};
    for (const record of records) {
      const isAllowedAll = record.allowedViewerIds.length === 0;
      const isAllowedViewer = record.allowedViewerIds.includes(pass.id);
      if (isAllowedAll || isAllowedViewer) {
        const keyStr = itemKeyStringsById.get(record.id);
        if (keyStr) {
          allowedItemKeys[record.id] = keyStr;
        }
      }
    }

    const manifest: DecryptedViewerManifest = {
      viewerId: pass.id,
      viewerName: pass.name,
      galleryTitle: settings.galleryTitle,
      gallerySubtitle: settings.gallerySubtitle,
      ownerName: settings.ownerName,
      allowDownload: settings.allowDownload,
      itemKeys: allowedItemKeys,
    };

    const encryptedManifest = await encryptJson(wrappingKey, manifest);
    viewerSlots.push({
      viewerId: pass.id,
      viewerName: pass.name,
      salt: uint8ToBase64(salt),
      encryptedManifest,
    });
  }

  onProgress?.(100, '암호화 번들 생성 완료');

  return {
    version: 1,
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    exportedAt: new Date().toISOString(),
    viewerCount: viewerSlots.length,
    itemCount: encryptedItems.length,
    viewerSlots,
    items: encryptedItems,
  };
}

export interface UnlockedVaultResult {
  manifest: DecryptedViewerManifest;
  items: MediaItemView[];
}

export async function unlockEncryptedVaultBundle(
  bundle: EncryptedVaultBundle,
  passcode: string
): Promise<UnlockedVaultResult> {
  const normalizedCode = passcode.trim();
  if (!normalizedCode) {
    throw new Error('초대 코드 또는 암호를 입력해 주세요.');
  }

  let matchedManifest: DecryptedViewerManifest | null = null;

  for (const slot of bundle.viewerSlots) {
    try {
      const salt = base64ToUint8(slot.salt);
      const wrappingKey = await derivePassKey(normalizedCode, salt);
      const manifest = await decryptJson<DecryptedViewerManifest>(
        wrappingKey,
        slot.encryptedManifest
      );
      matchedManifest = manifest;
      break;
    } catch {
      // Try next recipient slot
    }
  }

  if (!matchedManifest) {
    throw new Error('유효하지 않거나 철회된 접근 코드입니다.');
  }

  const decryptedItems: MediaItemView[] = [];

  for (const entry of bundle.items) {
    const itemKeyBase64 = matchedManifest.itemKeys[entry.id];
    if (!itemKeyBase64) {
      // This viewer is not permitted to see this specific media item
      continue;
    }

    const itemKey = await importAesKeyBase64(itemKeyBase64);
    const meta = await decryptJson<DecryptedMediaMeta>(itemKey, entry.encryptedMeta);
    const mediaBytes = await decryptBytes(itemKey, entry.encryptedMedia);
    const mediaBlob = new Blob([toArrayBuffer(mediaBytes)], { type: entry.mimeType });
    const mediaUrl = URL.createObjectURL(mediaBlob);

    let thumbnailUrl = mediaUrl;
    if (entry.encryptedThumbnail) {
      const thumbBytes = await decryptBytes(itemKey, entry.encryptedThumbnail);
      const thumbBlob = new Blob([toArrayBuffer(thumbBytes)], {
        type: entry.thumbnailMimeType || 'image/jpeg',
      });
      thumbnailUrl = URL.createObjectURL(thumbBlob);
    }

    decryptedItems.push({
      id: entry.id,
      kind: entry.kind,
      title: meta.title,
      caption: meta.caption,
      capturedAt: meta.capturedAt,
      fileName: meta.fileName,
      mimeType: entry.mimeType,
      fileSize: meta.fileSize,
      width: meta.width,
      height: meta.height,
      durationSeconds: meta.durationSeconds,
      allowedViewerIds: [matchedManifest.viewerId],
      mediaUrl,
      thumbnailUrl,
      createdAt: Date.now(),
    });
  }

  return {
    manifest: matchedManifest,
    items: decryptedItems,
  };
}
