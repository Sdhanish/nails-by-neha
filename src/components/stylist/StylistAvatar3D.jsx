import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Heart, MessageSquare, Volume2, ShieldCheck, Star } from 'lucide-react';

/**
 * Aria — Luxury Virtual Beauty Consultant
 * 
 * Replaces the procedural mannequin with an ultra-realistic,
 * high-fashion editorial portrait presentation featuring:
 * - Subtle ambient breathing & natural micro-motion
 * - Mouse-driven gentle parallax gaze tracking
 * - Natural eye sparkle shimmer
 * - Real-time stylist dialogue bubbles based on consultation stage
 * - Elegant luxury salon aesthetic in Neha atelier blush & gold
 */
export default function StylistAvatar3D({
  status = 'welcome', // 'welcome' | 'ready_to_upload' | 'uploaded' | 'analyzing' | 'complete' | 'customizing'
  customMessage = '',
  className = '',
  onPromptSelect = null,
}) {
  const [mouseOffset, setMouseOffset] = useState({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState(false);

  // Scripted contextual stylist dialogues
  const DIALOGUES = {
    welcome: "Hello darling! I'm Aria, your atelier stylist. Let's find nails that capture your signature beauty.",
    ready_to_upload: "A photograph of your hand helps me tailor silhouettes to your nail-bed & finger proportions.",
    uploaded: "Exquisite photograph! I'm examining your proportions to curate complementary shapes and finishes.",
    analyzing: "Curating bespoke silhouettes and luxury shades that enhance your natural undertones...",
    complete: "Your bespoke nail curation is ready below! Try any look directly on our interactive 3D hand.",
    customizing: "Experiment freely with length, silhouette, and finishes on the 3D hand below.",
  };

  const activeQuote = customMessage || DIALOGUES[status] || DIALOGUES.welcome;

  // Gentle parallax calculation
  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setMouseOffset({ x: x * 8, y: y * 8 });
  };

  const handleMouseLeave = () => {
    setMouseOffset({ x: 0, y: 0 });
    setIsHovered(false);
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={handleMouseLeave}
      className={`relative rounded-3xl bg-gradient-to-b from-[#FFF9F7] via-[#FAF7F5] to-[#F5ECE8] border border-[#F0E6E5] p-5 sm:p-6 shadow-sm overflow-hidden ${className}`}
    >
      {/* Soft Ambient Studio Lighting Glow */}
      <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-radial from-[#E8A0BF]/25 to-transparent blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-radial from-[#F5ECE8]/40 to-transparent blur-3xl pointer-events-none" />

      {/* Top Header / Status Bar */}
      <div className="relative z-10 flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
          </span>
          <div>
            <h2 className="font-serif text-lg font-medium text-[#2C272E] tracking-tight flex items-center gap-1.5">
              Aria
              <span className="text-[11px] font-sans font-normal text-[#8E3A59] bg-[#E8A0BF]/15 px-2 py-0.5 rounded-full">
                Lead Stylist
              </span>
            </h2>
            <p className="text-[11px] text-[#7A7279]">Nails & Lashes by Neha Atelier</p>
          </div>
        </div>

        <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/80 border border-[#F0E6E5] text-[11px] text-[#8E3A59] font-medium shadow-2xs">
          <Sparkles className="w-3 h-3 text-[#8E3A59]" />
          <span>Interactive</span>
        </div>
      </div>

      {/* Main Avatar Presentation Card */}
      <div className="relative z-10 flex flex-col items-center">
        {/* Animated Portrait Container */}
        <div className="relative w-full max-w-[280px] aspect-[4/5] rounded-2xl overflow-hidden shadow-md border-2 border-white bg-gradient-to-b from-[#F5ECE8] to-[#EBDCD7]">
          {/* Subtle Breathing & Float Motion */}
          <motion.div
            animate={{
              y: [0, -4, 0],
              scale: [1, 1.008, 1],
            }}
            transition={{
              duration: 4.5,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            style={{
              transform: `translate3d(${mouseOffset.x}px, ${mouseOffset.y}px, 0)`,
              transition: 'transform 0.15s ease-out',
            }}
            className="w-full h-full relative"
          >
            <img
              src="/images/aria-stylist.png"
              alt="Aria — Atelier AI Stylist"
              className="w-full h-full object-cover object-top filter brightness-[1.02] contrast-[1.02]"
              onError={(e) => {
                // If png fails, fallback to jpg
                e.currentTarget.src = '/images/aria-stylist.jpg';
              }}
            />

            {/* Subtle Eye-Sparkle Glint Effect */}
            <motion.div
              animate={{
                opacity: [0, 0.4, 0],
                x: [-20, 40],
              }}
              transition={{
                duration: 6,
                repeat: Infinity,
                repeatDelay: 3,
                ease: 'easeInOut',
              }}
              className="absolute top-[28%] left-[45%] w-6 h-6 rounded-full bg-white blur-xs pointer-events-none"
            />

            {/* Soft Ambient Rim Gradient Overlay */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />

            {/* Bottom Caption Pill inside the image */}
            <div className="absolute bottom-3 left-3 right-3 px-3 py-1.5 rounded-xl bg-black/40 backdrop-blur-md border border-white/20 text-white flex items-center justify-between">
              <span className="text-[11px] font-medium tracking-wide">Aria • Virtual Atelier</span>
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                <span className="text-[10px] text-white/80">Active</span>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Aria's Conversational Thought Bubble */}
        <motion.div
          key={activeQuote}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="w-full mt-4 p-3.5 rounded-2xl bg-white border border-[#F0E6E5] shadow-xs relative"
        >
          {/* Speech triangle pointing up to avatar */}
          <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-white border-t border-l border-[#F0E6E5] rotate-45" />

          <div className="relative z-10 flex items-start gap-2.5">
            <div className="p-1.5 rounded-full bg-[#FAF7F5] text-[#8E3A59] mt-0.5 shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div>
              <p className="text-xs text-[#2C272E] leading-relaxed italic font-serif">
                "{activeQuote}"
              </p>
              <p className="text-[10px] text-[#A89FA4] font-sans mt-1">
                Ask questions or request specific looks in the chat →
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
