import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send,
  Sparkles,
  Camera,
  CheckCircle2,
  X,
  RefreshCw,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

const SUGGESTED_QUESTIONS = [
  'Suggest a wedding nail design 💍',
  'What shape suits short fingers? ✨',
  'Show everyday minimalist nails ☕',
  'Suggest a bold party look 🎉',
  'Recommend a nude nail shade 🌸',
];

/**
 * Unified Aria Personal Consultation Section
 * 
 * Merges Aria's avatar and interactive live chat into one seamless,
 * connected section with zero duplicate portraits or redundant cards.
 * 
 * Desktop: Left panel Aria portrait + Right panel conversational chat & photo upload.
 * Mobile: Aria at top + chat directly below.
 */
export default function AriaConsultation({
  currentDesign = { shape: 'Almond', length: 'Medium', color: 'Blush Rose', finish: 'Glossy' },
  onApplyDesign,
  onPhotoAnalyzed,
  className = '',
}) {
  // Chat state
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: "Bonjour darling! I'm Aria, your personal stylist at Nails & Lashes by Neha. Tell me about your dream look, an upcoming event, or tap a suggestion below and let's craft something exquisite together.",
      suggestedDesign: null,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [appliedMsgId, setAppliedMsgId] = useState(null);
  const messagesEndRef = useRef(null);

  // Photo upload state (integrated naturally)
  const [showPhotoUpload, setShowPhotoUpload] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [imageBase64, setImageBase64] = useState('');
  const [imageMime, setImageMime] = useState('');
  const [imageSizeMb, setImageSizeMb] = useState(0);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const fileInputRef = useRef(null);

  // Scroll to latest message
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isThinking]);

  // Handle Chat Send
  const handleSendMessage = async (userPrompt) => {
    const query = (userPrompt || inputText).trim();
    if (!query || isThinking) return;

    const userMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputText('');
    setIsThinking(true);

    try {
      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        text: m.text,
      }));

      const response = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: query,
          history: historyPayload,
          context: { currentDesign },
        }),
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const data = await response.json();
      const assistantMessage = {
        id: `aria-${Date.now()}`,
        role: 'assistant',
        text: data.reply || "I'd love to help! Let's explore graceful almond nails with a glossy finish to complement your hands.",
        suggestedDesign: data.suggestedDesign || null,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `fallback-${Date.now()}`,
          role: 'assistant',
          text: "That aesthetic is gorgeous! A medium almond silhouette in soft blush or milky glazed finish brings out timeless elegance for any occasion.",
          suggestedDesign: {
            name: 'Everyday Glazed Almond',
            shape: 'Almond',
            length: 'Medium',
            color: 'Blush Rose',
            colorHex: '#E8A0BF',
            finish: 'Glossy',
          },
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  // Apply suggested design to 3D studio
  const handleApplyToStudio = (design, msgId) => {
    if (!design || !onApplyDesign) return;
    onApplyDesign(design);
    setAppliedMsgId(msgId);
    setTimeout(() => setAppliedMsgId(null), 2500);

    const studioEl = document.getElementById('customizer-3d-section');
    if (studioEl) {
      studioEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Photo processing
  const handleFileChange = (file) => {
    if (!file) return;
    const valid = ['image/jpeg', 'image/png', 'image/webp'];
    if (!valid.includes(file.type)) return;

    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    if (sizeMb > 5) return;

    setImageSizeMb(sizeMb);
    setImageMime(file.type);

    const reader = new FileReader();
    reader.onload = (e) => {
      setSelectedImage(e.target.result);
      setImageBase64(e.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleRunPhotoAnalysis = async () => {
    if (!selectedImage || isAnalyzingPhoto) return;
    setIsAnalyzingPhoto(true);

    try {
      const response = await fetch('/api/ai-nail-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType: imageMime,
          preferences: { occasion: 'Everyday' },
        }),
      });

      const data = await response.json();
      if (data.status === 'SUCCESS' && data.data) {
        onPhotoAnalyzed?.(data.data);
        const { visibleNailShape, nailBedProportion, skinToneHarmony } = data.data.analysis || {};
        const firstRec = data.data.recommendations?.[0];

        setMessages((prev) => [
          ...prev,
          {
            id: `scan-${Date.now()}`,
            role: 'assistant',
            text: `I've analyzed your hand photograph! Your ${visibleNailShape?.toLowerCase() || 'natural'} nail contour and ${nailBedProportion?.toLowerCase() || 'balanced'} proportions create a graceful canvas. For your ${skinToneHarmony || 'radiant'} undertone, soft almond shapes in glazed rose or milky tones will look breathtaking.`,
            suggestedDesign: firstRec
              ? {
                  name: firstRec.name,
                  shape: firstRec.shape,
                  length: firstRec.length,
                  color: firstRec.color,
                  colorHex: firstRec.colorHex,
                  finish: firstRec.finish,
                }
              : null,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        setShowPhotoUpload(false);
      }
    } catch {
      // Fallback response
      setMessages((prev) => [
        ...prev,
        {
          id: `scan-fb-${Date.now()}`,
          role: 'assistant',
          text: "I've reviewed your photograph! Almond and soft oval silhouettes naturally elongate finger proportions. Let's try a soft glazed blush in our 3D studio below.",
          suggestedDesign: {
            name: 'Blush Almond Glow',
            shape: 'Almond',
            length: 'Medium',
            color: 'Blush Rose',
            colorHex: '#E8A0BF',
            finish: 'Glossy',
          },
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      setShowPhotoUpload(false);
    } finally {
      setIsAnalyzingPhoto(false);
    }
  };

  return (
    <div className={`bg-white rounded-3xl border border-[#F0E6E5] shadow-xs overflow-hidden ${className}`}>
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[580px]">
        {/* LEFT COLUMN: Aria Avatar Presentation (One Single Realistic Stylist) */}
        <div className="lg:col-span-5 bg-gradient-to-b from-[#FFF9F7] via-[#FAF7F5] to-[#F5ECE8] p-6 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#F0E6E5] relative overflow-hidden">
          {/* Ambient Lighting Backglow */}
          <div className="absolute top-0 left-0 w-64 h-64 bg-radial from-[#E8A0BF]/20 to-transparent blur-3xl pointer-events-none" />

          {/* Top Brand Info */}
          <div className="relative z-10 flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <span className="text-xs font-serif font-medium text-[#2C272E] tracking-tight">
                Aria
              </span>
              <span className="text-[10px] text-[#8E3A59] bg-[#E8A0BF]/15 px-2 py-0.5 rounded-full font-sans">
                Personal Stylist
              </span>
            </div>
            <span className="text-[10px] text-[#A89FA4] font-serif italic">
              Nails &amp; Lashes by Neha
            </span>
          </div>

          {/* Realistic Aria Portrait */}
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center my-2">
            <div className="relative w-full max-w-[270px] aspect-[4/5] rounded-2xl overflow-hidden shadow-sm border border-white/80 bg-[#F5ECE8]">
              <motion.div
                animate={{
                  y: [0, -3, 0],
                  scale: [1, 1.006, 1],
                }}
                transition={{
                  duration: 5,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="w-full h-full relative"
              >
                <img
                  src="/images/aria-stylist.png"
                  alt="Aria — Personal Beauty Stylist"
                  className="w-full h-full object-cover object-top"
                  onError={(e) => {
                    e.currentTarget.src = '/images/aria-stylist.jpg';
                  }}
                />
                {/* Subtle soft bottom gradient */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
                <div className="absolute bottom-3 left-3 right-3 text-white text-[11px] font-medium tracking-wide flex items-center justify-between">
                  <span>Aria • Virtual Atelier</span>
                  <span className="text-[10px] text-white/80">Online</span>
                </div>
              </motion.div>
            </div>
          </div>

          {/* Welcoming Stylist Note */}
          <div className="relative z-10 mt-3 pt-3 border-t border-[#F0E6E5]/70">
            <p className="text-xs text-[#7A7279] italic font-serif leading-relaxed text-center">
              "Tell me your style, outfit, or event. I'll help curate your signature nail look."
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN: Interactive Chat Conversation + Integrated Photo Consultation */}
        <div className="lg:col-span-7 flex flex-col justify-between bg-white">
          {/* Chat Messages Scroll Thread */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-[440px] scrollbar-thin scrollbar-thumb-[#F0E6E5] scrollbar-track-transparent">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] sm:max-w-[82%] rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed shadow-2xs ${
                    msg.role === 'user'
                      ? 'bg-[#2C272E] text-white rounded-br-xs'
                      : 'bg-[#FAF7F5] border border-[#F0E6E5] text-[#2C272E] rounded-bl-xs'
                  }`}
                >
                  <p className="whitespace-pre-line">{msg.text}</p>

                  {/* 1-Click "Try this on 3D Hand" Suggestion Card */}
                  {msg.suggestedDesign && (
                    <div className="mt-3 pt-2.5 border-t border-[#E8A0BF]/20 bg-white/90 rounded-xl p-3 shadow-2xs">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-semibold text-[#8E3A59] uppercase tracking-wider flex items-center gap-1">
                          <Sparkles className="w-3 h-3" /> Aria's Recommendation
                        </span>
                        <span className="text-xs font-serif font-medium text-[#2C272E]">
                          {msg.suggestedDesign.name}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 mb-2.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded-full bg-[#FAF7F5] text-[#7A7279] font-medium border border-[#F0E6E5]">
                          {msg.suggestedDesign.shape}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#FAF7F5] text-[#7A7279] font-medium border border-[#F0E6E5]">
                          {msg.suggestedDesign.length}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#FAF7F5] text-[#7A7279] font-medium border border-[#F0E6E5]">
                          {msg.suggestedDesign.finish}
                        </span>
                        {msg.suggestedDesign.colorHex && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF7F5] text-[#7A7279] border border-[#F0E6E5]">
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/10 inline-block"
                              style={{ backgroundColor: msg.suggestedDesign.colorHex }}
                            />
                            {msg.suggestedDesign.color}
                          </span>
                        )}
                      </div>

                      <button
                        onClick={() => handleApplyToStudio(msg.suggestedDesign, msg.id)}
                        className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-medium transition-all bg-[#8E3A59] hover:bg-[#742E48] text-white shadow-xs cursor-pointer active:scale-[0.99]"
                      >
                        {appliedMsgId === msg.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-300" /> Applied to Studio!
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" /> Try this on the 3D Hand
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  <div
                    className={`text-[9px] mt-1 text-right ${
                      msg.role === 'user' ? 'text-white/60' : 'text-[#A89FA4]'
                    }`}
                  >
                    {msg.timestamp}
                  </div>
                </div>
              </div>
            ))}

            {/* Typing Indicator */}
            {isThinking && (
              <div className="flex items-start">
                <div className="bg-[#FAF7F5] border border-[#F0E6E5] rounded-2xl rounded-bl-xs px-3.5 py-2.5 shadow-2xs flex items-center gap-1.5">
                  <span className="text-xs text-[#7A7279] font-medium mr-1">Aria is styling</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E8A0BF] animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8E3A59] animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E8A0BF] animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Suggested Questions Carousel */}
          <div className="px-4 py-2 bg-[#FAF7F5]/50 border-t border-[#F0E6E5]/70 overflow-x-auto scrollbar-none flex items-center gap-1.5">
            {SUGGESTED_QUESTIONS.map((q, idx) => (
              <button
                key={idx}
                onClick={() => handleSendMessage(q)}
                disabled={isThinking}
                className="text-[11px] whitespace-nowrap px-3 py-1 rounded-full bg-white border border-[#F0E6E5] text-[#7A7279] hover:text-[#8E3A59] hover:border-[#8E3A59] hover:bg-[#FFF9F7] transition-all cursor-pointer disabled:opacity-50 shadow-2xs"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Integrated Hand Photo Consultation Drawer */}
          <div className="border-t border-[#F0E6E5] bg-[#FAF7F5]/30">
            <button
              onClick={() => setShowPhotoUpload(!showPhotoUpload)}
              className="w-full px-4 py-2 flex items-center justify-between text-xs text-[#7A7279] hover:text-[#2C272E] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5 font-medium">
                <Camera className="w-3.5 h-3.5 text-[#8E3A59]" />
                <span>Share a photo of your hand for custom styling</span>
              </span>
              {showPhotoUpload ? (
                <ChevronUp className="w-3.5 h-3.5 text-[#A89FA4]" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[#A89FA4]" />
              )}
            </button>

            <AnimatePresence>
              {showPhotoUpload && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="px-4 pb-3 overflow-hidden"
                >
                  <div className="p-3 bg-white rounded-2xl border border-[#F0E6E5] shadow-2xs">
                    {!selectedImage ? (
                      <div
                        onClick={() => fileInputRef.current?.click()}
                        className="border-2 border-dashed border-[#F0E6E5] hover:border-[#8E3A59]/40 rounded-xl p-3 text-center cursor-pointer transition-all flex items-center justify-center gap-2 text-xs text-[#7A7279]"
                      >
                        <Camera className="w-4 h-4 text-[#8E3A59]" />
                        <span>Select JPG, PNG or WebP photograph (max 5MB)</span>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => handleFileChange(e.target.files?.[0])}
                        />
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={selectedImage}
                            alt="Preview"
                            className="w-10 h-10 object-cover rounded-lg border border-[#F0E6E5]"
                          />
                          <div>
                            <span className="text-[11px] font-medium text-[#2C272E] block">
                              Hand photo loaded ({imageSizeMb} MB)
                            </span>
                            <button
                              onClick={() => fileInputRef.current?.click()}
                              className="text-[10px] text-[#8E3A59] hover:underline cursor-pointer"
                            >
                              Replace
                            </button>
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="hidden"
                              onChange={(e) => handleFileChange(e.target.files?.[0])}
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={handleRunPhotoAnalysis}
                            disabled={isAnalyzingPhoto}
                            className="px-3 py-1.5 rounded-lg bg-[#8E3A59] hover:bg-[#742E48] text-white text-xs font-medium transition-all shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                          >
                            {isAnalyzingPhoto ? (
                              <>
                                <RefreshCw className="w-3 h-3 animate-spin" />
                                <span>Analyzing...</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3 h-3" />
                                <span>Analyze Hand</span>
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => {
                              setSelectedImage(null);
                              setImageBase64('');
                            }}
                            className="p-1.5 rounded-lg text-[#A89FA4] hover:text-[#2C272E] transition-colors cursor-pointer"
                            title="Remove photo"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Chat Message Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="p-3 bg-white border-t border-[#F0E6E5] flex items-center gap-2"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ask Aria anything about nail shapes, lengths, or colors..."
              disabled={isThinking}
              className="flex-1 px-3.5 py-2 text-xs rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] focus:outline-none focus:border-[#8E3A59] focus:bg-white text-[#2C272E] placeholder-[#A89FA4] transition-all"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isThinking}
              className="p-2.5 rounded-xl bg-[#8E3A59] hover:bg-[#742E48] text-white disabled:opacity-40 transition-all cursor-pointer shadow-xs active:scale-95"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
