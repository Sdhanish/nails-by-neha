import React, { useState, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload,
  Camera,
  Sparkles,
  ShieldCheck,
  ArrowRight,
  Filter,
  X,
  RotateCcw,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  FileImage,
  SlidersHorizontal,
} from 'lucide-react';
import Breadcrumbs from '../components/common/Breadcrumbs';
import AriaAssistantCompact from '../components/stylist/AriaAssistantCompact';
import HandCustomizer3D from '../components/stylist/HandCustomizer3D';
import PhotoNailTryOn from '../components/stylist/PhotoNailTryOn';
import { render3DNail } from '../utils/nail3DRenderer';
import DesignControls from '../components/stylist/DesignControls';
import GuidedHandUpload from '../components/stylist/GuidedHandUpload';
import NailSizingResults from '../components/stylist/NailSizingResults';
import ProductCard from '../components/products/ProductCard';
import { PRODUCTS } from '../data/products';
import { useToast } from '../context/ToastContext';
import { compressHandPhoto } from '../utils/imageCompressor';
import { SAMPLE_HAND_DATA_URL, SAMPLE_HAND_LANDMARKS } from '../utils/sampleHandPhoto';
import { matchNailKitSizes, matchCatalogueKits } from '../utils/nailKitMatcher';
import { fuseHandDetection } from '../utils/handLandmarker';

// Map store products to studio attributes
function mapProductToStudioAttributes(product) {
  const shape = product.shape || 'Almond';
  const length = product.length || 'Medium';

  let finish = 'Glossy';
  const fLower = (product.finish || '').toLowerCase();
  if (fLower.includes('french')) finish = 'French Tip';
  else if (fLower.includes('chrome')) finish = 'Chrome';
  else if (fLower.includes('matte')) finish = 'Matte';
  else if (fLower.includes('glitter')) finish = 'Glitter';
  else if (fLower.includes('cat')) finish = 'Cat Eye';

  const text = `${product.name} ${(product.tags || []).join(' ')} ${product.shortDescription || ''}`.toLowerCase();
  let color = '#E8A0BF';
  let colorName = 'Blush';

  if (text.includes('cherry') || text.includes('crimson') || text.includes('bordeaux')) {
    color = '#5E0B15';
    colorName = 'Cherry Red';
  } else if (text.includes('burgundy') || text.includes('wine')) {
    color = '#4A1521';
    colorName = 'Burgundy';
  } else if (text.includes('french') || text.includes('milky') || text.includes('white')) {
    color = '#F5ECE8';
    colorName = 'Milky White';
  } else if (text.includes('nude') || text.includes('terracotta')) {
    color = '#D8B4A6';
    colorName = 'Nude';
  } else if (text.includes('gold') || text.includes('champagne')) {
    color = '#E5D3B3';
    colorName = 'Champagne';
  } else if (text.includes('rose gold')) {
    color = '#B76E79';
    colorName = 'Rose Gold';
  } else if (text.includes('black') || text.includes('noir') || text.includes('obsidian')) {
    color = '#1E1A1D';
    colorName = 'Black';
  } else if (text.includes('chocolate') || text.includes('brown')) {
    color = '#4A2E2B';
    colorName = 'Chocolate';
  } else if (text.includes('pink') || text.includes('soft pink')) {
    color = '#F4C2C2';
    colorName = 'Soft Pink';
  }

  return { shape, length, finish, color, colorName };
}

