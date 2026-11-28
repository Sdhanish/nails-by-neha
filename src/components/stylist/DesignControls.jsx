import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Palette,
  Layers,
  Scissors,
  Check,
  Undo2,
} from 'lucide-react';

export const SHAPES = ['Almond', 'Oval', 'Square', 'Coffin', 'Stiletto'];
export const LENGTHS = ['Short', 'Medium', 'Long'];
export const FINISHES = ['Glossy', 'Matte', 'Chrome', 'Glitter', 'Cat Eye', 'French Tip'];

// 10 Curated Luxury Swatches
export const PRESET_COLORS = [
  { name: 'Nude', hex: '#D8B4A6' },
  { name: 'Soft Pink', hex: '#F4C2C2' },
  { name: 'Milky White', hex: '#F5ECE8' },
  { name: 'Blush', hex: '#E8A0BF' },
  { name: 'Burgundy', hex: '#4A1521' },
  { name: 'Cherry Red', hex: '#5E0B15' },
  { name: 'Champagne', hex: '#E5D3B3' },
  { name: 'Rose Gold', hex: '#B76E79' },
  { name: 'Chocolate', hex: '#4A2E2B' },
  { name: 'Black', hex: '#1E1A1D' },
];

// 5 Ready-Made Atelier Presets
export const ATELIER_PRESETS = [
  {
    name: 'Everyday Nude',
    shape: 'Almond',
    length: 'Medium',
    finish: 'Glossy',
    color: '#D8B4A6',
    colorName: 'Nude',
  },
  {
    name: 'Soft French',
    shape: 'Oval',
    length: 'Medium',
    finish: 'French Tip',
    color: '#F5ECE8',
    colorName: 'Milky White',
  },
  {
    name: 'Bridal Elegance',
    shape: 'Almond',
    length: 'Medium',
    finish: 'Chrome',
    color: '#E5D3B3',
    colorName: 'Champagne',
  },
  {
    name: 'Cherry Red',
    shape: 'Square',
    length: 'Short',
    finish: 'Glossy',
    color: '#5E0B15',
    colorName: 'Cherry Red',
  },
  {
    name: 'Glazed Pink',
    shape: 'Coffin',
    length: 'Long',
    finish: 'Chrome',
    color: '#E8A0BF',
    colorName: 'Blush',
  },
];

/**
 * Universal Luxury Design Controls for AI Nail Stylist
 * Used across Customer Photo Try-On and Sample Hand Studio
 */
