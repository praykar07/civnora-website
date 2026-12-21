import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_RAW_BYTES = 10 * 1024 * 1024;

export interface CompressedImage {
  blob: Blob;
  base64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  previewUrl: string;
  sizeKB: number;
}

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return 'Only JPEG, PNG, and WebP images are allowed.';
  }
  if (file.size > MAX_RAW_BYTES) {
    return 'Each image must be smaller than 10 MB before compression.';
  }
  return null;
}

export async function compressImageFile(
  file: File,
  maxDimension = 1280,
  quality = 0.78,
): Promise<CompressedImage> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unable to decode image file.'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable for compression.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  const outputType: 'image/jpeg' | 'image/webp' = file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
  const compressedDataUrl = canvas.toDataURL(outputType, quality);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image compression failed.'))),
      outputType,
      quality,
    );
  });

  return {
    blob,
    base64: compressedDataUrl,
    mimeType: outputType,
    previewUrl: compressedDataUrl,
    sizeKB: Math.round(blob.size / 1024),
  };
}

export async function uploadIssueImageToStorage(
  issueId: string,
  index: number,
  image: CompressedImage,
  folder: 'issues' | 'resolutions' = 'issues',
): Promise<string | null> {
  try {
    const ext = image.mimeType === 'image/webp' ? 'webp' : 'jpg';
    const path = `${folder}/${issueId}/${Date.now()}_${index}.${ext}`;
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, image.blob, { contentType: image.mimeType });
    return await getDownloadURL(storageRef);
  } catch (err) {
    console.warn('Firebase Storage upload skipped (ensure Storage rules are enabled):', err);
    return null;
  }
}

export function validateSafeUrl(url?: string): string | null {
  if (!url) return null;
  if (url.startsWith('/src/assets/')) return url;
  if (url.startsWith('data:image/jpeg;base64,') || url.startsWith('data:image/png;base64,') || url.startsWith('data:image/webp;base64,')) {
    return url;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}
