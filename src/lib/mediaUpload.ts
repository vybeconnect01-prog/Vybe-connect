import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from './firebase';

export interface MediaUploadResult {
  url: string;
  posterUrl?: string;
  durationSec?: number;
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
}): Promise<{ url: string; storageBacked: boolean } | null> {
  const { file, fileName, token, onProgress } = params;
  if (typeof XMLHttpRequest === 'undefined') return null;

  return new Promise((resolve) => {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/media/upload', true);
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      if (fileName) {
        xhr.setRequestHeader(
          'X-File-Name',
          fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64)
        );
      }

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          const pct = Math.round(40 + (ev.loaded / ev.total) * 56);
          onProgress?.(Math.min(96, pct));
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const parsed = JSON.parse(xhr.responseText) as { url?: string };
            if (parsed.url) {
              onProgress?.(100);
              resolve({ url: parsed.url, storageBacked: true });
              return;
            }
          } catch {
            // invalid JSON
          }
        }
        resolve(null);
      };

      xhr.onerror = () => resolve(null);
      xhr.ontimeout = () => resolve(null);
      xhr.timeout = 25000;
      xhr.send(file);
    } catch {
      resolve(null);
    }
  });
}

export async function uploadMediaWithFallback(params: {
  file: File | Blob;
  folder: 'videos' | 'images' | 'audio' | 'artwork' | 'models3d';
  uid: string | null;
  fileName?: string;
  authToken?: string | null;
  getAuthToken?: () => Promise<string | null>;
  onProgress?: (pct: number) => void;
}): Promise<MediaUploadResult> {
  const { file, folder, uid, fileName, authToken, getAuthToken, onProgress } = params;
  const isModel3d =
    folder === 'models3d' ||
    Boolean(fileName && /\.(glb|gltf)$/i.test(fileName));
  const isVideo =
    !isModel3d && (file.type.startsWith('video/') || folder === 'videos');
  const isImage =
    !isModel3d &&
    (file.type.startsWith('image/') || folder === 'images' || folder === 'artwork');

  onProgress?.(10);

  let posterUrl: string | undefined;
  let durationSec: number | undefined;

  if (isVideo) {
    const meta = await extractVideoPoster(file);
    posterUrl = meta.posterUrl;
    durationSec = meta.durationSec;
    onProgress?.(35);
  }

  // Attempt Firebase Storage upload first when signed in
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
      return { url, posterUrl, durationSec, storageBacked: true };
    } catch {
      // Fallback seamlessly to Express /api/media/upload persistent disk storage
    }
  }

  const resolvedToken = authToken || (getAuthToken ? await getAuthToken().catch(() => null) : null);
  if (resolvedToken && file.size <= 25 * 1024 * 1024) {
    const serverResult = await uploadToServerMediaEndpoint({
      file,
      fileName,
      token: resolvedToken,
      onProgress,
    });
    if (serverResult) {
      return {
        url: serverResult.url,
        posterUrl,
        durationSec,
        storageBacked: true,
      };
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
    storageBacked: false,
  };
}
