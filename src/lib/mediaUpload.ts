import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from './firebase';

export const MAX_CHAT_ATTACHMENT_BYTES = 25 * 1024 * 1024;

const BLOCKED_ATTACHMENT_EXTS = new Set([
  '.html',
  '.htm',
  '.svg',
  '.js',
  '.mjs',
  '.cjs',
  '.php',
  '.exe',
  '.bat',
  '.cmd',
  '.sh',
  '.apk',
  '.dmg',
  '.dll',
]);

const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.heic', '.heif']);
const ALLOWED_VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v', '.3gp']);
const ALLOWED_AUDIO_EXTS = new Set([
  '.webm',
  '.weba',
  '.m4a',
  '.mp4',
  '.ogg',
  '.oga',
  '.mp3',
  '.wav',
  '.aac',
  '.opus',
]);
const ALLOWED_DOC_EXTS = new Set([
  '.pdf',
  '.txt',
  '.csv',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.zip',
]);

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip',
  'application/x-zip-compressed',
]);

export function getFileExtension(fileName?: string): string {
  if (!fileName) return '';
  const clean = fileName.trim().toLowerCase();
  const idx = clean.lastIndexOf('.');
  return idx >= 0 ? clean.slice(idx) : '';
}

export function classifyChatAttachment(
  file: File | Blob,
  fileName?: string
): {
  valid: boolean;
  kind: 'image' | 'video' | 'voice' | 'file';
  error?: string;
} {
  const mime = (file.type || '').split(';')[0].trim().toLowerCase();
  const ext = getFileExtension(fileName || (file instanceof File ? file.name : ''));

  if (file.size <= 0) {
    return { valid: false, kind: 'file', error: 'Selected file is empty.' };
  }
  if (file.size > MAX_CHAT_ATTACHMENT_BYTES) {
    return {
      valid: false,
      kind: 'file',
      error: 'File exceeds the 25 MB maximum upload limit.',
    };
  }
  if (ext && BLOCKED_ATTACHMENT_EXTS.has(ext)) {
    return {
      valid: false,
      kind: 'file',
      error: `File type ${ext} is blocked for security reasons.`,
    };
  }
  if (mime === 'image/svg+xml' || mime === 'text/html' || mime === 'application/javascript') {
    return {
      valid: false,
      kind: 'file',
      error: `MIME type ${mime} is blocked for security reasons.`,
    };
  }

  if (mime.startsWith('image/') && mime !== 'image/svg+xml') {
    return { valid: true, kind: 'image' };
  }
  if (mime.startsWith('audio/')) {
    return { valid: true, kind: 'voice' };
  }
  if (mime.startsWith('video/')) {
    return { valid: true, kind: 'video' };
  }
  if (ALLOWED_DOC_MIMES.has(mime)) {
    return { valid: true, kind: 'file' };
  }

  if (ALLOWED_IMAGE_EXTS.has(ext)) {
    return { valid: true, kind: 'image' };
  }
  if (ALLOWED_VIDEO_EXTS.has(ext)) {
    return { valid: true, kind: 'video' };
  }
  if (ALLOWED_AUDIO_EXTS.has(ext)) {
    return { valid: true, kind: 'voice' };
  }
  if (ALLOWED_DOC_EXTS.has(ext)) {
    return { valid: true, kind: 'file' };
  }

  return {
    valid: false,
    kind: 'file',
    error: 'Unsupported file format. Supported: JPG, PNG, WebP, MP4, WebM, MOV, MP3/M4A/OGG, PDF, Office docs, TXT, CSV, ZIP.',
  };
}

