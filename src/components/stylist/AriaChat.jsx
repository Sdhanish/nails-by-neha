import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send,
  Sparkles,
  Bot,
  User,
  Check,
  ArrowDown,
  Layers,
  Palette,
  CheckCircle2,
} from 'lucide-react';

const DEFAULT_SUGGESTIONS = [
  'Recommend a design for a wedding 💍',
  'What nail shape suits short fingers? ✨',
  'Show me everyday minimalist nails ☕',
  'I want something bold for a party 🎉',
  'Match nails to my skin tone 🌸',
];

export default function AriaChat({
  currentDesign = { shape: 'Almond', length: 'Medium', color: 'Blush Rose', finish: 'Glossy' },
  analysisResult = null,
  onApplyDesign,
  className = '',
}) {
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
  const [appliedDesignId, setAppliedDesignId] = useState(null);
  const messagesEndRef = useRef(null);

  // Auto-scroll to bottom of messages
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isThinking]);

  // If new analysis result arrives, Aria comments warmly
  useEffect(() => {
    if (analysisResult?.analysis) {
      const { visibleNailShape, nailBedProportion, skinToneHarmony } = analysisResult.analysis;
      const scanMessage = {
        id: `scan-${Date.now()}`,
        role: 'assistant',
        text: `I've inspected your hand photograph! Your ${visibleNailShape?.toLowerCase() || 'natural'} nail shape and ${nailBedProportion?.toLowerCase() || 'balanced'} proportions create a lovely canvas. For your ${skinToneHarmony || 'radiant'} tone, soft glazed blush tones or gentle almond contours will look breathtaking.`,
        suggestedDesign: analysisResult.recommendations?.[0]
          ? {
              name: analysisResult.recommendations[0].name,
              shape: analysisResult.recommendations[0].shape,
              length: analysisResult.recommendations[0].length,
              color: analysisResult.recommendations[0].color,
              colorHex: analysisResult.recommendations[0].colorHex,
              finish: analysisResult.recommendations[0].finish,
            }
          : null,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, scanMessage]);
    }
  }, [analysisResult]);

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
      // Build conversation history payload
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
          context: {
            currentDesign,
            analysisResult,
          },
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const assistantMessage = {
        id: `aria-${Date.now()}`,
        role: 'assistant',
        text: data.reply || "I'd love to help! Let's try soft almond nails with a glossy nude finish to complement your hands.",
        suggestedDesign: data.suggestedDesign || null,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch {
      // Graceful fallback response
      setMessages((prev) => [
        ...prev,
        {
          id: `fallback-${Date.now()}`,
          role: 'assistant',
          text: "That look is stunning! A medium almond shape in a soft blush or milky glazed finish brings out timeless elegance for any occasion.",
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

  const handleApplyToStudio = (design, msgId) => {
    if (!design || !onApplyDesign) return;
    onApplyDesign(design);
    setAppliedDesignId(msgId);
    setTimeout(() => setAppliedDesignId(null), 3000);

    // Smoothly scroll to 3D studio
    const studioEl = document.getElementById('customizer-3d-section');
    if (studioEl) {
      studioEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className={`flex flex-col h-[520px] bg-white rounded-2xl border border-[#F0E6E5] shadow-sm overflow-hidden ${className}`}>
      {/* Chat Header */}
      <div className="px-5 py-3.5 bg-gradient-to-r from-[#FAF7F5] via-[#FFF9F7] to-[#FAF7F5] border-b border-[#F0E6E5] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="w-9 h-9 rounded-full bg-[#F5ECE8] border border-[#E8A0BF]/40 overflow-hidden flex items-center justify-center shadow-xs">
              <img
                src="/images/aria-stylist.png"
                alt="Aria"
                className="w-full h-full object-cover object-top"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  e.currentTarget.parentElement.innerHTML = '<span class="text-xs font-serif font-semibold text-[#8E3A59]">A</span>';
                }}
              />
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white ring-1 ring-emerald-200"></span>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="font-serif font-medium text-sm text-[#2C272E]">Aria Chat Stylist</h3>
              <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-[#E8A0BF]/15 text-[#8E3A59] font-medium">
                AI Powered
              </span>
            </div>
            <p className="text-[11px] text-[#7A7279]">Always ready to recommend signature sets</p>
          </div>
        </div>

        <div className="text-[11px] text-[#A89FA4] hidden sm:block">
          Neha Atelier Studio
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 scrollbar-thin scrollbar-thumb-[#F0E6E5] scrollbar-track-transparent">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed shadow-2xs ${
                msg.role === 'user'
                  ? 'bg-[#2C272E] text-white rounded-br-xs'
                  : 'bg-[#FAF7F5] border border-[#F0E6E5] text-[#2C272E] rounded-bl-xs'
              }`}
            >
              <p className="whitespace-pre-line">{msg.text}</p>

              {/* Suggested Design Action Card */}
              {msg.suggestedDesign && (
                <div className="mt-3 pt-2.5 border-t border-[#E8A0BF]/20 bg-white/80 rounded-xl p-3 shadow-2xs">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold text-[#8E3A59] uppercase tracking-wider flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> Aria's Suggestion
                    </span>
                    <span className="text-[11px] font-medium text-[#2C272E]">
                      {msg.suggestedDesign.name}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 mb-2.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded-full bg-[#F5ECE8] text-[#7A7279] font-medium">
                      {msg.suggestedDesign.shape}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#F5ECE8] text-[#7A7279] font-medium">
                      {msg.suggestedDesign.length}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#F5ECE8] text-[#7A7279] font-medium">
                      {msg.suggestedDesign.finish}
                    </span>
                    {msg.suggestedDesign.colorHex && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F5ECE8] text-[#7A7279]">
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
                    {appliedDesignId === msg.id ? (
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

        {/* Aria Typing Indicator */}
        {isThinking && (
          <div className="flex items-start gap-2">
            <div className="bg-[#FAF7F5] border border-[#F0E6E5] rounded-2xl rounded-bl-xs px-4 py-3 shadow-2xs flex items-center gap-1.5">
              <span className="text-xs text-[#7A7279] font-medium mr-1">Aria is styling</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#E8A0BF] animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-[#8E3A59] animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-[#E8A0BF] animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggestion Chips */}
      <div className="px-4 py-2 bg-[#FAF7F5]/60 border-t border-[#F0E6E5]/70 overflow-x-auto scrollbar-none flex items-center gap-1.5">
        {DEFAULT_SUGGESTIONS.map((chip, idx) => (
          <button
            key={idx}
            onClick={() => handleSendMessage(chip)}
            disabled={isThinking}
            className="text-[11px] whitespace-nowrap px-3 py-1 rounded-full bg-white border border-[#E8A0BF]/30 text-[#7A7279] hover:text-[#8E3A59] hover:border-[#8E3A59] hover:bg-[#FFF9F7] transition-all cursor-pointer disabled:opacity-50 shadow-2xs"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Chat Input Bar */}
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
          placeholder="Ask Aria anything about your nails, shapes, or colors..."
          disabled={isThinking}
          className="flex-1 px-3.5 py-2 text-xs rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] focus:outline-none focus:border-[#8E3A59] focus:bg-white text-[#2C272E] placeholder-[#A89FA4] transition-all"
        />
        <button
          type="submit"
          disabled={!inputText.trim() || isThinking}
          className="p-2.5 rounded-xl bg-[#8E3A59] hover:bg-[#742E48] text-white disabled:opacity-40 transition-all cursor-pointer shadow-xs active:scale-95"
          aria-label="Send message to Aria"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
