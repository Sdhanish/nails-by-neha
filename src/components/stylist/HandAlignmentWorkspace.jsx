import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Sparkles,
  Check,
  Undo2,
  Move,
  Camera,
  Maximize2,
  Sliders,
  Info,
  X,
  RefreshCw,
  ShieldCheck,
  Eye,
  SlidersHorizontal,
} from 'lucide-react';
import HandGuideOverlay from './HandGuideOverlay';
import { estimateHandAlignment } from '../../utils/handAlignmentEstimator';

/**
 * HandAlignmentWorkspace
 * 
 * Interactive Hand Positioning Guide & Photograph Alignment Experience
 * Built for both Desktop and Mobile with touch-first pinch-to-zoom,
 * 1-finger panning, rotation sliders, MediaPipe Auto-Align suggestion,
 * and live camera capture with real-time hand guide overlay.
 */
export default function HandAlignmentWorkspace({
  imageSrc,
  onConfirm,
  onCancel,
  className = '',
}) {
  const containerRef = useRef(null);
  const imgRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  // Transform states: Pan (pixels), Scale (multiplier), Rotation (degrees)
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [scale, setScale] = useState(1.0);
  const [rotation, setRotation] = useState(0);

  // Interaction tracking
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const pinchStartRef = useRef({ dist: 0, angle: 0, scale: 1.0, rot: 0 });

  // Guide visibility & contrast preferences
  const [showGuide, setShowGuide] = useState(true);
  const [guideOpacity, setGuideOpacity] = useState(0.85);
  const [backdropTheme, setBackdropTheme] = useState('light'); // 'light' | 'dark'

  // Auto-aligning AI state
  const [isAutoAligning, setIsAutoAligning] = useState(false);
  const [autoAlignMsg, setAutoAlignMsg] = useState(null);

  // Live Camera Capture state
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [facingMode, setFacingMode] = useState('environment'); // 'environment' | 'user'

  // Image meta (dimensions and natural aspect ratio)
  const [imageMeta, setImageMeta] = useState({
    loaded: false,
    width: 800,
    height: 800,
  });

  // Load Image Object
  useEffect(() => {
    if (!imageSrc) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      setImageMeta({
        loaded: true,
        width: img.naturalWidth || 800,
        height: img.naturalHeight || 800,
      });
    };
    img.src = imageSrc;
  }, [imageSrc]);

  // Clean up camera stream on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // Reset transform to centered default
  const handleReset = useCallback(() => {
    setPan({ x: 0, y: 0 });
    setScale(1.0);
    setRotation(0);
    setAutoAlignMsg(null);
  }, []);

  // Zoom helpers with smooth clamping [0.4, 3.5]
  const handleZoom = useCallback((direction, step = 0.15) => {
    setScale((prev) => {
      const next = direction === 'in' ? prev + step : prev - step;
      return Math.max(0.4, Math.min(3.5, Number(next.toFixed(2))));
    });
  }, []);

  // Rotation helpers [-180, +180]
  const handleRotateStep = useCallback((delta) => {
    setRotation((prev) => {
      let next = prev + delta;
      while (next > 180) next -= 360;
      while (next < -180) next += 360;
      return Math.round(next);
    });
  }, []);

  // ========================================================
  // AUTOMATIC HAND POSITION SUGGESTION (MEDIAPIPE REUSE)
  // ========================================================
  const handleAutoAlign = async () => {
    if (!imgRef.current) return;
    setIsAutoAligning(true);
    setAutoAlignMsg(null);

    const container = containerRef.current;
    const cw = container ? container.clientWidth : 400;
    const ch = container ? container.clientHeight : 500;

    try {
      const result = await estimateHandAlignment(imgRef.current, cw, ch);
      if (result.success) {
        setPan({ x: result.panX, y: result.panY });
        setScale(result.scale);
        setRotation(result.rotation);
        setAutoAlignMsg(`Aligned ${result.handedness === 'left' ? 'Left' : 'Right'} hand automatically!`);
      } else {
        setAutoAlignMsg(result.reason || 'Could not auto-detect hand. Please position manually.');
      }
    } catch (err) {
      console.warn('[AutoAlign]', err);
      setAutoAlignMsg('Automatic alignment unavailable. Please position manually.');
    } finally {
      setIsAutoAligning(false);
    }
  };

  // ========================================================
  // DESKTOP MOUSE INTERACTIONS (PAN & WHEEL ZOOM)
  // ========================================================
  const handleMouseDown = (e) => {
    if (e.button !== 0) return; // Left click only
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 0.08 : -0.08;
    handleZoom(zoomFactor > 0 ? 'in' : 'out', Math.abs(zoomFactor));
  };

  // ========================================================
  // MOBILE TOUCH INTERACTIONS (1-FINGER PAN, 2-FINGER PINCH & ROTATE)
  // ========================================================
  const handleTouchStart = (e) => {
    if (e.touches.length === 1) {
      // 1-finger pan
      setIsDragging(true);
      dragStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        panX: pan.x,
        panY: pan.y,
      };
    } else if (e.touches.length === 2) {
      // 2-finger pinch-to-zoom & rotate
      setIsDragging(false);
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const angle = (Math.atan2(t2.clientY - t1.clientY, t2.clientX - t1.clientX) * 180) / Math.PI;

      pinchStartRef.current = {
        dist,
        angle,
        scale,
        rot: rotation,
      };
    }
  };

  const handleTouchMove = (e) => {
    e.preventDefault(); // Prevents accidental page scrolling during hand adjustment

    if (e.touches.length === 1 && isDragging) {
      const dx = e.touches[0].clientX - dragStartRef.current.x;
      const dy = e.touches[0].clientY - dragStartRef.current.y;
      setPan({
        x: dragStartRef.current.panX + dx,
        y: dragStartRef.current.panY + dy,
      });
    } else if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const currentDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const currentAngle = (Math.atan2(t2.clientY - t1.clientY, t2.clientX - t1.clientX) * 180) / Math.PI;

      const pStart = pinchStartRef.current;
      if (pStart.dist > 0) {
        const scaleMultiplier = currentDist / pStart.dist;
        const newScale = Math.max(0.4, Math.min(3.5, pStart.scale * scaleMultiplier));
        setScale(Number(newScale.toFixed(2)));

        const angleDelta = currentAngle - pStart.angle;
        let newRot = pStart.rot + angleDelta;
        while (newRot > 180) newRot -= 360;
        while (newRot < -180) newRot += 360;
        setRotation(Math.round(newRot));
      }
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
    pinchStartRef.current = { dist: 0, angle: 0, scale: 1.0, rot: 0 };
  };

  // ========================================================
  // LIVE CAMERA SUPPORT WITH GUIDE OVERLAY
  // ========================================================
  const startCamera = async (mode = facingMode) => {
    setIsCameraActive(true);
    setCameraError(null);
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      const constraints = {
        video: {
          facingMode: mode,
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (err) {
      console.warn('[Camera Access Error]', err);
      setCameraError('Camera access unavailable. You can upload or select an existing photo instead.');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
    setCameraError(null);
  };

  const captureCameraPhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const capturedDataUrl = canvas.toDataURL('image/jpeg', 0.90);
    stopCamera();

    // Load newly captured photo into alignment workspace
    const newImg = new Image();
    newImg.crossOrigin = 'anonymous';
    newImg.onload = () => {
      imgRef.current = newImg;
      setImageMeta({
        loaded: true,
        width: newImg.naturalWidth,
        height: newImg.naturalHeight,
      });
      handleReset();
    };
    newImg.src = capturedDataUrl;
  };

  // ========================================================
  // CONFIRM ALIGNMENT & EXPORT HIGH-PRECISION ALIGNED IMAGE
  // ========================================================
  const handleConfirmAlignment = () => {
    const container = containerRef.current;
    const img = imgRef.current;
    if (!container || !img || !imageMeta.loaded) return;

    // Viewport dimensions
    const vw = container.clientWidth || 400;
    const vh = container.clientHeight || 500;

    // High-resolution canonical export canvas (1080 x 1350, maintaining 4:5 luxury aspect ratio)
    const exportW = 1080;
    const exportH = 1350;
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = exportW;
    exportCanvas.height = exportH;
    const ctx = exportCanvas.getContext('2d');

    // Scale factors from on-screen viewport to high-res export
    const scaleToExportX = exportW / vw;
    const scaleToExportY = exportH / vh;
    const uniformExportScale = Math.min(scaleToExportX, scaleToExportY);

    // Fill background with soft atelier cream tint
    ctx.fillStyle = backdropTheme === 'dark' ? '#1E1A1D' : '#FAF7F5';
    ctx.fillRect(0, 0, exportW, exportH);

    // Apply exact user transformations
    ctx.save();
    // 1. Move to canvas center + scaled user pan
    ctx.translate(
      exportW / 2 + pan.x * uniformExportScale,
      exportH / 2 + pan.y * uniformExportScale
    );
    // 2. Apply user rotation
    ctx.rotate((rotation * Math.PI) / 180);
    // 3. Apply user zoom scale
    ctx.scale(scale * uniformExportScale, scale * uniformExportScale);

    // Calculate natural image draw size (contain ratio)
    const imgAspect = img.naturalWidth / img.naturalHeight;
    const viewAspect = vw / vh;
    let baseW, baseH;
    if (imgAspect > viewAspect) {
      baseW = vw;
      baseH = vw / imgAspect;
    } else {
      baseH = vh;
      baseW = vh * imgAspect;
    }

    // Draw centered
    ctx.drawImage(img, -baseW / 2, -baseH / 2, baseW, baseH);
    ctx.restore();

    const alignedDataUrl = exportCanvas.toDataURL('image/jpeg', 0.90);
    const cleanBase64 = alignedDataUrl.split(',')[1];
    const approxKb = Math.round((cleanBase64.length * 0.75) / 1024);

    onConfirm({
      alignedDataUrl,
      base64: cleanBase64,
      mimeType: 'image/jpeg',
      sizeKb: approxKb,
      width: exportW,
      height: exportH,
      transform: {
        panX: pan.x,
        panY: pan.y,
        scale,
        rotation,
      },
    });
  };

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Top Header & Mode Bar */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F0E6E5]">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-full bg-[#8E3A59]/10 text-[#8E3A59]">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-serif text-sm sm:text-base font-semibold text-[#2C272E]">
              Hand Positioning & Alignment
            </h4>
            <p className="text-[11px] text-[#7A7279]">
              Position your hand inside the reference outline for accurate AI analysis.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Toggle Live Camera */}
          <button
            type="button"
            onClick={() => {
              if (isCameraActive) stopCamera();
              else startCamera();
            }}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer border ${
              isCameraActive
                ? 'bg-[#8E3A59] text-white border-[#8E3A59]'
                : 'bg-white hover:bg-[#FAF7F5] text-[#2C272E] border-[#F0E6E5]'
            }`}
            title="Open camera to capture new photo"
          >
            <Camera className="w-3.5 h-3.5 text-[#8E3A59]" />
            <span className="hidden sm:inline">{isCameraActive ? 'Close Camera' : 'Live Camera'}</span>
          </button>

          {onCancel && (
            <button
              onClick={onCancel}
              className="p-1.5 rounded-full text-[#7A7279] hover:text-[#2C272E] hover:bg-[#FAF7F5] transition-colors cursor-pointer"
              title="Cancel and return"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* ========================================================
          LIVE CAMERA MODAL WITH HAND GUIDE OVERLAY (IF ACTIVE)
         ======================================================== */}
      {isCameraActive && (
        <div className="relative aspect-[4/5] max-h-[500px] w-full rounded-3xl overflow-hidden bg-black border border-[#F0E6E5] shadow-xs flex flex-col items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            autoPlay
            muted
            className="absolute inset-0 w-full h-full object-cover"
          />

          {/* Guide Overlay on Live Camera */}
          <HandGuideOverlay opacity={0.88} />

          {/* Top Camera Status Notification */}
          <div className="absolute top-3 inset-x-3 z-10 flex items-center justify-between pointer-events-none">
            <span className="px-3 py-1 rounded-full bg-black/60 text-white text-[11px] font-medium backdrop-blur-md">
              Align hand flat inside the guide
            </span>
            <button
              type="button"
              onClick={() => {
                const nextMode = facingMode === 'environment' ? 'user' : 'environment';
                setFacingMode(nextMode);
                startCamera(nextMode);
              }}
              className="px-2.5 py-1 rounded-full bg-white/90 text-[#2C272E] text-[10px] font-semibold backdrop-blur-md pointer-events-auto cursor-pointer"
            >
              Flip Camera
            </button>
          </div>

          {cameraError ? (
            <div className="relative z-20 p-4 rounded-2xl bg-white/95 text-center space-y-2 max-w-xs mx-4">
              <Info className="w-5 h-5 text-amber-600 mx-auto" />
              <p className="text-xs text-[#2C272E]">{cameraError}</p>
              <button
                onClick={stopCamera}
                className="px-3 py-1 rounded-xl bg-[#8E3A59] text-white text-xs font-semibold"
              >
                Use Uploaded Photo
              </button>
            </div>
          ) : (
            /* Bottom Shutter Capture Bar */
            <div className="absolute bottom-4 inset-x-0 z-20 flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={captureCameraPhoto}
                className="w-14 h-14 rounded-full bg-white border-4 border-[#8E3A59] shadow-lg flex items-center justify-center cursor-pointer hover:scale-105 active:scale-95 transition-transform"
                title="Capture photograph"
                aria-label="Capture photograph"
              >
                <div className="w-9 h-9 rounded-full bg-[#8E3A59]" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          MAIN INTERACTIVE ALIGNMENT WORKSPACE CONTAINER
         ======================================================== */}
      {!isCameraActive && (
        <div className="space-y-3.5">
          <div
            ref={containerRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onWheel={handleWheel}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
            style={{ touchAction: 'none' }} // Crucial: Prevents accidental page scrolling during gesture interaction
            className={`relative aspect-[4/5] sm:aspect-square md:aspect-[4/5] max-h-[520px] w-full rounded-3xl overflow-hidden border border-[#F0E6E5] select-none cursor-grab active:cursor-grabbing transition-colors duration-200 ${
              backdropTheme === 'dark' ? 'bg-[#1E1A1D]' : 'bg-[#FAF7F5]'
            }`}
          >
            {/* LAYER 1: Background Subtle Radial Lighting */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 rounded-full bg-radial from-white/35 to-transparent blur-3xl pointer-events-none" />

            {/* LAYER 2: TRANSFORMABLE UPLOADED PHOTOGRAPH */}
            {imageSrc && (
              <div
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0px) rotate(${rotation}deg) scale(${scale})`,
                  transformOrigin: 'center center',
                  transition: isDragging ? 'none' : 'transform 0.08s ease-out',
                }}
              >
                <img
                  src={imageSrc}
                  alt="Customer Hand Photograph to Align"
                  className="max-w-full max-h-full object-contain pointer-events-none"
                  draggable={false}
                />
              </div>
            )}

            {/* LAYER 3: FIXED REFERENCE HAND POSITIONING OUTLINE */}
            {showGuide && (
              <HandGuideOverlay
                opacity={guideOpacity}
                showNailMarkers={true}
                showFingertipArcs={true}
              />
            )}

            {/* LAYER 4: TOP OVERLAY INFORMATION PILLS */}
            <div className="absolute top-3 inset-x-3 z-10 flex items-center justify-between pointer-events-none gap-2">
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 backdrop-blur-md border border-[#F0E6E5] text-[10px] text-[#2C272E] shadow-2xs">
                <Info className="w-3 h-3 text-[#8E3A59]" />
                <span className="hidden sm:inline">Drag to move • Pinch/Wheel to zoom • Rotate</span>
                <span className="sm:hidden">Drag • Pinch to zoom</span>
              </div>

              {/* Guide Overlay Toggle */}
              <button
                type="button"
                onClick={() => setShowGuide(!showGuide)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border backdrop-blur-md transition-all shadow-2xs pointer-events-auto cursor-pointer ${
                  showGuide
                    ? 'bg-[#8E3A59] text-white border-[#8E3A59]'
                    : 'bg-white/90 text-[#2C272E] border-[#F0E6E5] hover:text-[#8E3A59]'
                }`}
                title="Toggle reference hand outline"
              >
                Guide {showGuide ? 'On' : 'Off'}
              </button>
            </div>

            {/* Active Auto-Align Toast Banner inside Preview */}
            {autoAlignMsg && (
              <div className="absolute bottom-3 inset-x-4 z-10 flex items-center justify-center pointer-events-none">
                <div className="px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-[#F0E6E5] text-[11px] font-medium text-[#2C272E] shadow-xs flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#8E3A59]" />
                  <span>{autoAlignMsg}</span>
                </div>
              </div>
            )}

            {/* Loading Indicator during MediaPipe Landmark Estimation */}
            {isAutoAligning && (
              <div className="absolute inset-0 z-20 bg-white/50 backdrop-blur-xs flex items-center justify-center">
                <div className="p-4 rounded-2xl bg-white shadow-md border border-[#F0E6E5] flex items-center gap-2.5 text-xs text-[#2C272E] font-medium">
                  <RefreshCw className="w-4 h-4 text-[#8E3A59] animate-spin" />
                  <span>Detecting hand orientation & landmarks...</span>
                </div>
              </div>
            )}
          </div>

          {/* ========================================================
              ACCESSIBLE ALIGNMENT TOOLBAR & FINE CONTROLS
             ======================================================== */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-[#FAF7F5] border border-[#F0E6E5] space-y-3">
            {/* Control Group 1: Zoom & Rotation Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {/* Zoom Controls */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#2C272E] flex items-center gap-1">
                    <ZoomIn className="w-3.5 h-3.5 text-[#8E3A59]" />
                    <span>Zoom Scale</span>
                  </span>
                  <span className="text-[#8E3A59] font-mono text-[10px]">{Math.round(scale * 100)}%</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleZoom('out')}
                    className="p-1.5 rounded-lg bg-white border border-[#F0E6E5] text-[#2C272E] hover:border-[#8E3A59] transition-colors cursor-pointer"
                    title="Zoom out"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>

                  <input
                    type="range"
                    min="0.4"
                    max="3.0"
                    step="0.05"
                    value={scale}
                    onChange={(e) => setScale(parseFloat(e.target.value))}
                    className="flex-1 accent-[#8E3A59] cursor-pointer"
                  />

                  <button
                    type="button"
                    onClick={() => handleZoom('in')}
                    className="p-1.5 rounded-lg bg-white border border-[#F0E6E5] text-[#2C272E] hover:border-[#8E3A59] transition-colors cursor-pointer"
                    title="Zoom in"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Rotation Controls */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#2C272E] flex items-center gap-1">
                    <RotateCw className="w-3.5 h-3.5 text-[#8E3A59]" />
                    <span>Rotate Angle</span>
                  </span>
                  <span className="text-[#8E3A59] font-mono text-[10px]">{rotation > 0 ? `+${rotation}°` : `${rotation}°`}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleRotateStep(-15)}
                    className="p-1.5 rounded-lg bg-white border border-[#F0E6E5] text-[#2C272E] hover:border-[#8E3A59] transition-colors cursor-pointer"
                    title="Rotate 15° left"
                    aria-label="Rotate left"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>

                  <input
                    type="range"
                    min="-180"
                    max="180"
                    step="1"
                    value={rotation}
                    onChange={(e) => setRotation(parseInt(e.target.value, 10))}
                    className="flex-1 accent-[#8E3A59] cursor-pointer"
                  />

                  <button
                    type="button"
                    onClick={() => handleRotateStep(15)}
                    className="p-1.5 rounded-lg bg-white border border-[#F0E6E5] text-[#2C272E] hover:border-[#8E3A59] transition-colors cursor-pointer"
                    title="Rotate 15° right"
                    aria-label="Rotate right"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Control Group 2: Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0E6E5]">
              <div className="flex items-center gap-1.5">
                {/* 1. MediaPipe Auto-Align AI */}
                <button
                  type="button"
                  onClick={handleAutoAlign}
                  disabled={isAutoAligning}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#FAF7F5] border border-[#F0E6E5] text-[#8E3A59] text-xs font-semibold shadow-2xs transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  title="Detect hand landmarks and align automatically"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Auto-Align (AI)</span>
                </button>

                {/* 2. Reset Alignment */}
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#FAF7F5] border border-[#F0E6E5] text-[#7A7279] hover:text-[#2C272E] text-xs font-medium shadow-2xs transition-all cursor-pointer flex items-center gap-1"
                  title="Reset position, scale, and rotation"
                >
                  <Undo2 className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>

              {/* 3. Confirm Alignment & Proceed */}
              <button
                type="button"
                onClick={handleConfirmAlignment}
                className="flex-1 sm:flex-none px-5 py-2 rounded-xl bg-[#8E3A59] hover:bg-[#742E48] text-white text-xs font-semibold uppercase tracking-wider shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Confirm Alignment</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
