import type {
  MediaItemRecord,
  MediaItemView,
  VaultSettings,
  ViewerPass,
} from '../types/vault';
import { generateSecretPasscode } from './crypto';

const DB_NAME = 'vellum-archive-db';
const DB_VERSION = 1;
const STORE_MEDIA = 'media';
const STORE_PASSES = 'passes';
const STORE_SETTINGS = 'settings';
const SETTINGS_KEY = 'vault_settings';
const SEEDED_FLAG_KEY = 'vellum_archive_seeded_v1';

export const HERO_IMAGE_PATH = './src/assets/images/hero_private_gallery_1797690358808.jpg';

const SAMPLE_ITEMS: MediaItemRecord[] = [
  {
    id: 'sample-coastal-dawn',
    kind: 'image',
    title: '새벽의 현무암 해안',
    caption: '안개가 걷히기 직전, 35mm 필름으로 담은 고요한 북쪽 해안선.',
    capturedAt: '2026.11.08',
    fileName: 'coastal_dawn_35mm.jpg',
    mimeType: 'image/jpeg',
    fileSize: 1_840_000,
    width: 1200,
    height: 900,
    allowedViewerIds: [],
    sampleAssetPath: './src/assets/images/sample_coastal_film_1797690358333.jpg',
    createdAt: 1794000001000,
  },
  {
    id: 'sample-lantern-alley',
    kind: 'image',
    title: '비 갠 뒤 목조 골목의 등불',
    caption: '비가 멈춘 직후 젖은 돌바닥에 번진 따뜻한 종이 등불의 잔상.',
    capturedAt: '2026.11.21',
    fileName: 'lantern_alley_rain.jpg',
    mimeType: 'image/jpeg',
    fileSize: 2_120_000,
    width: 900,
    height: 1200,
    allowedViewerIds: [],
    sampleAssetPath: './src/assets/images/sample_lantern_alley_1797690358023.jpg',
    createdAt: 1794000002000,
  },
  {
    id: 'sample-courtyard-shadow',
    kind: 'image',
    title: '오후 네 시의 콘크리트 중정',
    caption: '올리브 가지와 날카로운 오후 빛이 만든 미니멀한 그림자 기록.',
    capturedAt: '2026.12.04',
    fileName: 'courtyard_afternoon_light.jpg',
    mimeType: 'image/jpeg',
    fileSize: 1_690_000,
    width: 1200,
    height: 900,
    allowedViewerIds: [],
    sampleAssetPath: './src/assets/images/sample_courtyard_shadow_1797690359599.jpg',
    createdAt: 1794000003000,
  },
];

const DEFAULT_PASSES: ViewerPass[] = [
  {
    id: 'pass-family',
    name: '가족 아카이브',
    note: '모든 사진과 동영상 열람 가능',
    secretCode: generateSecretPasscode(),
    active: true,
    createdAt: Date.now() - 86_400_000,
  },
  {
    id: 'pass-close-friends',
    name: '민수 · 지영',
    note: '여행 사진 및 하이라이트 영상 공유',
    secretCode: generateSecretPasscode(),
    active: true,
    createdAt: Date.now() - 43_200_000,
  },
];

