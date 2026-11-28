import React from 'react';

/**
 * HandGuideOverlay
 * 
 * Semi-transparent reference hand positioning guide containing:
 * - Palm outline & wrist base
 * - Five individual finger contours with anatomical thumb abduction
 * - Fingertip guidance arcs
 * - Natural finger spacing
 * - Subtle nail bed position markers (Thumb, Index, Middle, Ring, Pinky)
 * 
 * Features dual-stroke vector rendering (soft light ambient halo + crisp rose contour)
 * ensuring outstanding visibility across all skin tones and background environments.
 */
export default function HandGuideOverlay({
  className = '',
  showNailMarkers = true,
  showFingertipArcs = true,
  opacity = 0.85,
  accentColor = '#8E3A59',
}) {
  return (
    <div
      className={`absolute inset-0 pointer-events-none select-none flex items-center justify-center ${className}`}
      style={{ opacity }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 400 500"
        className="w-full h-full max-h-full max-w-full drop-shadow-[0_2px_8px_rgba(0,0,0,0.18)]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* Subtle luminous halo for high contrast on dark or busy backgrounds */}
          <filter id="handGuideHalo" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="0" stdDeviation="2.5" floodColor="#FFFFFF" floodOpacity="0.9" />
          </filter>

          {/* Gentle gradient for nail markers */}
          <linearGradient id="nailMarkerGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#8E3A59" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#8E3A59" stopOpacity="0.15" />
          </linearGradient>

          {/* Cuticle crescent highlight */}
          <linearGradient id="cuticleGrad" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* =========================================================
            LAYER 1: WHITE HALO UNDERLAY (GUARANTEES HIGH VISIBILITY)
           ========================================================= */}
        <g stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.85">
          {/* Hand Outer Silhouette with 5 Fingers */}
          <path d="
            M 160 480
            C 155 450, 140 420, 128 385
            C 114 345, 90 320, 68 280
            C 58 262, 70 248, 86 254
            L 118 282
            C 126 290, 134 294, 140 280
            L 142 165
            C 143 142, 163 142, 164 165
            L 166 235
            C 167 245, 175 245, 177 235
            L 190 128
            C 191 106, 211 106, 212 128
            L 213 235
            C 214 245, 222 245, 224 235
            L 238 152
            C 239 130, 259 130, 260 152
            L 261 250
            C 262 260, 270 260, 272 250
            L 282 208
            C 283 190, 301 190, 302 208
            L 300 315
            C 298 375, 275 435, 248 480
          " />
        </g>

        {/* =========================================================
            LAYER 2: MAIN HAND SILHOUETTE (ELEGANT ROSE CONTOUR)
           ========================================================= */}
        <g stroke={accentColor} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {/* Main Hand Outer Path */}
          <path
            d="
              M 160 480
              C 155 450, 140 420, 128 385
              C 114 345, 90 320, 68 280
              C 58 262, 70 248, 86 254
              L 118 282
              C 126 290, 134 294, 140 280
              L 142 165
              C 143 142, 163 142, 164 165
              L 166 235
              C 167 245, 175 245, 177 235
              L 190 128
              C 191 106, 211 106, 212 128
              L 213 235
              C 214 245, 222 245, 224 235
              L 238 152
              C 239 130, 259 130, 260 152
              L 261 250
              C 262 260, 270 260, 272 250
              L 282 208
              C 283 190, 301 190, 302 208
              L 300 315
              C 298 375, 275 435, 248 480
            "
            strokeDasharray="5 3.5"
          />

          {/* Wrist Base Closure Arch */}
          <path
            d="M 160 480 C 185 490, 222 490, 248 480"
            strokeDasharray="2 2"
            opacity="0.65"
          />

          {/* Subtle Thenar & Metacarpal Crease Guidelines */}
          <path
            d="M 130 380 C 145 390, 175 395, 205 385"
            strokeDasharray="3 4"
            opacity="0.4"
          />
          <path
            d="M 145 285 C 175 295, 230 295, 270 280"
            strokeDasharray="3 4"
            opacity="0.35"
          />
        </g>

        {/* =========================================================
            LAYER 3: FINGERTIP GUIDANCE ARCS (COMFORTABLE APEX LIMITS)
           ========================================================= */}
        {showFingertipArcs && (
          <g stroke={accentColor} strokeWidth="1.2" opacity="0.6">
            {/* Thumb fingertip arc */}
            <path d="M 62 260 C 68 248, 86 248, 92 260" strokeDasharray="2 2" />
            {/* Index fingertip arc */}
            <path d="M 140 155 C 148 142, 158 142, 166 155" strokeDasharray="2 2" />
            {/* Middle fingertip arc */}
            <path d="M 188 118 C 196 105, 206 105, 214 118" strokeDasharray="2 2" />
            {/* Ring fingertip arc */}
            <path d="M 236 142 C 244 129, 254 129, 262 142" strokeDasharray="2 2" />
            {/* Pinky fingertip arc */}
            <path d="M 280 198 C 288 186, 296 186, 304 198" strokeDasharray="2 2" />
          </g>
        )}

        {/* =========================================================
            LAYER 4: SUBTLE NAIL-POSITION MARKERS (ANATOMICAL ORIENTATION)
           ========================================================= */}
        {showNailMarkers && (
          <g>
            {/* 1. Thumb Nail Bed Marker */}
            <g transform="translate(76, 262) rotate(-32)">
              <rect
                x="-8"
                y="-13"
                width="16"
                height="22"
                rx="6"
                fill="url(#nailMarkerGrad)"
                stroke={accentColor}
                strokeWidth="1.4"
              />
              <path d="M -6 -1 C -4 4, 4 4, 6 -1" stroke="#FFFFFF" strokeWidth="1.0" opacity="0.75" />
            </g>

            {/* 2. Index Nail Bed Marker */}
            <g transform="translate(153, 168) rotate(-2)">
              <rect
                x="-7"
                y="-12"
                width="14"
                height="22"
                rx="6"
                fill="url(#nailMarkerGrad)"
                stroke={accentColor}
                strokeWidth="1.4"
              />
              <path d="M -5 0 C -3 4, 3 4, 5 0" stroke="#FFFFFF" strokeWidth="1.0" opacity="0.75" />
            </g>

            {/* 3. Middle Nail Bed Marker */}
            <g transform="translate(201, 132) rotate(1)">
              <rect
                x="-7.5"
                y="-13"
                width="15"
                height="24"
                rx="6.5"
                fill="url(#nailMarkerGrad)"
                stroke={accentColor}
                strokeWidth="1.4"
              />
              <path d="M -5.5 0 C -3.5 4, 3.5 4, 5.5 0" stroke="#FFFFFF" strokeWidth="1.0" opacity="0.75" />
            </g>

            {/* 4. Ring Nail Bed Marker */}
            <g transform="translate(249, 155) rotate(4)">
              <rect
                x="-7"
                y="-12"
                width="14"
                height="22"
                rx="6"
                fill="url(#nailMarkerGrad)"
                stroke={accentColor}
                strokeWidth="1.4"
              />
              <path d="M -5 0 C -3 4, 3 4, 5 0" stroke="#FFFFFF" strokeWidth="1.0" opacity="0.75" />
            </g>

            {/* 5. Pinky Nail Bed Marker */}
            <g transform="translate(292, 210) rotate(8)">
              <rect
                x="-6"
                y="-10"
                width="12"
                height="19"
                rx="5"
                fill="url(#nailMarkerGrad)"
                stroke={accentColor}
                strokeWidth="1.4"
              />
              <path d="M -4 0 C -2 3.5, 2 3.5, 4 0" stroke="#FFFFFF" strokeWidth="1.0" opacity="0.75" />
            </g>
          </g>
        )}

        {/* Center Palm Alignment Crosshair */}
        <g stroke={accentColor} strokeWidth="1.2" opacity="0.45">
          <circle cx="202" cy="320" r="14" fill="none" strokeDasharray="2 2" />
          <line x1="202" y1="300" x2="202" y2="340" />
          <line x1="182" y1="320" x2="222" y2="320" />
          <circle cx="202" cy="320" r="2.5" fill={accentColor} />
        </g>
      </svg>
    </div>
  );
}
