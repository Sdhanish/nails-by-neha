import React, { useState, useEffect, useRef } from 'react';
import {
  Upload,
  Camera,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  RotateCcw,
  RefreshCw,
  Sun,
  Focus,
  Maximize2,
  X,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  CreditCard,
  Move,
  SlidersHorizontal,
} from 'lucide-react';
import { validateHandImageQuality } from '../../utils/handQualityValidator';
import HandGuideOverlay from './HandGuideOverlay';
import HandAlignmentWorkspace from './HandAlignmentWorkspace';

/**
 * Guided Hand Photo Upload Component
 * 
 * Provides:
 * 1. Reference Hand Position Guide before uploading with anatomical hand silhouette
 * 2. Interactive Hand Positioning & Alignment Workspace (Desktop + Mobile)
 * 3. 1-Finger touch dragging, 2-finger pinch-to-zoom, and rotation controls
 * 4. Automatic Hand Position suggestion powered by MediaPipe hand landmarks
 * 5. Live camera preview with hand guide overlay
 * 6. Client-side Image Quality & Exposure Assessment
 * 7. Actionable retake guidance if poorly positioned or blurry
 */
export default function GuidedHandUpload({
  uploadedImage,
  rawUploadedImage,
  uploadStats,
  isAnalyzing,
  analysisError,
  onFileSelected,
  onUseSamplePhoto,
  onRemovePhoto,
  onAnalyzePhoto,
  onAlignmentConfirmed,
  className = '',
}) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showGhostOverlay, setShowGhostOverlay] = useState(true);
  const [qualityReport, setQualityReport] = useState(null);
  const [isValidatingQuality, setIsValidatingQuality] = useState(false);
  const [showCalibrationInfo, setShowCalibrationInfo] = useState(false);

  // Alignment Workspace state (active when photo is uploaded until confirmed)
  const [isAligning, setIsAligning] = useState(false);

  // When a new image is selected, enter alignment mode automatically
  const handleIncomingFile = (file) => {
    if (file) {
      setIsAligning(true);
      onFileSelected(file);
    }
  };

  // Validate quality whenever a confirmed photo is available
  useEffect(() => {
    if (!uploadedImage) {
      setQualityReport(null);
      setIsAligning(false);
      return;
    }

    let active = true;
    setIsValidatingQuality(true);

    validateHandImageQuality(uploadedImage).then((report) => {
      if (active) {
        setQualityReport(report);
        setIsValidatingQuality(false);
      }
    });

    return () => {
      active = false;
    };
  }, [uploadedImage]);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleIncomingFile(e.dataTransfer.files[0]);
    }
  };

  const handleWorkspaceConfirmed = (alignedPayload) => {
    setIsAligning(false);
    if (onAlignmentConfirmed) {
      onAlignmentConfirmed(alignedPayload);
    }
  };

  return (
    <div className={`space-y-4 ${className}`}>
      {/* 1. If NO photo uploaded: Show Guided Upload Dropzone & Reference Position */}
      {!uploadedImage ? (
        <div className="space-y-4">
          {/* Main Dropzone with Reference Hand Silhouette */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`relative rounded-3xl border-2 border-dashed transition-all p-6 sm:p-8 flex flex-col items-center justify-center text-center cursor-pointer group bg-gradient-to-b from-[#FAF7F5] to-[#FFFDFD] overflow-hidden ${
              isDragging
                ? 'border-[#8E3A59] bg-[#8E3A59]/5 scale-[0.99]'
                : 'border-[#E8A0BF]/60 hover:border-[#8E3A59] hover:bg-[#FAF7F5]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleIncomingFile(e.target.files?.[0])}
            />

            {/* Subtle Reference Hand Guide Watermark in Dropzone */}
            <div className="relative w-28 h-32 mb-3 flex items-center justify-center">
              <div className="absolute inset-0 rounded-3xl border border-[#E8A0BF]/30 group-hover:border-[#8E3A59]/40 group-hover:scale-105 transition-all" />
              <HandGuideOverlay
                opacity={0.70}
                showNailMarkers={true}
                showFingertipArcs={true}
                className="scale-90"
              />
              <div className="absolute -bottom-1 -right-1 p-2 rounded-full bg-white shadow-xs border border-[#F0E6E5] text-[#8E3A59]">
                <Camera className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-1 max-w-sm mb-4">
              <h4 className="font-serif text-base sm:text-lg font-medium text-[#2C272E]">
                Upload Hand Photograph
              </h4>
              <p className="text-xs text-[#7A7279] leading-relaxed">
                Place hand flat with all 5 nails visible. You'll be able to position and align your hand in the next step.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-2 z-10">
              <button
                type="button"
                className="py-2.5 px-5 rounded-full bg-[#8E3A59] group-hover:bg-[#742E48] text-white text-xs font-semibold uppercase tracking-wider shadow-xs transition-colors pointer-events-none"
              >
                Choose Photo
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsAligning(true);
                  onUseSamplePhoto();
                }}
                className="py-2.5 px-4 rounded-full bg-white hover:bg-[#FAF7F5] border border-[#F0E6E5] text-[#8E3A59] text-xs font-semibold tracking-wider shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Try Sample Photo</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowGuideModal(!showGuideModal);
                }}
                className="py-2.5 px-3.5 rounded-full bg-white/80 hover:bg-white border border-[#F0E6E5] text-[#7A7279] hover:text-[#2C272E] text-xs font-medium transition-colors cursor-pointer flex items-center gap-1"
                title="View Recommended Hand Position Guide"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Guide</span>
              </button>
            </div>
          </div>

          {/* Collapsible / Expandable Recommended Hand Position Guide Card */}
          {showGuideModal && (
            <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#F0E6E5] shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[#F0E6E5]">
                <h5 className="font-serif text-sm font-semibold text-[#2C272E] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#8E3A59]" />
                  <span>Recommended Hand Photograph Position</span>
                </h5>
                <button
                  onClick={() => setShowGuideModal(false)}
                  className="p-1 rounded-full text-[#7A7279] hover:text-[#2C272E]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#5A5258]">
                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[#2C272E] block">Palm Facing Down</strong>
                    <span>Place one hand flat on a table with fingers slightly separated and relaxed.</span>
                  </div>
                </div>

                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[#2C272E] block">90° Overhead Angle</strong>
                    <span>Hold your phone directly above the hand, avoiding steep tilted angles.</span>
                  </div>
                </div>

                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[#2C272E] block">All 5 Nails Visible</strong>
                    <span>Ensure thumb and pinky are comfortably visible in the frame.</span>
                  </div>
                </div>

                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[#2C272E] block">Even Natural Light</strong>
                    <span>Use daylight or room lighting. Avoid direct camera flash or deep shadows.</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : isAligning ? (
        /* ========================================================
            2. INTERACTIVE HAND POSITIONING & ALIGNMENT WORKSPACE
           ======================================================== */
        <HandAlignmentWorkspace
          imageSrc={rawUploadedImage || uploadedImage}
          onConfirm={handleWorkspaceConfirmed}
          onCancel={() => setIsAligning(false)}
        />
      ) : (
        /* ========================================================
            3. CONFIRMED ALIGNED PHOTOGRAPH WITH QUALITY CHECK & ACTIONS
           ======================================================== */
        <div className="space-y-4">
          <div className="relative rounded-3xl overflow-hidden border border-[#F0E6E5] bg-[#FAF7F5] aspect-[4/5] sm:aspect-square md:aspect-[4/5] max-h-[500px] flex items-center justify-center">
            <img
              src={uploadedImage}
              alt="Aligned Hand Photograph"
              className="w-full h-full object-contain"
            />

            {/* Optional Ghost Alignment Reference Overlay on Uploaded Image */}
            {showGhostOverlay && (
              <HandGuideOverlay
                opacity={0.65}
                showNailMarkers={true}
                showFingertipArcs={true}
              />
            )}

            {/* Top-Right Photo Actions Bar */}
            <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10">
              {/* Re-align Hand Button */}
              <button
                type="button"
                onClick={() => setIsAligning(true)}
                disabled={isAnalyzing}
                className="px-3 py-1 rounded-full bg-white/95 backdrop-blur-md text-[#8E3A59] hover:bg-[#8E3A59] hover:text-white text-xs font-semibold border border-[#E8A0BF] shadow-xs cursor-pointer transition-all flex items-center gap-1.5 disabled:opacity-50"
                title="Adjust hand position, zoom, or rotation"
              >
                <Move className="w-3.5 h-3.5" />
                <span>Re-align Hand</span>
              </button>

              <button
                type="button"
                onClick={() => setShowGhostOverlay(!showGhostOverlay)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border backdrop-blur-md transition-all shadow-2xs cursor-pointer ${
                  showGhostOverlay
                    ? 'bg-[#8E3A59] text-white border-[#8E3A59]'
                    : 'bg-white/90 text-[#2C272E] border-[#F0E6E5] hover:text-[#8E3A59]'
                }`}
                title="Toggle Hand Alignment Guide Overlay"
              >
                Guide {showGhostOverlay ? 'On' : 'Off'}
              </button>

              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isAnalyzing}
                className="px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-md text-[#2C272E] hover:text-[#8E3A59] text-[10px] font-semibold border border-[#F0E6E5] shadow-2xs cursor-pointer disabled:opacity-50"
              >
                Replace
              </button>

              <button
                onClick={onRemovePhoto}
                disabled={isAnalyzing}
                className="p-1.5 rounded-full bg-white/90 text-[#2C272E] hover:bg-[#8E3A59] hover:text-white transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                title="Remove photo"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleIncomingFile(e.target.files?.[0])}
              />
            </div>

            {/* Bottom-Left Optimization & Framing Badge */}
            <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-white/95 backdrop-blur-md border border-[#F0E6E5] text-[10px] text-[#2C272E] flex items-center gap-1.5 shadow-2xs">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              <span>
                Framed & Ready • {uploadStats ? `${uploadStats.compressedKb} KB` : 'High-Res'}
              </span>
            </div>
          </div>

          {/* Pre-Analysis Quality & Exposure Report Card */}
          {qualityReport && (
            <div
              className={`p-3.5 sm:p-4 rounded-2xl border text-xs space-y-2 transition-all ${
                qualityReport.isAcceptable
                  ? 'bg-emerald-50/50 border-emerald-200/80 text-emerald-950'
                  : 'bg-amber-50/70 border-amber-200 text-amber-950'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {qualityReport.isAcceptable ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                  )}
                  <span className="font-semibold text-xs">
                    Hand Photo Quality: {qualityReport.qualityBadge} ({qualityReport.overallScore}/100)
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-[#7A7279]">
                  <span>Lighting: {qualityReport.metrics?.isLightingGood ? 'Good' : 'Suboptimal'}</span>
                  <span>•</span>
                  <span>Focus: {qualityReport.metrics?.isSharp ? 'Sharp' : 'Soft'}</span>
                </div>
              </div>

              {/* Actionable recommendations if any issue found */}
              {qualityReport.issues?.length > 0 && (
                <div className="text-[11px] text-[#6A5E66] space-y-0.5 pt-1 border-t border-black/5">
                  {qualityReport.recommendations.map((rec, i) => (
                    <p key={i}>• {rec}</p>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Primary Action Button: Analyze Hand Photo */}
          <button
            onClick={onAnalyzePhoto}
            disabled={isAnalyzing}
            className="w-full py-3.5 px-4 rounded-xl text-xs font-semibold uppercase tracking-wider bg-[#8E3A59] hover:bg-[#742E48] text-white transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {isAnalyzing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Analysing fingers and measuring nail boundaries...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Analyse Hand & Detect Nails</span>
              </>
            )}
          </button>

          {/* Analysis Error Notification if service failed */}
          {analysisError && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="flex-1">{analysisError}</span>
            </div>
          )}

          {/* Optional Physical Scale / Calibration Guide Note */}
          <div className="pt-2 border-t border-[#F0E6E5] text-[11px] text-[#7A7279]">
            <button
              type="button"
              onClick={() => setShowCalibrationInfo(!showCalibrationInfo)}
              className="flex items-center justify-between w-full text-left font-medium text-[#8E3A59] hover:underline cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" />
                <span>How press-on nail sizing & calibration works</span>
              </span>
              {showCalibrationInfo ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {showCalibrationInfo && (
              <div className="mt-2 p-3 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] text-xs text-[#5A5258] space-y-1.5">
                <p>
                  A standard photograph provides relative nail contours and proportions. Our system detects individual
                  finger width ratios to match you with standard salon press-on sizing (XS, S, M, L).
                </p>
                <p className="font-semibold text-[#2C272E]">
                  Guaranteed Fit Guarantee: Every press-on kit from Nails & Lashes by Neha includes 30 nails in 15 custom-moulded
                  sizes so you can easily find your exact fit at home.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
