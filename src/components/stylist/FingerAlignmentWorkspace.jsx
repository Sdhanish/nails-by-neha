import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  RotateCcw,
  Check,
  Move,
  RotateCw,
  Maximize2,
  Sliders,
  Sparkles,
  Info,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';

// Finger brand colors & labels
export const FINGER_METADATA = {
  thumb: { name: 'Thumb', color: '#E85D75', lightBg: 'rgba(232, 93, 117, 0.15)', defaultSize: 1 },
  index: { name: 'Index', color: '#3B82F6', lightBg: 'rgba(59, 130, 246, 0.15)', defaultSize: 4 },
  middle: { name: 'Middle', color: '#8B5CF6', lightBg: 'rgba(139, 92, 246, 0.15)', defaultSize: 3 },
  ring: { name: 'Ring', color: '#F59E0B', lightBg: 'rgba(245, 158, 11, 0.15)', defaultSize: 5 },
  pinky: { name: 'Pinky', color: '#10B981', lightBg: 'rgba(16, 185, 129, 0.15)', defaultSize: 7 },
};

/**
 * Interactive 5-Finger Alignment Workspace
 * 
 * Allows customers to precisely inspect, drag, resize, and rotate
 * the detected nail boundaries over their uploaded photograph.
 * Updates actual coordinates passed to the virtual try-on rendering pipeline.
 */
