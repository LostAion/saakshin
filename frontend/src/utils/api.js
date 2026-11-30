const USER_STORAGE_KEY = 'saakshin_auth_user_v1';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.token && parsed.role ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStoredUser(user) {
  try {
    if (user) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearStoredUser() {
  saveStoredUser(null);
}

export async function apiFetch(url, options = {}) {
  const user = getStoredUser();
  const headers = new Headers(options.headers || {});
  if (user?.token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${user.token}`);
  }
  const resp = await fetch(url, {
    cache: 'no-store',
    ...options,
    headers,
    credentials: 'same-origin',
  });
  if (resp.status === 401 && unauthorizedHandler && !url.includes('/api/auth/login')) {
    unauthorizedHandler();
  }
  return resp;
}

export async function compressImageFile(file, maxDimension = 1280, quality = 0.78) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image'));
      el.src = dataUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { blob: file, dataUrl };
    ctx.drawImage(img, 0, 0, width, height);

    const compressedBlob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
    );
    if (!compressedBlob) return { blob: file, dataUrl };

    const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
    return { blob: compressedBlob, dataUrl: compressedDataUrl };
  } catch {
    return { blob: file, dataUrl };
  }
}

export function dataUrlToBlob(dataUrl) {
  const [header, b64] = String(dataUrl).split(',');
  const mimeMatch = header?.match(/data:([^;]+);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(b64 || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function uploadPhotoAsset(blobOrFile, filename = 'crop.jpg') {
  const form = new FormData();
  form.append('file', blobOrFile, filename);
  const res = await apiFetch('/api/upload/photo', { method: 'POST', body: form });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || 'Photo upload failed');
  }
  return res.json();
}