export const DEFAULT_SETTINGS: VaultSettings = {
  galleryTitle: '겨울 기록 아카이브',
  gallerySubtitle: '초대된 사람에게만 복호화 키로 열리는 프라이빗 사진 및 동영상 컬렉션입니다.',
  ownerName: 'Archive Owner',
  allowDownload: true,
  updatedAt: Date.now(),
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PASSES)) {
        db.createObjectStore(STORE_PASSES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function ensureInitialSeed(): Promise<void> {
  const alreadySeeded = localStorage.getItem(SEEDED_FLAG_KEY);
  const db = await openDatabase();

  if (!alreadySeeded) {
    const existingMedia = await requestToPromise(
      db.transaction(STORE_MEDIA, 'readonly').objectStore(STORE_MEDIA).getAll()
    );
    if (existingMedia.length === 0) {
      const tx = db.transaction([STORE_MEDIA, STORE_PASSES, STORE_SETTINGS], 'readwrite');
      for (const item of SAMPLE_ITEMS) {
        tx.objectStore(STORE_MEDIA).put(item);
      }
      for (const pass of DEFAULT_PASSES) {
        tx.objectStore(STORE_PASSES).put(pass);
      }
      tx.objectStore(STORE_SETTINGS).put(DEFAULT_SETTINGS, SETTINGS_KEY);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
    localStorage.setItem(SEEDED_FLAG_KEY, '1');
  }
}

export async function loadAllMediaRecords(): Promise<MediaItemRecord[]> {
  const db = await openDatabase();
  const items = await requestToPromise<MediaItemRecord[]>(
    db.transaction(STORE_MEDIA, 'readonly').objectStore(STORE_MEDIA).getAll()
  );
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveMediaRecord(record: MediaItemRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_MEDIA, 'readwrite');
  tx.objectStore(STORE_MEDIA).put(record);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteMediaRecord(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_MEDIA, 'readwrite');
  tx.objectStore(STORE_MEDIA).delete(id);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAllPasses(): Promise<ViewerPass[]> {
  const db = await openDatabase();
  const passes = await requestToPromise<ViewerPass[]>(
    db.transaction(STORE_PASSES, 'readonly').objectStore(STORE_PASSES).getAll()
  );
  return passes.sort((a, b) => b.createdAt - a.createdAt);
}

export async function savePass(pass: ViewerPass): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_PASSES, 'readwrite');
  tx.objectStore(STORE_PASSES).put(pass);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deletePass(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_PASSES, 'readwrite');
  tx.objectStore(STORE_PASSES).delete(id);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadVaultSettings(): Promise<VaultSettings> {
  const db = await openDatabase();
  const settings = await requestToPromise<VaultSettings | undefined>(
    db.transaction(STORE_SETTINGS, 'readonly').objectStore(STORE_SETTINGS).get(SETTINGS_KEY)
  );
  return settings ?? DEFAULT_SETTINGS;
}

export async function saveVaultSettings(settings: VaultSettings): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_SETTINGS, 'readwrite');
  tx.objectStore(STORE_SETTINGS).put(settings, SETTINGS_KEY);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function createViewFromRecord(record: MediaItemRecord): MediaItemView {
  const mediaUrl = record.blob
    ? URL.createObjectURL(record.blob)
    : record.sampleAssetPath || HERO_IMAGE_PATH;
  const thumbnailUrl = record.thumbnailBlob
    ? URL.createObjectURL(record.thumbnailBlob)
    : mediaUrl;

  return {
    id: record.id,
    kind: record.kind,
    title: record.title,
    caption: record.caption,
    capturedAt: record.capturedAt,
    fileName: record.fileName,
    mimeType: record.mimeType,
    fileSize: record.fileSize,
    width: record.width,
    height: record.height,
    durationSeconds: record.durationSeconds,
    allowedViewerIds: record.allowedViewerIds,
    mediaUrl,
    thumbnailUrl,
    createdAt: record.createdAt,
    isSample: Boolean(record.sampleAssetPath && !record.blob),
  };
}

export async function inspectMediaFile(file: File): Promise<{
  kind: 'image' | 'video';
  width: number;
  height: number;
  durationSeconds?: number;
  thumbnailBlob?: Blob;
}> {
  const isVideo = file.type.startsWith('video/');
  if (!isVideo) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve({
          kind: 'image',
          width: img.naturalWidth || 1200,
          height: img.naturalHeight || 900,
        });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve({ kind: 'image', width: 1200, height: 900 });
      };
      img.src = url;
    });
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const finish = (width: number, height: number, durationSeconds?: number, thumbnailBlob?: Blob) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve({ kind: 'video', width, height, durationSeconds, thumbnailBlob });
    };

    video.onloadedmetadata = () => {
      const targetTime = video.duration && video.duration > 0.6 ? 0.5 : 0;
      video.currentTime = targetTime;
    };

    video.onseeked = () => {
      try {
        const canvas = document.createElement('canvas');
        const w = video.videoWidth || 1280;
        const h = video.videoHeight || 720;
        const maxThumb = 960;
        const scale = Math.min(1, maxThumb / Math.max(w, h));
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(
            (blob) => {
              finish(w, h, Math.round(video.duration || 0), blob || undefined);
            },
            'image/jpeg',
            0.84
          );
          return;
        }
      } catch {
        // Ignore canvas errors and resolve metadata only
      }
      finish(video.videoWidth || 1280, video.videoHeight || 720, Math.round(video.duration || 0));
    };

    video.onerror = () => finish(1280, 720, undefined, undefined);
    setTimeout(() => {
      finish(video.videoWidth || 1280, video.videoHeight || 720, Math.round(video.duration || 0));
    }, 3500);

    video.src = url;
  });
}