export default function FingerAlignmentWorkspace({
  imageSrc,
  initialNails = [],
  onConfirmAlignment,
  onResetToAuto,
  onReAnalyze,
  className = '',
}) {
  const containerRef = useRef(null);
  const [nails, setNails] = useState(() => {
    return initialNails && initialNails.length > 0 ? initialNails : [];
  });

  // Track initial auto-detected positions for single-finger or full reset
  const autoNailsRef = useRef(initialNails);

  useEffect(() => {
    if (initialNails && initialNails.length > 0) {
      setNails(initialNails);
      autoNailsRef.current = initialNails;
    }
  }, [initialNails]);

  // Selected finger for micro-controls: 'thumb' | 'index' | 'middle' | 'ring' | 'pinky' | null
  const [selectedFinger, setSelectedFinger] = useState('index');

  // Active interaction drag state
  const [dragAction, setDragAction] = useState(null);
  // { fingerKey, type: 'move' | 'rotate' | 'resizeWidth' | 'resizeLength' | 'cuticle' | 'tip', startX, startY, startNail }

  // Image meta (dimensions and aspect ratio)
  const [imageMeta, setImageMeta] = useState({
    loaded: false,
    width: 800,
    height: 800,
    aspectRatio: '1 / 1',
  });

  useEffect(() => {
    if (!imageSrc) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = img.naturalWidth || 800;
      const h = img.naturalHeight || 800;
      setImageMeta({
        loaded: true,
        width: w,
        height: h,
        aspectRatio: `${w} / ${h}`,
      });
    };
    img.src = imageSrc;
  }, [imageSrc]);

  // Helper: compute nail geometry from center, width, length, and orientation
  const getDerivedPoints = useCallback((center, widthNorm, lengthNorm, angleDeg, imgW, imgH) => {
    const angleRad = (angleDeg * Math.PI) / 180;
    // Longitudinal vector along finger
    const ux = Math.cos(angleRad);
    const uy = Math.sin(angleRad);
    // Orthogonal normal vector
    const nx = -uy;
    const ny = ux;

    const halfL = lengthNorm / 2;
    const halfW = widthNorm / 2;

    const cPx = { x: center.x, y: center.y };

    return {
      cuticle: {
        x: Math.max(0.01, Math.min(0.99, cPx.x - ux * halfL)),
        y: Math.max(0.01, Math.min(0.99, cPx.y - uy * halfL)),
      },
      tip: {
        x: Math.max(0.01, Math.min(0.99, cPx.x + ux * halfL)),
        y: Math.max(0.01, Math.min(0.99, cPx.y + uy * halfL)),
      },
      left: {
        x: Math.max(0.01, Math.min(0.99, cPx.x - nx * halfW)),
        y: Math.max(0.01, Math.min(0.99, cPx.y - ny * halfW)),
      },
      right: {
        x: Math.max(0.01, Math.min(0.99, cPx.x + nx * halfW)),
        y: Math.max(0.01, Math.min(0.99, cPx.y + ny * halfW)),
      },
    };
  }, []);

  // Compute nail box metrics in normalized coordinates
  const getNailMetrics = useCallback((nail) => {
    const { cuticle, tip, left, right, center, orientationDeg } = nail;
    const cX = center ? center.x : (cuticle.x + tip.x) / 2;
    const cY = center ? center.y : (cuticle.y + tip.y) / 2;

    const vx = tip.x - cuticle.x;
    const vy = tip.y - cuticle.y;
    const lengthNorm = Math.hypot(vx, vy);

    const wx = right.x - left.x;
    const wy = right.y - left.y;
    const widthNorm = Math.hypot(wx, wy);

    const deg = orientationDeg !== undefined ? orientationDeg : (Math.atan2(vy, vx) * 180) / Math.PI;

    return {
      center: { x: cX, y: cY },
      lengthNorm,
      widthNorm,
      orientationDeg: deg,
    };
  }, []);

  // Update a single nail's property
  const updateNailProp = useCallback((fingerKey, updater) => {
    setNails((prev) => {
      return prev.map((nail) => {
        if (nail.finger !== fingerKey) return nail;
        const current = { ...nail };
        const updated = updater(current);
        return { ...current, ...updated };
      });
    });
  }, []);

  // Micro-adjustment handlers for toolbar sliders
  const handleMicroAdjust = (prop, delta) => {
    if (!selectedFinger) return;
    updateNailProp(selectedFinger, (nail) => {
      const metrics = getNailMetrics(nail);
      let { center, lengthNorm, widthNorm, orientationDeg } = metrics;

      if (prop === 'width') widthNorm = Math.max(0.015, Math.min(0.20, widthNorm + delta));
      if (prop === 'length') lengthNorm = Math.max(0.02, Math.min(0.30, lengthNorm + delta));
      if (prop === 'rotation') orientationDeg = ((orientationDeg + delta + 180) % 360) - 180;
      if (prop === 'x') center.x = Math.max(0.02, Math.min(0.98, center.x + delta));
      if (prop === 'y') center.y = Math.max(0.02, Math.min(0.98, center.y + delta));

      const derived = getDerivedPoints(
        center,
        widthNorm,
        lengthNorm,
        orientationDeg,
        imageMeta.width,
        imageMeta.height
      );

      return {
        ...derived,
        center,
        orientationDeg,
        isDetected: true,
      };
    });
  };

  // Drag interaction start
  const handleStartDrag = (e, fingerKey, type) => {
    e.stopPropagation();
    setSelectedFinger(fingerKey);
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    const nail = nails.find((n) => n.finger === fingerKey);
    if (!nail) return;

    setDragAction({
      fingerKey,
      type,
      startX: clientX,
      startY: clientY,
      startNail: JSON.parse(JSON.stringify(nail)),
    });
  };

  // Drag interaction move
  const handleWorkspaceMouseMove = (e) => {
    if (!dragAction || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    const dxNorm = (clientX - dragAction.startX) / rect.width;
    const dyNorm = (clientY - dragAction.startY) / rect.height;

    const startNail = dragAction.startNail;
    const metrics = getNailMetrics(startNail);

    updateNailProp(dragAction.fingerKey, () => {
      let center = { ...metrics.center };
      let widthNorm = metrics.widthNorm;
      let lengthNorm = metrics.lengthNorm;
      let orientationDeg = metrics.orientationDeg;

      if (dragAction.type === 'move') {
        // Translate entire nail plate
        center.x = Math.max(0.02, Math.min(0.98, metrics.center.x + dxNorm));
        center.y = Math.max(0.02, Math.min(0.98, metrics.center.y + dyNorm));
      } else if (dragAction.type === 'rotate') {
        // Rotate around center
        const currNormX = (clientX - rect.left) / rect.width;
        const currNormY = (clientY - rect.top) / rect.height;
        const angleRad = Math.atan2(currNormY - center.y, currNormX - center.x);
        orientationDeg = (angleRad * 180) / Math.PI;
      } else if (dragAction.type === 'resizeLength') {
        // Scale along longitudinal axis
        const currNormX = (clientX - rect.left) / rect.width;
        const currNormY = (clientY - rect.top) / rect.height;
        const distFromCenter = Math.hypot(currNormX - center.x, currNormY - center.y);
        lengthNorm = Math.max(0.02, Math.min(0.35, distFromCenter * 2));
      } else if (dragAction.type === 'resizeWidth') {
        // Scale along lateral axis
        const currNormX = (clientX - rect.left) / rect.width;
        const currNormY = (clientY - rect.top) / rect.height;
        const distFromCenter = Math.hypot(currNormX - center.x, currNormY - center.y);
        widthNorm = Math.max(0.015, Math.min(0.25, distFromCenter * 2));
      }

      const derived = getDerivedPoints(
        center,
        widthNorm,
        lengthNorm,
        orientationDeg,
        imageMeta.width,
        imageMeta.height
      );

      return {
        ...derived,
        center,
        orientationDeg,
        isDetected: true,
      };
    });
  };

  // Drag interaction end
  const handleWorkspaceMouseUp = () => {
    setDragAction(null);
  };

  // Reset single finger
  const handleResetSingle = (fingerKey) => {
    const orig = autoNailsRef.current?.find((n) => n.finger === fingerKey);
    if (!orig) return;
    setNails((prev) => prev.map((n) => (n.finger === fingerKey ? { ...orig } : n)));
  };

  // Reset all fingers
  const handleResetAll = () => {
    if (autoNailsRef.current && autoNailsRef.current.length > 0) {
      setNails(JSON.parse(JSON.stringify(autoNailsRef.current)));
    }
    if (onResetToAuto) onResetToAuto();
  };

  // Confirm alignment
  const handleConfirm = () => {
    if (onConfirmAlignment) {
      onConfirmAlignment(nails);
    }
  };

  const activeSelectedNail = nails.find((n) => n.finger === selectedFinger);
  const activeMetrics = activeSelectedNail ? getNailMetrics(activeSelectedNail) : null;

  return (
    <div className={`space-y-4 ${className}`}>
      {/* HEADER: Title & Finger Selector Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-white border border-[#F0E6E5] shadow-2xs">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#8E3A59]/10 flex items-center justify-center text-[#8E3A59]">
            <Sliders className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-[#2C272E] uppercase tracking-wider">
              Nail Alignment Workspace
            </h4>
            <p className="text-[11px] text-[#7A7279]">
              Drag and fine-tune each nail boundary directly over your photograph
            </p>
          </div>
        </div>

        {/* Finger Selection Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]">
          {['thumb', 'index', 'middle', 'ring', 'pinky'].map((fKey) => {
            const meta = FINGER_METADATA[fKey];
            const isSelected = selectedFinger === fKey;
            const nailExists = nails.some((n) => n.finger === fKey && n.isDetected !== false);

            return (
              <button
                key={fKey}
                onClick={() => setSelectedFinger(fKey)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-white text-[#2C272E] shadow-2xs font-semibold'
                    : 'text-[#7A7279] hover:text-[#2C272E]'
                }`}
                title={`Select ${meta.name}`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: meta.color }}
                />
                <span>{meta.name}</span>
                {!nailExists && (
                  <span className="text-[9px] text-amber-500 font-bold" title="Missing">•</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* MAIN INTERACTIVE WORKSPACE CONTAINER */}
      <div
        ref={containerRef}
        onMouseMove={handleWorkspaceMouseMove}
        onMouseUp={handleWorkspaceMouseUp}
        onTouchMove={handleWorkspaceMouseMove}
        onTouchEnd={handleWorkspaceMouseUp}
        style={{ aspectRatio: imageMeta.aspectRatio }}
        className="relative w-full max-h-[700px] mx-auto rounded-3xl overflow-hidden bg-[#FAF7F5] border border-[#F0E6E5] shadow-xs select-none touch-none flex items-center justify-center"
      >
        {/* Customer Uploaded Photograph Base */}
        <img
          src={imageSrc}
          alt="Uploaded Hand Photograph"
          className="w-full h-full object-contain pointer-events-none"
        />

        {/* 5-FINGER NAIL GUIDES OVERLAY */}
        <div className="absolute inset-0 pointer-events-auto">
          {nails.map((nail) => {
            if (nail.isDetected === false) return null;

            const meta = FINGER_METADATA[nail.finger] || FINGER_METADATA.middle;
            const isSelected = selectedFinger === nail.finger;
            const metrics = getNailMetrics(nail);

            const { center, widthNorm, lengthNorm, orientationDeg } = metrics;
            const rotDeg = orientationDeg + 90; // CSS rotation where 0deg is pointing straight up

            return (
              <div
                key={nail.finger}
                style={{
                  left: `${center.x * 100}%`,
                  top: `${center.y * 100}%`,
                  width: `${widthNorm * 100}%`,
                  height: `${lengthNorm * 100}%`,
                  transform: `translate(-50%, -50%) rotate(${rotDeg}deg)`,
                  borderColor: meta.color,
                }}
                className={`absolute rounded-xl border-2 transition-shadow cursor-move ${
                  isSelected
                    ? 'border-dashed ring-4 ring-white/70 shadow-lg z-30'
                    : 'opacity-85 hover:opacity-100 z-10'
                }`}
                style={{
                  left: `${center.x * 100}%`,
                  top: `${center.y * 100}%`,
                  width: `${widthNorm * 100}%`,
                  height: `${lengthNorm * 100}%`,
                  transform: `translate(-50%, -50%) rotate(${rotDeg}deg)`,
                  borderColor: meta.color,
                  backgroundColor: isSelected ? meta.lightBg : 'rgba(255, 255, 255, 0.08)',
                }}
                onMouseDown={(e) => handleStartDrag(e, nail.finger, 'move')}
                onTouchStart={(e) => handleStartDrag(e, nail.finger, 'move')}
              >
                {/* Finger Label Badge */}
                <div
                  className="absolute -top-6 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-md text-[9px] font-bold text-white shadow-sm pointer-events-none flex items-center gap-1 uppercase tracking-wider"
                  style={{ backgroundColor: meta.color }}
                >
                  <span>{meta.name}</span>
                </div>

                {/* Proximal Cuticle Arc (Red Pin/Indicator) */}
                <div
                  className="absolute bottom-0 left-0 right-0 h-1.5 rounded-b-md"
                  style={{ backgroundColor: meta.color }}
                  title="Cuticle Fold Base"
                />

                {/* Center Drag Handle */}
                <div
                  className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-2 shadow-md cursor-move flex items-center justify-center hover:scale-125 transition-transform"
                  style={{ borderColor: meta.color }}
                  title="Drag Nail Position"
                >
                  <Move className="w-2.5 h-2.5" style={{ color: meta.color }} />
                </div>

                {isSelected && (
                  <>
                    {/* Top Free-Edge Length Handle */}
                    <div
                      onMouseDown={(e) => handleStartDrag(e, nail.finger, 'resizeLength')}
                      onTouchStart={(e) => handleStartDrag(e, nail.finger, 'resizeLength')}
                      className="absolute -top-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 shadow-md cursor-ns-resize hover:scale-125 transition-transform z-40"
                      style={{ borderColor: meta.color }}
                      title="Resize Nail Length"
                    />

                    {/* Top Rotation Lever Handle */}
                    <div
                      onMouseDown={(e) => handleStartDrag(e, nail.finger, 'rotate')}
                      onTouchStart={(e) => handleStartDrag(e, nail.finger, 'rotate')}
                      className="absolute -top-7 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-white border-2 shadow-md cursor-grab active:cursor-grabbing hover:scale-110 transition-transform flex items-center justify-center z-40"
                      style={{ borderColor: meta.color }}
                      title="Rotate Nail Angle"
                    >
                      <RotateCw className="w-3 h-3 text-[#2C272E]" />
                    </div>

                    {/* Left Lateral Wall Width Handle */}
                    <div
                      onMouseDown={(e) => handleStartDrag(e, nail.finger, 'resizeWidth')}
                      onTouchStart={(e) => handleStartDrag(e, nail.finger, 'resizeWidth')}
                      className="absolute top-1/2 -left-2 -translate-y-1/2 w-3 h-3 rounded-full bg-white border-2 shadow-md cursor-ew-resize hover:scale-125 transition-transform z-40"
                      style={{ borderColor: meta.color }}
                      title="Resize Nail Width"
                    />

                    {/* Right Lateral Wall Width Handle */}
                    <div
                      onMouseDown={(e) => handleStartDrag(e, nail.finger, 'resizeWidth')}
                      onTouchStart={(e) => handleStartDrag(e, nail.finger, 'resizeWidth')}
                      className="absolute top-1/2 -right-2 -translate-y-1/2 w-3 h-3 rounded-full bg-white border-2 shadow-md cursor-ew-resize hover:scale-125 transition-transform z-40"
                      style={{ borderColor: meta.color }}
                      title="Resize Nail Width"
                    />
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Guidance Instruction Pill at Bottom */}
        <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-black/85 backdrop-blur-md text-white text-[11px] font-medium flex items-center gap-2 shadow-lg">
          <Info className="w-3.5 h-3.5 text-[#E8A0BF]" />
          <span>
            {selectedFinger
              ? `Selected ${FINGER_METADATA[selectedFinger].name}: Drag center to move, top pin to rotate, sides to resize`
              : 'Click any finger guide to adjust position and angle'}
          </span>
        </div>
      </div>

      {/* MICRO-TUNING TOOLBAR FOR SELECTED FINGER */}
      {selectedFinger && activeMetrics && (
        <div className="p-3.5 rounded-2xl bg-white border border-[#F0E6E5] shadow-xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#F0E6E5]">
            <div className="flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: FINGER_METADATA[selectedFinger].color }}
              />
              <span className="text-xs font-bold text-[#2C272E]">
                Fine-Tune {FINGER_METADATA[selectedFinger].name} Geometry
              </span>
            </div>

            <button
              onClick={() => handleResetSingle(selectedFinger)}
              className="text-[11px] font-medium text-[#7A7279] hover:text-[#8E3A59] flex items-center gap-1 cursor-pointer"
              title="Reset this finger to auto-detected position"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset {FINGER_METADATA[selectedFinger].name}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            {/* Width Adjustment */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[#7A7279]">
                <span>Width</span>
                <span>{Math.round(activeMetrics.widthNorm * 1000) / 10}%</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleMicroAdjust('width', -0.005)}
                  className="px-2 py-0.5 rounded bg-[#FAF7F5] border border-[#F0E6E5] hover:bg-[#F5ECE8] cursor-pointer"
                >
                  -
                </button>
                <input
                  type="range"
                  min="0.02"
                  max="0.20"
                  step="0.002"
                  value={activeMetrics.widthNorm}
                  onChange={(e) => handleMicroAdjust('width', parseFloat(e.target.value) - activeMetrics.widthNorm)}
                  className="w-full accent-[#8E3A59] h-1.5 bg-[#FAF7F5] rounded-lg cursor-pointer"
                />
                <button
                  onClick={() => handleMicroAdjust('width', 0.005)}
                  className="px-2 py-0.5 rounded bg-[#FAF7F5] border border-[#F0E6E5] hover:bg-[#F5ECE8] cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            {/* Length Adjustment */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[#7A7279]">
                <span>Length</span>
                <span>{Math.round(activeMetrics.lengthNorm * 1000) / 10}%</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleMicroAdjust('length', -0.008)}
                  className="px-2 py-0.5 rounded bg-[#FAF7F5] border border-[#F0E6E5] hover:bg-[#F5ECE8] cursor-pointer"
                >
                  -
                </button>
                <input
                  type="range"
                  min="0.03"
                  max="0.30"
                  step="0.004"
                  value={activeMetrics.lengthNorm}
                  onChange={(e) => handleMicroAdjust('length', parseFloat(e.target.value) - activeMetrics.lengthNorm)}
                  className="w-full accent-[#8E3A59] h-1.5 bg-[#FAF7F5] rounded-lg cursor-pointer"
                />
                <button
                  onClick={() => handleMicroAdjust('length', 0.008)}
                  className="px-2 py-0.5 rounded bg-[#FAF7F5] border border-[#F0E6E5] hover:bg-[#F5ECE8] cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            {/* Rotation Adjustment */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[#7A7279]">
                <span>Angle</span>
                <span>{Math.round(activeMetrics.orientationDeg)}°</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleMicroAdjust('rotation', -2)}
                  className="px-2 py-0.5 rounded bg-[#FAF7F5] border border-[#F0E6E5] hover:bg-[#F5ECE8] cursor-pointer"
                >
                  -2°
                </button>
                <input
                  type="range"
                  min="-180"
                  max="180"
                  step="1"
                  value={activeMetrics.orientationDeg}
                  onChange={(e) => handleMicroAdjust('rotation', parseFloat(e.target.value) - activeMetrics.orientationDeg)}
                  className="w-full accent-[#8E3A59] h-1.5 bg-[#FAF7F5] rounded-lg cursor-pointer"
                />
                <button
                  onClick={() => handleMicroAdjust('rotation', 2)}
                  className="px-2 py-0.5 rounded bg-[#FAF7F5] border border-[#F0E6E5] hover:bg-[#F5ECE8] cursor-pointer"
                >
                  +2°
                </button>
              </div>
            </div>

            {/* Position Nudge */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-[#7A7279]">
                <span>Nudge Position</span>
                <span className="text-[10px] text-[#A89FA4]">X, Y</span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <button
                  onClick={() => handleMicroAdjust('x', -0.004)}
                  className="px-2 py-0.5 rounded bg-[#FAF7F5] border border-[#F0E6E5] hover:bg-[#F5ECE8] cursor-pointer"
                  title="Nudge Left"
                >
                  ←
                </button>
                <button
                  onClick={() => handleMicroAdjust('x', 0.004)}
                  className="px-2 py-0.5 rounded bg-[#FAF7F5] border border-[#F0E6E5] hover:bg-[#F5ECE8] cursor-pointer"
                  title="Nudge Right"
                >
                  →
                </button>
                <button
                  onClick={() => handleMicroAdjust('y', -0.004)}
                  className="px-2 py-0.5 rounded bg-[#FAF7F5] border border-[#F0E6E5] hover:bg-[#F5ECE8] cursor-pointer"
                  title="Nudge Up"
                >
                  ↑
                </button>
                <button
                  onClick={() => handleMicroAdjust('y', 0.004)}
                  className="px-2 py-0.5 rounded bg-[#FAF7F5] border border-[#F0E6E5] hover:bg-[#F5ECE8] cursor-pointer"
                  title="Nudge Down"
                >
                  ↓
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FOOTER ACTION BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-white border border-[#F0E6E5] shadow-xs">
        <div className="flex items-center gap-2">
          <button
            onClick={handleResetAll}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#7A7279] hover:text-[#2C272E] bg-[#FAF7F5] border border-[#F0E6E5] hover:border-[#8E3A59] transition-all cursor-pointer"
            title="Reset all 5 guides to auto-detected positions"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset All</span>
          </button>

          {onReAnalyze && (
            <button
              onClick={onReAnalyze}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#7A7279] hover:text-[#8E3A59] bg-[#FAF7F5] border border-[#F0E6E5] transition-all cursor-pointer"
              title="Re-run AI hand analysis on this image"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Re-Detect</span>
            </button>
          )}
        </div>

        <button
          onClick={handleConfirm}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-[#8E3A59] hover:bg-[#742E48] shadow-sm transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
        >
          <Check className="w-4 h-4" />
          <span>Confirm Nail Alignment & Try On</span>
        </button>
      </div>
    </div>
  );
}