export default function AiStylist() {
  const { addToast } = useToast();
  const fileInputRef = useRef(null);

  if (typeof window !== 'undefined') {
    window.__render3DNail = render3DNail;
  }

  // 1. Photo Upload & Analysis States
  const [uploadedImage, setUploadedImage] = useState(null); // Active Aligned Preview Data URL
  const [rawUploadedImage, setRawUploadedImage] = useState(null); // Raw Unaligned Original Photo Data URL
  const [compressedPayload, setCompressedPayload] = useState(null); // { base64, mimeType, sizeKb }
  const [uploadStats, setUploadStats] = useState(null); // { originalKb, compressedKb, compressMs }
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [detectedNails, setDetectedNails] = useState([]);
  const [experienceMode, setExperienceMode] = useState('photo'); // 'photo' | 'sample'
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isExpandedProducts, setIsExpandedProducts] = useState(false);
  const activeRequestIdRef = useRef(0);

  // 2. Recommendations State
  const [analysisResult, setAnalysisResult] = useState(null);
  const [lastAnalysisTimings, setLastAnalysisTimings] = useState(null);

  // Computed individual nail sizing & catalogue product matching
  const sizingProfile = useMemo(() => {
    return matchNailKitSizes(detectedNails);
  }, [detectedNails]);

  const matchedCatalogueProducts = useMemo(() => {
    return matchCatalogueKits(detectedNails, analysisResult?.analysis, PRODUCTS);
  }, [detectedNails, analysisResult]);

  // 3. Single Source of Truth Customizer State
  const [customShape, setCustomShape] = useState('Almond');
  const [customLength, setCustomLength] = useState('Medium');
  const [customColor, setCustomColor] = useState('#E8A0BF');
  const [customFinish, setCustomFinish] = useState('Glossy');

  // 4. Catalog Filters State
  const [filterShape, setFilterShape] = useState('All');
  const [filterLength, setFilterLength] = useState('All');
  const [filterFinish, setFilterFinish] = useState('All');
  const [filterColor, setFilterColor] = useState('All');
  const [filterOccasion, setFilterOccasion] = useState('All');

  const SHAPE_OPTIONS = ['All', 'Almond', 'Oval', 'Square', 'Coffin', 'Stiletto'];
  const LENGTH_OPTIONS = ['All', 'Short', 'Medium', 'Long'];
  const FINISH_OPTIONS = ['All', 'Glossy', 'Matte', 'Chrome', 'French'];
  const COLOR_OPTIONS = ['All', 'Blush', 'Nude', 'Red', 'Burgundy', 'Black', 'Gold', 'Pink'];
  const OCCASION_OPTIONS = ['All', 'Everyday', 'Office', 'Wedding', 'Party'];

  const hasActiveFilters =
    filterShape !== 'All' ||
    filterLength !== 'All' ||
    filterFinish !== 'All' ||
    filterColor !== 'All' ||
    filterOccasion !== 'All';

  const handleClearFilters = () => {
    setFilterShape('All');
    setFilterLength('All');
    setFilterFinish('All');
    setFilterColor('All');
    setFilterOccasion('All');
  };

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return PRODUCTS.filter((prod) => {
      if (filterShape !== 'All') {
        const matches =
          prod.shape?.toLowerCase() === filterShape.toLowerCase() ||
          prod.availableShapes?.some((s) => s.toLowerCase() === filterShape.toLowerCase());
        if (!matches) return false;
      }
      if (filterLength !== 'All') {
        const matches =
          prod.length?.toLowerCase() === filterLength.toLowerCase() ||
          prod.availableLengths?.some((l) => l.toLowerCase() === filterLength.toLowerCase());
        if (!matches) return false;
      }
      if (filterFinish !== 'All') {
        const prodF = (prod.finish || '').toLowerCase();
        const fLower = filterFinish.toLowerCase();
        const matches =
          prodF.includes(fLower) ||
          prod.availableFinishes?.some((f) => f.toLowerCase().includes(fLower));
        if (!matches) return false;
      }
      if (filterColor !== 'All') {
        const cLower = filterColor.toLowerCase();
        const text = `${prod.name} ${(prod.tags || []).join(' ')} ${prod.shortDescription || ''}`.toLowerCase();
        if (!text.includes(cLower)) return false;
      }
      if (filterOccasion !== 'All') {
        if (prod.occasion?.toLowerCase() !== filterOccasion.toLowerCase()) return false;
      }
      return true;
    });
  }, [filterShape, filterLength, filterFinish, filterColor, filterOccasion]);

  // Handle File Selection with Client-Side Compression
  const handleFileSelected = async (file) => {
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      addToast('Please upload a JPG, PNG, or WebP photograph', 'error');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      addToast('Photograph exceeds 15MB limit. Please select a smaller image.', 'error');
      return;
    }

    setAnalysisError(null);

    try {
      // Fast client-side resize and compression
      const compressed = await compressHandPhoto(file, 1024, 0.82);

      setRawUploadedImage(compressed.originalDataUrl);
      setUploadedImage(compressed.originalDataUrl);
      setExperienceMode('photo');
      setCompressedPayload({
        base64: compressed.base64,
        mimeType: compressed.mimeType,
      });
      setUploadStats({
        originalKb: compressed.originalSizeKb,
        compressedKb: compressed.compressedSizeKb,
        compressMs: compressed.durationMs,
        width: compressed.compressedWidth,
        height: compressed.compressedHeight,
      });

      addToast(`Photograph loaded (${compressed.compressedSizeKb} KB). Position your hand inside the guide.`, 'success');
    } catch (err) {
      console.error('[Image Optimization Error]', err);
      addToast('Could not process this image. Please try another photograph.', 'error');
    }
  };

  const handleAlignmentConfirmed = (alignedPayload) => {
    setUploadedImage(alignedPayload.alignedDataUrl);
    setCompressedPayload({
      base64: alignedPayload.base64,
      mimeType: alignedPayload.mimeType,
    });
    setUploadStats({
      originalKb: alignedPayload.sizeKb,
      compressedKb: alignedPayload.sizeKb,
      compressMs: 0,
      width: alignedPayload.width,
      height: alignedPayload.height,
    });
    addToast('Hand alignment confirmed! Ready for AI analysis.', 'success');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  };

  const handleRemovePhoto = () => {
    setRawUploadedImage(null);
    setUploadedImage(null);
    setCompressedPayload(null);
    setUploadStats(null);
    setAnalysisError(null);
    setDetectedNails([]);
    setExperienceMode('sample');
  };

  // Instant 1-Click Sample Hand Photo for Customers & Testing
  const handleUseSamplePhoto = () => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 800;
      canvas.height = 900;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, 800, 900);
      const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.88);
      const cleanBase64 = jpegDataUrl.split(',')[1];
      const approxKb = Math.round((cleanBase64.length * 0.75) / 1024);

      setRawUploadedImage(SAMPLE_HAND_DATA_URL);
      setUploadedImage(jpegDataUrl);
      setExperienceMode('photo');
      setCompressedPayload({
        base64: cleanBase64,
        mimeType: 'image/jpeg',
      });
      setUploadStats({
        originalKb: approxKb,
        compressedKb: approxKb,
        compressMs: 5,
        width: 800,
        height: 900,
      });
      setDetectedNails(SAMPLE_HAND_LANDMARKS);
      setAnalysisResult({
        hand: 'right',
        handOrientation: 'pointing_upward',
        handAngleDeg: -90,
        visibleNailCount: 5,
        fingersVisible: ['thumb', 'index', 'middle', 'ring', 'pinky'],
        occludedFingers: [],
        analysis: {
          visibleNailShape: 'Almond',
          approximateNailLength: 'Medium',
          nailBedProportion: 'Balanced',
          skinToneHarmony: 'Warm Glow',
          recommendedKitSize: 'M',
          handObservations: [
            'Right hand positioned palm-down with 5 naturally proportioned fingers.',
            'Symmetrical nail beds with natural gentle C-curves complementing Almond and Oval profiles.',
            'Warm rosy undertones harmonize beautifully with blush, burgundy, and champagne accents.'
          ],
          colorRecommendations: ['Blush Rose', 'Milky Glaze', 'Crimson Cherry', 'Champagne Shimmer']
        },
        detectedNails: SAMPLE_HAND_LANDMARKS
      });
      addToast('Loaded Atelier Hand Photo model. Measured nail dimensions & matched kits ready!', 'success');
    };
    img.src = SAMPLE_HAND_DATA_URL;
  };

  // Run AI Hand Analysis with Latency Tracking
  // Run AI Hybrid Hand & Nail Analysis with Latency Tracking
  const handleAnalyzePhoto = async () => {
    if (!compressedPayload || !uploadedImage) {
      addToast('Please upload a hand photo first', 'error');
      return;
    }

    setIsAnalyzing(true);
    setAnalysisError(null);

    const requestId = ++activeRequestIdRef.current;
    const t0 = performance.now();

    try {
      // 1. Prepare image element for client-side MediaPipe landmark detection
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const imgLoadPromise = new Promise((resolve, reject) => {
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = uploadedImage;
      });

      // 2. Dispatch Gemini Vision API request in parallel
      const geminiPromise = fetch('/api/ai-nail-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: compressedPayload.base64,
          mimeType: compressedPayload.mimeType,
          preferences: {
            shape: customShape,
            length: customLength,
            color: customColor,
          },
        }),
      }).then((r) => r.json());

      const [loadedImg, geminiData] = await Promise.all([
        imgLoadPromise.catch((e) => {
          console.warn('[Image load for MediaPipe failed]', e);
          return null;
        }),
        geminiPromise.catch((e) => {
          console.warn('[Gemini fetch failed]', e);
          return null;
        }),
      ]);

      if (requestId !== activeRequestIdRef.current) return;

      const totalClientMs = Math.round(performance.now() - t0);

      // 3. Run Hybrid Detection Fusion (MediaPipe Kinematics + Dermal Contrast + Gemini Semantics)
      let hybridResult = null;
      if (loadedImg) {
        hybridResult = await fuseHandDetection({
          imageElement: loadedImg,
          geminiAnalysis: geminiData?.status === 'SUCCESS' ? geminiData.data : null,
          imageWidth: loadedImg.naturalWidth || 800,
          imageHeight: loadedImg.naturalHeight || 800,
        });
      }

      // Check if hybrid or Gemini detected valid nails
      const validNails = hybridResult?.success
        ? hybridResult.nails
        : geminiData?.status === 'SUCCESS' && Array.isArray(geminiData?.data?.detectedNails) && geminiData.data.detectedNails.length > 0
        ? geminiData.data.detectedNails
        : null;

      if (validNails && validNails.length > 0) {
        setDetectedNails(validNails);

        const mergedAnalysis = {
          ...(geminiData?.data || {}),
          hand: hybridResult?.handedness || geminiData?.data?.hand || 'right',
          detectedNails: validNails,
          detectionConfidence: hybridResult?.confidence || 0.85,
          detectionSource: hybridResult?.detectionSource || 'gemini_vision',
        };
        setAnalysisResult(mergedAnalysis);

        setLastAnalysisTimings({
          totalClientMs,
          geminiServerMs: geminiData?.timings?.geminiElapsedMs || null,
          model: hybridResult?.detectionSource === 'hybrid_mediapipe_vision' ? 'MediaPipe + Gemini Hybrid' : (geminiData?.timings?.model || 'Gemini Vision'),
          compressMs: uploadStats?.compressMs || 0,
        });

        // Auto-apply top recommended design if available
        if (geminiData?.data?.recommendations?.length) {
          const top = geminiData.data.recommendations[0];
          if (top.shape) setCustomShape(top.shape);
          if (top.length) setCustomLength(top.length);
          if (top.finish) setCustomFinish(top.finish);
          if (top.colorHex) setCustomColor(top.colorHex);
        }

        if (hybridResult?.confidence >= 0.90) {
          addToast('High-precision hand & nail boundaries detected!', 'success');
        } else {
          addToast('Hand detected. Fine-tune guides in the workspace if needed.', 'info');
        }

        // Scroll to recommendations
        const recSection = document.getElementById('recommendations-section');
        if (recSection) {
          setTimeout(() => {
            recSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 200);
        }
      } else {
        // Honest failure state - Never silent fake fallback
        const errorMsg =
          geminiData?.message ||
          'No hand could be detected in this photograph. Please ensure your hand is resting flat with all fingers visible, or use the Fine-Tune workspace to position guides manually.';
        setAnalysisError(errorMsg);
        addToast(errorMsg, 'error');
      }
    } catch (err) {
      if (requestId !== activeRequestIdRef.current) return;
      console.error('[Analysis Request Failed]', err);
      setAnalysisError('Network error connecting to analysis service. Please check your connection.');
      addToast('Network error during analysis.', 'error');
    } finally {
      if (requestId === activeRequestIdRef.current) {
        setIsAnalyzing(false);
      }
    }
  };

  // Handle "Try this design" from recommendation or product card
  const handleApplyDesignToStudio = (design) => {
    if (!design) return;
    if (design.shape) setCustomShape(design.shape);
    if (design.length) setCustomLength(design.length);
    if (design.finish) setCustomFinish(design.finish);
    const colorVal = design.colorHex || design.color;
    if (colorVal) {
      if (colorVal.startsWith('#')) {
        setCustomColor(colorVal);
      } else {
        const resolved = mapProductToStudioAttributes({ name: colorVal, tags: [colorVal] }).color;
        setCustomColor(resolved);
      }
    }

    if (uploadedImage) {
      setExperienceMode('photo');
    }

    addToast(`Applied "${design.name || 'Custom Look'}" to preview`, 'success');

    const studioEl = document.getElementById('customizer-3d-section');
    if (studioEl) {
      studioEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleTryProductOnHand = (product) => {
    const attrs = mapProductToStudioAttributes(product);
    setCustomShape(attrs.shape);
    setCustomLength(attrs.length);
    setCustomFinish(attrs.finish);
    setCustomColor(attrs.color);

    if (uploadedImage) {
      setExperienceMode('photo');
    }

    addToast(`Applied "${product.name}" to preview`, 'success');

    const studioEl = document.getElementById('customizer-3d-section');
    if (studioEl) {
      studioEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-16">
      {/* Breadcrumbs */}
      <Breadcrumbs items={[{ label: 'AI Nail Stylist', path: '/ai-stylist' }]} />

      {/* Editorial Page Header */}
      <div className="text-center max-w-xl mx-auto space-y-1">
        <h1 className="font-serif text-2xl sm:text-3xl text-[#2C272E]">
          Find Your Nail Style
        </h1>
        <p className="text-xs text-[#7A7279]">
          Upload a hand photo or customize directly on our 3D model.
        </p>
      </div>

      {/* Centered Hand Photo Upload Area */}
      <section className="max-w-xl mx-auto w-full">
        <div className="bg-white rounded-3xl border border-[#F0E6E5] p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#F0E6E5]">
            <div>
              <h2 className="font-serif text-lg sm:text-xl text-[#2C272E]">
                Hand Photograph Scan
              </h2>
              <p className="text-xs text-[#7A7279]">
                Upload a clear photo of your hand resting flat under natural light.
              </p>
            </div>
            {uploadedImage && (
              <button
                onClick={handleRemovePhoto}
                disabled={isAnalyzing}
                className="text-xs text-[#8E3A59] hover:underline cursor-pointer disabled:opacity-50"
              >
                Remove Photo
              </button>
            )}
          </div>

          {/* Guided Hand Photo Upload & Alignment Assessment */}
          <GuidedHandUpload
            uploadedImage={uploadedImage}
            rawUploadedImage={rawUploadedImage}
            uploadStats={uploadStats}
            isAnalyzing={isAnalyzing}
            analysisError={analysisError}
            onFileSelected={handleFileSelected}
            onUseSamplePhoto={handleUseSamplePhoto}
            onRemovePhoto={handleRemovePhoto}
            onAnalyzePhoto={handleAnalyzePhoto}
            onAlignmentConfirmed={handleAlignmentConfirmed}
          />

          {/* Performance & Security Footnote */}
          <div className="pt-2 border-t border-[#F0E6E5] flex flex-wrap items-center justify-between text-[11px] text-[#A89FA4]">
            <span>Supported formats: JPG, PNG, WebP (up to 15MB)</span>
            {lastAnalysisTimings && (
              <span className="text-[#8E3A59] font-medium">
                Last analysis: {lastAnalysisTimings.totalClientMs}ms total ({lastAnalysisTimings.geminiServerMs ? `${lastAnalysisTimings.geminiServerMs}ms AI` : ''})
              </span>
            )}
          </div>
        </div>
      </section>

      {/* ========================================================
          SECTION 2: INDIVIDUAL NAIL MEASUREMENTS & MATCHED KITS
          Anatomical scan results & real press-on nail kit matching
         ======================================================== */}
      {analysisResult && (
        <section id="recommendations-section" className="space-y-6 pt-6 border-t border-[#F0E6E5] scroll-mt-28">
          <NailSizingResults
            analysisResult={analysisResult}
            sizingProfile={sizingProfile}
            matchedProducts={matchedCatalogueProducts}
            onApplyProductToPhoto={handleApplyDesignToStudio}
          />
        </section>
      )}

      {/* ========================================================
          SECTION 3: REAL PHOTO TRY-ON OR SAMPLE HAND STUDIO
          - If customer photo is uploaded: Renders Customer Photo Try-On
            with full-image Before/After splitter and controls (NO 3D/2D hand shown).
          - If no customer photo is uploaded (or switched): Renders Sample Hand Studio (3D/2D).
         ======================================================== */}
      <section id="customizer-3d-section" className="space-y-6 pt-6 border-t border-[#F0E6E5] scroll-mt-28">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-[#F0E6E5]">
          <div>
            <div className="flex items-center gap-2 mb-1">
              {uploadedImage && experienceMode === 'photo' && (
                <span className="text-[10px] uppercase font-semibold tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Live Photo Try-On Active
                </span>
              )}
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl text-[#2C272E]">
              {uploadedImage && experienceMode === 'photo' ? 'Try Styles on Your Photo' : 'Design Your Nails'}
            </h2>
            <p className="text-xs text-[#7A7279] mt-0.5">
              {uploadedImage && experienceMode === 'photo'
                ? 'Selected press-on set previewed directly on your uploaded hand photograph.'
                : 'Interactive 3D studio with 360° rotation and real-time customizer.'}
            </p>
          </div>

          {/* Toggle between Customer Photo Try-On and Sample Studio */}
          <div className="flex items-center gap-2">
            {uploadedImage ? (
              <div className="flex items-center p-1 rounded-2xl bg-[#FAF7F5] border border-[#F0E6E5]">
                <button
                  onClick={() => setExperienceMode('photo')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                    experienceMode === 'photo'
                      ? 'bg-[#8E3A59] text-white shadow-xs'
                      : 'text-[#7A7279] hover:text-[#8E3A59]'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>My Photo Try-On</span>
                </button>
                <button
                  onClick={() => setExperienceMode('sample')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                    experienceMode === 'sample'
                      ? 'bg-[#2C272E] text-white shadow-xs'
                      : 'text-[#7A7279] hover:text-[#2C272E]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Sample Studio (3D)</span>
                </button>
              </div>
            ) : (
              <p className="text-xs text-[#7A7279] max-w-md hidden sm:block">
                Customize shapes, lengths, finishes, and colours with instant live 3D rendering.
              </p>
            )}
          </div>
        </div>

        {/* EXPERIENCE A: CUSTOMER PHOTO TRY-ON (Strictly photo overlay only - NO 3D hand shown) */}
        {uploadedImage && experienceMode === 'photo' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Column: Full-Image Before/After Splitter on Customer Photograph ONLY */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-3">
              <PhotoNailTryOn
                imageSrc={uploadedImage}
                detectedNails={detectedNails}
                activeShape={customShape}
                activeLength={customLength}
                activeColor={customColor}
                activeFinish={customFinish}
                onNailAdjust={setDetectedNails}
                onChangePhoto={() => fileInputRef.current?.click()}
                onReanalyzePhoto={handleAnalyzePhoto}
                onResetDesign={() => {
                  setCustomShape('Almond');
                  setCustomLength('Medium');
                  setCustomColor('#E8A0BF');
                  setCustomFinish('Glossy');
                  addToast('Restored default Almond blush styling', 'info');
                }}
              />
            </div>

            {/* Right Column: Customization Controls */}
            <div className="lg:col-span-7">
              <DesignControls
                activeShape={customShape}
                activeLength={customLength}
                activeColor={customColor}
                activeFinish={customFinish}
                onShapeChange={setCustomShape}
                onLengthChange={setCustomLength}
                onColorChange={setCustomColor}
                onFinishChange={setCustomFinish}
                onResetAll={() => {
                  setCustomShape('Almond');
                  setCustomLength('Medium');
                  setCustomColor('#E8A0BF');
                  setCustomFinish('Glossy');
                  addToast('Restored default Almond blush styling', 'info');
                }}
              />
            </div>
          </div>
        ) : (
          /* EXPERIENCE B: SAMPLE HAND STUDIO (Interactive 3D Hand Studio) */
          <div className="space-y-4">
            {uploadedImage && (
              <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200 text-amber-900 text-xs flex items-center justify-between">
                <span>Viewing Sample Hand Studio. Your uploaded hand photo is ready.</span>
                <button
                  onClick={() => setExperienceMode('photo')}
                  className="px-3 py-1 rounded-xl bg-[#8E3A59] text-white text-xs font-semibold hover:bg-[#742E48] transition-colors cursor-pointer"
                >
                  Return to My Photo Try-On
                </button>
              </div>
            )}
            <HandCustomizer3D
              activeShape={customShape}
              activeLength={customLength}
              activeColor={customColor}
              activeFinish={customFinish}
              onShapeChange={setCustomShape}
              onLengthChange={setCustomLength}
              onColorChange={setCustomColor}
              onFinishChange={setCustomFinish}
              onResetAll={() => {
                setCustomShape('Almond');
                setCustomLength('Medium');
                setCustomColor('#E8A0BF');
                setCustomFinish('Glossy');
                addToast('Restored default Almond blush styling', 'info');
              }}
            />
          </div>
        )}
      </section>

      {/* ========================================================
          SECTION 4: SHOP MATCHING NAIL SETS
          Real catalog products matching current design preferences
         ======================================================== */}
      <section className="space-y-8 pt-8 border-t border-[#F0E6E5]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-3 border-b border-[#F0E6E5]">
          <div>
            <h2 className="font-serif text-2xl sm:text-3xl text-[#2C272E]">
              Shop Matching Nail Sets
            </h2>
            <p className="text-xs text-[#7A7279] mt-1">
              Handcrafted press-on sets from our store. Tap "Try this design" to preview any set on the hand.
            </p>
          </div>

          <a
            href="/shop"
            className="text-xs font-semibold text-[#8E3A59] hover:text-[#742E48] flex items-center gap-1 shrink-0"
          >
            <span>Explore Entire Shop ({PRODUCTS.length})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Filter Bar */}
        <div className="bg-[#FAF7F5] rounded-2xl border border-[#F0E6E5] p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#2C272E] flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-[#8E3A59]" />
              <span>Filter Catalog Sets</span>
            </span>

            {hasActiveFilters && (
              <button
                onClick={handleClearFilters}
                className="text-xs text-[#8E3A59] hover:underline flex items-center gap-1 cursor-pointer font-medium"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Clear filters</span>
              </button>
            )}
          </div>

          {/* Filter Dropdowns Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 text-xs">
            <div>
              <label className="text-[10px] uppercase font-semibold text-[#7A7279] block mb-1">
                Shape
              </label>
              <select
                value={filterShape}
                onChange={(e) => setFilterShape(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#F0E6E5] text-xs text-[#2C272E] focus:outline-none focus:border-[#8E3A59]"
              >
                {SHAPE_OPTIONS.map((s) => (
                  <option key={s} value={s}>{s === 'All' ? 'All Shapes' : s}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] uppercase font-semibold text-[#7A7279] block mb-1">
                Length
              </label>
              <select
                value={filterLength}
                onChange={(e) => setFilterLength(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#F0E6E5] text-xs text-[#2C272E] focus:outline-none focus:border-[#8E3A59]"
              >
                {LENGTH_OPTIONS.map((l) => (
                  <option key={l} value={l}>{l === 'All' ? 'All Lengths' : l}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] uppercase font-semibold text-[#7A7279] block mb-1">
                Finish
              </label>
              <select
                value={filterFinish}
                onChange={(e) => setFilterFinish(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#F0E6E5] text-xs text-[#2C272E] focus:outline-none focus:border-[#8E3A59]"
              >
                {FINISH_OPTIONS.map((f) => (
                  <option key={f} value={f}>{f === 'All' ? 'All Finishes' : f}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] uppercase font-semibold text-[#7A7279] block mb-1">
                Color Family
              </label>
              <select
                value={filterColor}
                onChange={(e) => setFilterColor(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#F0E6E5] text-xs text-[#2C272E] focus:outline-none focus:border-[#8E3A59]"
              >
                {COLOR_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c === 'All' ? 'All Colors' : c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] uppercase font-semibold text-[#7A7279] block mb-1">
                Occasion
              </label>
              <select
                value={filterOccasion}
                onChange={(e) => setFilterOccasion(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#F0E6E5] text-xs text-[#2C272E] focus:outline-none focus:border-[#8E3A59]"
              >
                {OCCASION_OPTIONS.map((o) => (
                  <option key={o} value={o}>{o === 'All' ? 'All Occasions' : o}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Product Cards Grid with Progressive Disclosure */}
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xs uppercase tracking-wider font-semibold text-[#7A7279]">
              Matching Store Designs ({filteredProducts.length} sets available)
            </h3>
            <span className="text-xs text-[#A89FA4]">Instant checkout &amp; size kits available</span>
          </div>

          {filteredProducts.length > 0 ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                {(isExpandedProducts ? filteredProducts : filteredProducts.slice(0, 4)).map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onTryDesign={handleTryProductOnHand}
                  />
                ))}
              </div>

              {filteredProducts.length > 4 && (
                <div className="text-center pt-2">
                  <button
                    onClick={() => setIsExpandedProducts(!isExpandedProducts)}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full border border-[#8E3A59] text-xs font-semibold text-[#8E3A59] hover:bg-[#8E3A59] hover:text-white transition-all cursor-pointer shadow-2xs"
                  >
                    <span>
                      {isExpandedProducts
                        ? 'Show Less'
                        : `View More Products (${filteredProducts.length - 4} more)`}
                    </span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="p-10 text-center rounded-2xl bg-white border border-[#F0E6E5] space-y-3">
              <p className="text-sm font-medium text-[#2C272E]">
                No sets found matching the selected filter combination
              </p>
              <button
                onClick={handleClearFilters}
                className="mt-2 px-4 py-2 rounded-xl bg-[#8E3A59] text-white text-xs font-semibold cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Floating Bottom-Right Aria Assistant Button & Chat Drawer */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-2">
        <AnimatePresence>
          {isChatOpen && (
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className="w-[360px] sm:w-[390px] h-[520px] bg-white rounded-3xl shadow-2xl border border-[#F0E6E5] overflow-hidden flex flex-col mb-2"
            >
              <AriaAssistantCompact
                currentDesign={{
                  shape: customShape,
                  length: customLength,
                  color: customColor,
                  finish: customFinish,
                }}
                onApplyDesign={handleApplyDesignToStudio}
                onClose={() => setIsChatOpen(false)}
                className="h-full border-none shadow-none rounded-none"
              />
            </motion.div>
          )}
        </AnimatePresence>

        <button
          onClick={() => setIsChatOpen(!isChatOpen)}
          className="group flex items-center gap-2.5 px-4 py-3 rounded-full bg-[#8E3A59] text-white shadow-xl hover:bg-[#742E48] hover:shadow-2xl transition-all cursor-pointer"
          title="Chat with Aria AI Stylist"
        >
          <Sparkles className="w-5 h-5 text-amber-200 group-hover:rotate-12 transition-transform" />
          <span className="text-xs font-semibold tracking-wide">
            {isChatOpen ? 'Close Stylist' : 'Ask Aria Stylist'}
          </span>
        </button>
      </div>
    </div>
  );
}