export function formatFileSize(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface MediaUploadResult {
  url: string;
  posterUrl?: string;
  durationSec?: number;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  storageBacked: boolean;
}

export async function extractVideoPoster(fileOrUrl: File | Blob): Promise<{
  posterUrl?: string;
  durationSec?: number;
}> {
  if (typeof document === 'undefined') return {};
  const objectUrl = URL.createObjectURL(fileOrUrl);
  try {
    const result = await new Promise<{ posterUrl?: string; durationSec?: number }>(
      (resolve) => {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.muted = true;
        video.playsInline = true;
        video.src = objectUrl;

        const timeout = window.setTimeout(() => {
          resolve({});
        }, 4000);

        const cleanup = () => window.clearTimeout(timeout);

        video.onloadeddata = () => {
          const seekTarget =
            video.duration && Number.isFinite(video.duration)
              ? Math.min(0.4, video.duration * 0.25)
              : 0.2;
          try {
            video.currentTime = seekTarget;
          } catch {
            cleanup();
            resolve({ durationSec: Math.round(video.duration || 0) });
          }
        };

        video.onseeked = () => {
          try {
            const w = Math.min(540, video.videoWidth || 360);
            const h = Math.round((w * (video.videoHeight || 640)) / (video.videoWidth || 360));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, w, h);
              const posterUrl = canvas.toDataURL('image/jpeg', 0.78);
              cleanup();
              resolve({
                posterUrl,
                durationSec: Number.isFinite(video.duration)
                  ? Math.round(video.duration)
                  : undefined,
              });
              return;
            }
          } catch {
            // Canvas tainted or unavailable
          }
          cleanup();
          resolve({});
        };

        video.onerror = () => {
          cleanup();
          resolve({});
        };
      }
    );
    return result;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressImageToDataUrl(
  file: File,
  maxWidth = 960,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof reader.result === 'string' ? reader.result : '');
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Image load error'));
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.onerror = () => reject(new Error('File read error'));
    reader.readAsDataURL(file);
  });
}

async function uploadToServerMediaEndpoint(params: {
  file: File | Blob;
  fileName?: string;
  token: string;
  onProgress?: (pct: number) => void;
}): Promise<{
  ok: boolean;
  url?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  error?: string;
  status?: number;
}> {
  const { file, fileName, token, onProgress } = params;
  if (typeof XMLHttpRequest === 'undefined') {
    return { ok: false, error: 'Upload transport unavailable in this environment.' };
  }

  return new Promise((resolve) => {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/media/upload', true);
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      if (fileName) {
        xhr.setRequestHeader(
          'X-File-Name',
          fileName.replace(/[^a-zA-Z0-9._\-() ]/g, '_').slice(0, 120)
        );
      }

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          const pct = Math.round(15 + (ev.loaded / ev.total) * 80);
          onProgress?.(Math.min(96, pct));
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const parsed = JSON.parse(xhr.responseText) as {
              url?: string;
              fileName?: string;
              mimeType?: string;
              sizeBytes?: number;
            };
            if (parsed.url) {
              onProgress?.(100);
              resolve({
                ok: true,
                url: parsed.url,
                fileName: parsed.fileName || fileName,
                mimeType: parsed.mimeType || file.type || 'application/octet-stream',
                sizeBytes: parsed.sizeBytes ?? file.size,
              });
              return;
            }
          } catch {
            // invalid JSON
          }
        }
        let serverError = `Upload failed (${xhr.status})`;
        try {
          const errJson = JSON.parse(xhr.responseText) as { error?: string };
          if (errJson?.error) serverError = errJson.error;
        } catch {
          // ignore
        }
        resolve({ ok: false, error: serverError, status: xhr.status });
      };

      xhr.onerror = () => resolve({ ok: false, error: 'Network error while uploading file.' });
      xhr.ontimeout = () => resolve({ ok: false, error: 'Upload timed out. Please retry.' });
      xhr.timeout = 45000;
      xhr.send(file);
    } catch {
      resolve({ ok: false, error: 'Could not initialize file upload.' });
    }
  });
}

