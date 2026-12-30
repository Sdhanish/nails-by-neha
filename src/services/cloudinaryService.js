/**
 * Cloudinary Secure Upload & Optimization Service
 * 
 * Supports:
 * - Unsigned uploads with folder and transformation tagging
 * - Progress tracking
 * - Delivery URL optimization (w_auto, q_auto, f_auto)
 * - Safe offline/demo fallback when credentials are not yet entered in .env
 */

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '';
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '';

// dhanish — 30-12-2026: Strict client-side MIME & size validation before unsigned Cloudinary upload
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const isCloudinaryConfigured = () => {
  return Boolean(CLOUD_NAME && UPLOAD_PRESET && !CLOUD_NAME.includes('your-cloud'));
};

export function validateImageFile(file) {
  if (!file) return 'No file selected.';
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return `"${file.name}" is not a supported image format. Use JPG, PNG, or WebP.`;
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `"${file.name}" exceeds the 10 MB upload limit.`;
  }
  return null;
}

/**
 * Upload single image file to Cloudinary using an unsigned, restricted upload preset.
 * Never embeds or transmits Cloudinary API secrets in frontend code.
 */
export async function uploadImageToCloudinary(file, { folder = 'nail-art-products', onProgress } = {}) {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  // If Cloudinary is not configured yet, return local preview data URL with clear warning
  if (!isCloudinaryConfigured()) {
    console.info('[Cloudinary] Unsigned preset not configured; using local preview data URL.');
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        resolve({
          url: reader.result,
          publicId: null,
          altText: '',
          width: 1000,
          height: 1000,
          format: file.type.split('/')[1] || 'jpg',
          isLocalPreview: true,
        });
      };
      reader.onerror = () => reject(new Error('Failed to read local image file.'));
      reader.readAsDataURL(file);
    });
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', UPLOAD_PRESET);
  if (folder) formData.append('folder', folder);

  const xhr = new XMLHttpRequest();

  return new Promise((resolve, reject) => {
    xhr.open('POST', endpoint, true);

    if (onProgress && xhr.upload) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          const percent = Math.round((e.loaded / e.total) * 100);
          onProgress(percent);
        }
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const res = JSON.parse(xhr.responseText);
          resolve({
            url: res.secure_url || res.url,
            publicId: res.public_id,
            width: res.width,
            height: res.height,
            format: res.format,
          });
        } catch (err) {
          reject(new Error('Invalid response from Cloudinary'));
        }
      } else {
        try {
          const errRes = JSON.parse(xhr.responseText);
          reject(new Error(errRes.error?.message || 'Cloudinary upload failed'));
        } catch {
          reject(new Error(`Upload failed with status ${xhr.status}`));
        }
      }
    };

    xhr.onerror = () => reject(new Error('Network error during Cloudinary upload'));
    xhr.send(formData);
  });
}

/**
 * Generate transformed & optimized Cloudinary delivery URL
 */
export function getOptimizedImageUrl(publicIdOrUrl, { width = 1000, quality = 'auto', format = 'auto' } = {}) {
  if (!publicIdOrUrl) return '';
  if (!publicIdOrUrl.includes('res.cloudinary.com')) return publicIdOrUrl;

  // Insert transformations into Cloudinary URL
  return publicIdOrUrl.replace(
    /\/upload\/(?:v\d+\/)?/,
    `/upload/w_${width},q_${quality},f_${format}/`
  );
}
