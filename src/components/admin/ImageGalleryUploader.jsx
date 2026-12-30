import React, { useState, useRef } from 'react';
import {
  Upload,
  X,
  Star,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  AlertCircle,
  Image as ImageIcon,
} from 'lucide-react';
import { uploadImageToCloudinary, isCloudinaryConfigured, validateImageFile } from '../../services/cloudinaryService';

/**
 * Multiple Product Photograph Uploader & Gallery Manager
 * 
 * Features:
 * - Multi-file selection / Drag & drop
 * - Uploads to Cloudinary (or local fallback) with progress feedback
 * - Drag/button reordering for gallery display order
 * - One-click Primary Image selection
 * - Image removal with confirmation
 */
export default function ImageGalleryUploader({
  images = [],
  onChange,
  primaryIndex = 0,
  onPrimaryChange,
  className = '',
}) {
  const fileInputRef = useRef(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const cloudinaryReady = isCloudinaryConfigured();

  const handleFiles = async (files) => {
    if (!files || files.length === 0) return;
    setIsUploading(true);
    setUploadProgress(0);
    setErrorMsg(null);

    const fileList = Array.from(files);
    for (const f of fileList) {
      const err = validateImageFile(f);
      if (err) {
        setErrorMsg(err);
        setIsUploading(false);
        return;
      }
    }

    try {
      const uploadedList = [];
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        const res = await uploadImageToCloudinary(file, {
          folder: 'nail-art-products',
          onProgress: (p) => {
            const overall = Math.round(((i + p / 100) / fileList.length) * 100);
            setUploadProgress(overall);
          },
        });
        uploadedList.push({
          url: res.url,
          publicId: res.publicId || null,
          altText: res.altText || '',
        });
      }

      const updated = [...images, ...uploadedList];
      onChange(updated);
      setIsUploading(false);
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      console.error('[Upload error]', err);
      setErrorMsg(err.message || 'Image upload failed. Please try again.');
      setIsUploading(false);
    }
  };

  const handleAddImageUrl = () => {
    setErrorMsg(null);
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') {
        setErrorMsg('Image URL must use HTTPS.');
        return;
      }
    } catch {
      setErrorMsg('Please enter a valid HTTPS image URL.');
      return;
    }
    onChange([...images, { url: trimmed, publicId: null, altText: '' }]);
    setImageUrlInput('');
  };

  const handleAltTextChange = (index, altText) => {
    const updated = images.map((img, idx) => {
      if (idx !== index) return img;
      return typeof img === 'string'
        ? { url: img, publicId: null, altText }
        : { ...img, altText };
    });
    onChange(updated);
  };

  const handleRemove = (index) => {
    const updated = images.filter((_, idx) => idx !== index);
    onChange(updated);
    if (primaryIndex === index) {
      onPrimaryChange(0);
    } else if (primaryIndex > index) {
      onPrimaryChange(primaryIndex - 1);
    }
  };

  const handleMove = (index, direction) => {
    const newIdx = direction === 'left' ? index - 1 : index + 1;
    if (newIdx < 0 || newIdx >= images.length) return;

    const updated = [...images];
    const temp = updated[index];
    updated[index] = updated[newIdx];
    updated[newIdx] = temp;

    // Track primary index movement
    if (primaryIndex === index) {
      onPrimaryChange(newIdx);
    } else if (primaryIndex === newIdx) {
      onPrimaryChange(index);
    }

    onChange(updated);
  };

  return (
    <div className={`space-y-4 ${className}`}>
      <div className="flex items-center justify-between">
        <div>
          <label className="block text-xs font-bold text-[#2C272E] uppercase tracking-wider">
            Product Photographs & Gallery
          </label>
          <p className="text-[11px] text-[#7A7279]">
            Add multiple images. Click the star to set the primary storefront image.
          </p>
        </div>
        <span className="text-xs font-semibold text-[#8E3A59] bg-[#8E3A59]/10 px-2.5 py-0.5 rounded-full">
          {images.length} {images.length === 1 ? 'Photo' : 'Photos'}
        </span>
      </div>

      {!cloudinaryReady && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
          <span>
            Cloudinary unsigned upload preset is not configured in <code className="font-mono">.env</code>{' '}
            (<code className="font-mono">VITE_CLOUDINARY_CLOUD_NAME</code> / <code className="font-mono">VITE_CLOUDINARY_UPLOAD_PRESET</code>).
            You can preview local files or paste hosted HTTPS image URLs below.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* DRAG & DROP ZONE */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`p-6 border-2 border-dashed rounded-2xl text-center cursor-pointer transition-all ${
          isDragOver
            ? 'border-[#8E3A59] bg-[#8E3A59]/5 scale-[0.99]'
            : 'border-[#F0E6E5] bg-[#FAF7F5] hover:border-[#8E3A59] hover:bg-[#F5ECE8]/50'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => handleFiles(e.target.files)}
          className="hidden"
        />

        <div className="flex flex-col items-center justify-center space-y-2">
          <div className="w-10 h-10 rounded-full bg-white border border-[#F0E6E5] shadow-2xs flex items-center justify-center text-[#8E3A59]">
            {isUploading ? (
              <div className="w-5 h-5 border-2 border-[#8E3A59] border-t-transparent rounded-full animate-spin" />
            ) : (
              <Upload className="w-5 h-5" />
            )}
          </div>
          <div>
            <p className="text-xs font-semibold text-[#2C272E]">
              {isUploading ? `Uploading... ${uploadProgress}%` : 'Click or drag photographs here'}
            </p>
            <p className="text-[10px] text-[#7A7279] mt-0.5">
              Supports JPG, PNG, WebP up to 10 MB each
            </p>
          </div>
        </div>

        {isUploading && (
          <div className="w-full bg-[#E2D5D3] h-1.5 rounded-full overflow-hidden mt-3 max-w-xs mx-auto">
            <div
              className="bg-[#8E3A59] h-full transition-all duration-200"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        )}
      </div>

      {/* Add Hosted HTTPS Image URL */}
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="url"
          value={imageUrlInput}
          onChange={(e) => setImageUrlInput(e.target.value)}
          placeholder="Or paste a hosted HTTPS image URL (e.g. https://res.cloudinary.com/...)"
          className="flex-1 px-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
        />
        <button
          type="button"
          onClick={handleAddImageUrl}
          className="px-4 py-2 rounded-xl bg-[#1E1A1D] hover:bg-[#8E3A59] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
        >
          Add Image URL
        </button>
      </div>

      {/* GALLERY GRID WITH PER-IMAGE ALT TEXT */}
      {images.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {images.map((img, idx) => {
            const url = typeof img === 'string' ? img : img.url;
            const altText = typeof img === 'object' ? (img.altText || img.alt_text || '') : '';
            const isPrimary = idx === primaryIndex;

            return (
              <div key={`${url.slice(0, 32)}-${idx}`} className="space-y-1.5">
                <div
                  className={`group relative aspect-square rounded-2xl overflow-hidden border transition-all ${
                    isPrimary
                      ? 'border-[#8E3A59] ring-2 ring-[#8E3A59]/30 shadow-md'
                      : 'border-[#F0E6E5] hover:border-[#8E3A59]'
                  }`}
                >
                  <img
                    src={url}
                    alt={altText || `Product view ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />

                  {/* Primary Badge */}
                  {isPrimary && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#8E3A59] text-white text-[9px] font-bold uppercase tracking-wider shadow-xs flex items-center gap-1 z-10">
                      <Star className="w-2.5 h-2.5 fill-white" />
                      <span>Primary</span>
                    </span>
                  )}

                  {/* Hover Action Overlay */}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-2 z-20">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPrimaryChange(idx);
                        }}
                        className={`p-1.5 rounded-full text-xs transition-colors cursor-pointer ${
                          isPrimary
                            ? 'bg-amber-400 text-black'
                            : 'bg-white/85 hover:bg-white text-gray-800'
                        }`}
                        title={isPrimary ? 'Current primary image' : 'Set as primary image'}
                      >
                        <Star className={`w-3.5 h-3.5 ${isPrimary ? 'fill-black' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemove(idx);
                        }}
                        className="p-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer"
                        title="Remove photograph"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Reorder Buttons */}
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMove(idx, 'left');
                        }}
                        className="p-1 rounded-full bg-white/85 hover:bg-white text-gray-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        title="Move left"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>

                      <span className="text-[10px] text-white font-bold px-1.5 py-0.5 rounded bg-black/40">
                        #{idx + 1}
                      </span>

                      <button
                        type="button"
                        disabled={idx === images.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMove(idx, 'right');
                        }}
                        className="p-1 rounded-full bg-white/85 hover:bg-white text-gray-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        title="Move right"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <input
                  type="text"
                  value={altText}
                  onChange={(e) => handleAltTextChange(idx, e.target.value)}
                  placeholder={`Alt text for photo #${idx + 1}`}
                  aria-label={`Alt text for photo ${idx + 1}`}
                  className="w-full px-2.5 py-1.5 text-[11px] bg-[#FAF7F5] border border-[#F0E6E5] rounded-lg focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