export async function uploadMediaWithFallback(params: {
  file: File | Blob;
  folder: 'videos' | 'images' | 'audio' | 'artwork' | 'models3d' | 'documents';
  uid: string | null;
  fileName?: string;
  authToken?: string | null;
  getAuthToken?: () => Promise<string | null>;
  preferServerUpload?: boolean;
  throwOnServerError?: boolean;
  onProgress?: (pct: number) => void;
}): Promise<MediaUploadResult> {
  const {
    file,
    folder,
    uid,
    fileName,
    authToken,
    getAuthToken,
    preferServerUpload = false,
    throwOnServerError = false,
    onProgress,
  } = params;

  const isDocument = folder === 'documents';
  const isModel3d =
    folder === 'models3d' ||
    Boolean(fileName && /\.(glb|gltf)$/i.test(fileName));
  const isVideo =
    !isModel3d && !isDocument && (file.type.startsWith('video/') || folder === 'videos');
  const isImage =
    !isModel3d &&
    !isDocument &&
    (file.type.startsWith('image/') || folder === 'images' || folder === 'artwork');

  onProgress?.(10);

  let posterUrl: string | undefined;
  let durationSec: number | undefined;

  if (isVideo) {
    const meta = await extractVideoPoster(file);
    posterUrl = meta.posterUrl;
    durationSec = meta.durationSec;
    onProgress?.(25);
  }

  const resolvedToken =
    authToken || (getAuthToken ? await getAuthToken().catch(() => null) : null);

  // Fast server persistent upload path (preferred for chat media, voice notes, and documents)
  if (preferServerUpload && resolvedToken) {
    if (file.size > MAX_CHAT_ATTACHMENT_BYTES) {
      throw new Error('File exceeds the 25 MB maximum upload limit.');
    }
    const serverResult = await uploadToServerMediaEndpoint({
      file,
      fileName,
      token: resolvedToken,
      onProgress,
    });
    if (serverResult.ok && serverResult.url) {
      return {
        url: serverResult.url,
        posterUrl,
        durationSec,
        fileName: serverResult.fileName || fileName,
        mimeType: serverResult.mimeType || file.type || 'application/octet-stream',
        fileSize: serverResult.sizeBytes ?? file.size,
        storageBacked: true,
      };
    }
    if (throwOnServerError && serverResult.status && serverResult.status >= 400 && serverResult.status < 500) {
      throw new Error(serverResult.error || 'Upload rejected by server.');
    }
  }

  // Attempt Firebase Storage upload when signed in
  if (uid) {
    try {
      const cleanName = (fileName || `vybe_${Date.now()}`)
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 64);
      const storageRef = ref(
        storage,
        `vybe-uploads/${folder}/${uid}/${Date.now()}_${cleanName}`
      );

      const url = await new Promise<string>((resolve, reject) => {
        const task = uploadBytesResumable(storageRef, file, {
          contentType: file.type || undefined,
        });
        const abortTimer = window.setTimeout(() => {
          try {
            task.cancel();
          } catch {
            // ignore
          }
          reject(new Error('Storage upload timed out'));
        }, 8000);

        task.on(
          'state_changed',
          (snap) => {
            const pct =
              snap.totalBytes > 0
                ? Math.round(35 + (snap.bytesTransferred / snap.totalBytes) * 60)
                : 70;
            onProgress?.(pct);
          },
          (err) => {
            window.clearTimeout(abortTimer);
            reject(err);
          },
          async () => {
            window.clearTimeout(abortTimer);
            try {
              const dl = await getDownloadURL(task.snapshot.ref);
              resolve(dl);
            } catch (e) {
              reject(e);
            }
          }
        );
      });

      onProgress?.(100);
      return {
        url,
        posterUrl,
        durationSec,
        fileName,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        storageBacked: true,
      };
    } catch {
      // Fallback seamlessly to Express /api/media/upload persistent disk storage
    }
  }

  if (!preferServerUpload && resolvedToken && file.size <= MAX_CHAT_ATTACHMENT_BYTES) {
    const serverResult = await uploadToServerMediaEndpoint({
      file,
      fileName,
      token: resolvedToken,
      onProgress,
    });
    if (serverResult.ok && serverResult.url) {
      return {
        url: serverResult.url,
        posterUrl,
        durationSec,
        fileName: serverResult.fileName || fileName,
        mimeType: serverResult.mimeType || file.type || 'application/octet-stream',
        fileSize: serverResult.sizeBytes ?? file.size,
        storageBacked: true,
      };
    }
    if (throwOnServerError && serverResult.error) {
      throw new Error(serverResult.error);
    }
  }

  onProgress?.(85);
  let fallbackUrl: string;
  if (isImage && file instanceof File) {
    try {
      fallbackUrl = await compressImageToDataUrl(file);
    } catch {
      fallbackUrl = URL.createObjectURL(file);
    }
  } else {
    fallbackUrl = URL.createObjectURL(file);
  }

  onProgress?.(100);
  return {
    url: fallbackUrl,
    posterUrl,
    durationSec,
    fileName,
    mimeType: file.type || 'application/octet-stream',
    fileSize: file.size,
    storageBacked: false,
  };
}