export default function DesignControls({
  activeShape = 'Almond',
  activeLength = 'Medium',
  activeColor = '#E8A0BF',
  activeFinish = 'Glossy',
  onShapeChange,
  onLengthChange,
  onColorChange,
  onFinishChange,
  onResetAll,
  className = '',
}) {
  const [customHex, setCustomHex] = useState(activeColor);
  const [activePresetName, setActivePresetName] = useState(null);

  useEffect(() => {
    setCustomHex(activeColor);
  }, [activeColor]);

  const handleSelectPreset = (preset) => {
    setActivePresetName(preset.name);
    onShapeChange?.(preset.shape);
    onLengthChange?.(preset.length);
    onColorChange?.(preset.color);
    onFinishChange?.(preset.finish);
    setCustomHex(preset.color);
  };

  const currentColorName =
    PRESET_COLORS.find((c) => c.hex.toLowerCase() === activeColor.toLowerCase())?.name ||
    'Custom';

  return (
    <div className={`bg-white rounded-3xl border border-[#F0E6E5] p-4 sm:p-5 space-y-3.5 shadow-xs ${className}`}>
      {/* Header with Active Summary Pill & Reset */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F0E6E5]">
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FAF7F5] border border-[#F0E6E5] text-[11px] font-medium text-[#2C272E]">
          <span
            className="w-2 h-2 rounded-full border border-black/10 shrink-0"
            style={{ backgroundColor: activeColor }}
          />
          <span className="font-semibold text-[#8E3A59]">{activeShape}</span>
          <span className="text-[#A89FA4]">•</span>
          <span>{activeLength}</span>
          <span className="text-[#A89FA4]">•</span>
          <span>{activeFinish}</span>
        </div>

        {onResetAll && (
          <button
            onClick={() => {
              setActivePresetName(null);
              onResetAll();
            }}
            className="flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#F0E6E5] text-[11px] text-[#7A7279] hover:text-[#8E3A59] hover:border-[#8E3A59] hover:bg-[#FAF7F5] transition-all cursor-pointer shadow-2xs"
            title="Reset to default design"
          >
            <Undo2 className="w-2.5 h-2.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Presets (5 Instant Styles) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-wider text-[#8E3A59] font-semibold flex items-center gap-1">
            <Sparkles className="w-2.5 h-2.5" /> Ready-Made Atelier Presets
          </span>
          <span className="text-[9px] text-[#A89FA4]">Instant 1-tap style</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {ATELIER_PRESETS.map((preset) => {
            const isSelected = activePresetName === preset.name;
            return (
              <button
                key={preset.name}
                onClick={() => handleSelectPreset(preset)}
                className={`flex flex-col text-left p-2 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-white border-[#8E3A59] shadow-xs ring-1 ring-[#8E3A59]/20'
                    : 'bg-[#FAF7F5]/80 border-[#F0E6E5] hover:border-[#E8A0BF] hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-[10px] font-serif font-medium text-[#2C272E] truncate">
                    {preset.name}
                  </span>
                  <span
                    className="w-2 h-2 rounded-full border border-black/10 shrink-0 ml-1"
                    style={{ backgroundColor: preset.color }}
                  />
                </div>
                <span className="text-[9px] text-[#7A7279]">
                  {preset.shape} • {preset.finish}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. Shape Selector */}
      <div className="space-y-1.5 pt-1.5 border-t border-[#F0E6E5]">
        <label className="text-[11px] font-semibold text-[#2C272E] flex items-center gap-1">
          <Scissors className="w-3 h-3 text-[#8E3A59]" />
          <span>Nail Shape</span>
        </label>
        <div className="grid grid-cols-5 gap-1.5">
          {SHAPES.map((shape) => (
            <button
              key={shape}
              onClick={() => {
                setActivePresetName(null);
                onShapeChange?.(shape);
              }}
              className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-all cursor-pointer text-center ${
                activeShape === shape
                  ? 'bg-[#2C272E] text-white shadow-xs font-semibold'
                  : 'bg-[#FAF7F5] border border-[#F0E6E5] text-[#2C272E] hover:border-[#8E3A59]'
              }`}
            >
              {shape}
            </button>
          ))}
        </div>
      </div>

      {/* 2. Length Selector */}
      <div className="space-y-1.5">
        <label className="text-[11px] font-semibold text-[#2C272E] flex items-center gap-1">
          <Layers className="w-3 h-3 text-[#8E3A59]" />
          <span>Nail Length</span>
        </label>
        <div className="grid grid-cols-3 gap-1.5">
          {LENGTHS.map((len) => (
            <button
              key={len}
              onClick={() => {
                setActivePresetName(null);
                onLengthChange?.(len);
              }}
              className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-all cursor-pointer text-center ${
                activeLength === len
                  ? 'bg-[#2C272E] text-white shadow-xs font-semibold'
                  : 'bg-[#FAF7F5] border border-[#F0E6E5] text-[#2C272E] hover:border-[#8E3A59]'
              }`}
            >
              {len}
            </button>
          ))}
        </div>
      </div>

      {/* 3. Finish Selector */}
      <div className="space-y-1.5">
        <label className="text-[11px] font-semibold text-[#2C272E] flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-[#8E3A59]" />
          <span>Nail Finish</span>
        </label>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {FINISHES.map((finish) => (
            <button
              key={finish}
              onClick={() => {
                setActivePresetName(null);
                onFinishChange?.(finish);
              }}
              className={`py-1.5 px-1 rounded-lg text-xs font-medium transition-all cursor-pointer text-center truncate ${
                activeFinish === finish
                  ? 'bg-[#8E3A59] text-white shadow-xs font-semibold'
                  : 'bg-[#FAF7F5] border border-[#F0E6E5] text-[#2C272E] hover:border-[#8E3A59]'
              }`}
            >
              {finish}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Curated Swatches + Custom Picker */}
      <div className="space-y-1.5 pt-1.5 border-t border-[#F0E6E5]">
        <div className="flex items-center justify-between text-[11px]">
          <label className="font-semibold text-[#2C272E] flex items-center gap-1">
            <Palette className="w-3 h-3 text-[#8E3A59]" />
            <span>Nail Colour</span>
          </label>
          <div className="flex items-center gap-1.5">
            <span className="font-medium text-[#8E3A59]">{currentColorName}</span>
            <span className="text-[#A89FA4] font-mono text-[10px]">{activeColor}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {PRESET_COLORS.map((col) => {
            const isSelected = activeColor.toLowerCase() === col.hex.toLowerCase();
            return (
              <button
                key={col.name}
                onClick={() => {
                  setActivePresetName(null);
                  onColorChange?.(col.hex);
                  setCustomHex(col.hex);
                }}
                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 transition-transform cursor-pointer relative ${
                  isSelected
                    ? 'scale-110 border-[#8E3A59] shadow-xs ring-2 ring-[#8E3A59]/20'
                    : 'border-[#F0E6E5] hover:scale-105'
                }`}
                style={{ backgroundColor: col.hex }}
                title={`${col.name} (${col.hex})`}
                aria-label={`Select ${col.name} colour`}
              >
                {isSelected && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <Check
                      className={`w-3 h-3 ${
                        col.hex === '#FFFFFF' || col.hex === '#F5ECE8'
                          ? 'text-[#2C272E]'
                          : 'text-white'
                      }`}
                    />
                  </span>
                )}
              </button>
            );
          })}

          {/* Custom Color Input Picker */}
          <div className="flex items-center gap-1.5 pl-1.5 border-l border-[#F0E6E5]">
            <label
              htmlFor="custom-nail-color"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 border-dashed border-[#8E3A59] flex items-center justify-center cursor-pointer hover:scale-105 transition-transform bg-[#FAF7F5]"
              title="Choose custom colour"
            >
              <Palette className="w-3 h-3 text-[#8E3A59]" />
              <input
                id="custom-nail-color"
                type="color"
                value={customHex}
                onChange={(e) => {
                  setActivePresetName(null);
                  setCustomHex(e.target.value);
                  onColorChange?.(e.target.value);
                }}
                className="sr-only"
              />
            </label>
            <span className="text-[10px] text-[#7A7279]">Custom</span>
          </div>
        </div>
      </div>
    </div>
  );
}
