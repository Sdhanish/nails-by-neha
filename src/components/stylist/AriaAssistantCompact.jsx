import React, { useState, useRef, useEffect } from 'react';
import { Send, Sparkles, RefreshCw, Check, X } from 'lucide-react';

const SUGGESTED_QUESTIONS = [
  'Wedding nail design? 💍',
  'Shape for short fingers? ✨',
  'Everyday minimalist nails? ☕',
  'Bold party look? 🎉',
];

export default function AriaAssistantCompact({
  currentDesign = { shape: 'Almond', length: 'Medium', color: 'Blush Rose', finish: 'Glossy' },
  onApplyDesign,
  onClose,
  className = '',
}) {
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: "Bonjour! I'm Aria, your virtual beauty stylist. Upload your hand photo for instant analysis, or ask me for personalized style tips below.",
      suggestedDesign: null,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [appliedMsgId, setAppliedMsgId] = useState(null);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isThinking]);

  const handleSendMessage = async (textToSend) => {
    const query = (textToSend || inputText).trim();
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
      const historyPayload = messages.slice(-4).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        text: m.text,
      }));

      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: query,
          history: historyPayload,
          context: { currentDesign },
        }),
      });

      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          id: `aria-${Date.now()}`,
          role: 'assistant',
          text: data.reply || "A medium almond shape with glossy glazed finish is a classic, flattering silhouette.",
          suggestedDesign: data.suggestedDesign || null,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `fb-${Date.now()}`,
          role: 'assistant',
          text: "For everyday elegance, soft oval or almond shapes in warm nude or blush are timeless.",
          suggestedDesign: {
            name: 'Soft Almond Glaze',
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

  const handleApply = (design, msgId) => {
    if (!design || !onApplyDesign) return;
    onApplyDesign(design);
    setAppliedMsgId(msgId);
    setTimeout(() => setAppliedMsgId(null), 2000);

    const studioEl = document.getElementById('customizer-3d-section');
    if (studioEl) {
      studioEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className={`flex flex-col bg-white rounded-3xl border border-[#F0E6E5] shadow-xs overflow-hidden h-full ${className}`}>
      {/* Compact Header with small avatar */}
      <div className="p-3.5 sm:p-4 bg-gradient-to-r from-[#FFF9F7] via-[#FAF7F5] to-[#F5ECE8] border-b border-[#F0E6E5] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="relative w-9 h-9 rounded-full overflow-hidden border border-[#E8A0BF]/50 shadow-2xs shrink-0 bg-[#F5ECE8]">
            <img
              src="/images/aria-stylist.png"
              alt="Aria"
              className="w-full h-full object-cover object-top"
              onError={(e) => { e.currentTarget.src = '/images/aria-stylist.jpg'; }}
            />
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="font-serif text-sm font-semibold text-[#2C272E]">Aria</h3>
              <span className="text-[10px] text-[#8E3A59] font-medium bg-[#E8A0BF]/15 px-1.5 py-0.5 rounded-full">
                Stylist
              </span>
            </div>
            <p className="text-[10px] text-[#7A7279]">Atelier Beauty Assistant</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            Online
          </span>
          {onClose && (
            <button
              onClick={onClose}
              className="p-1 rounded-full text-[#7A7279] hover:text-[#2C272E] hover:bg-white/80 transition-colors cursor-pointer"
              aria-label="Close Chat"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 text-xs">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                m.role === 'user'
                  ? 'bg-[#2C272E] text-white rounded-br-xs'
                  : 'bg-[#FAF7F5] text-[#2C272E] border border-[#F0E6E5] rounded-bl-xs'
              }`}
            >
              <p>{m.text}</p>

              {/* Design Suggestion Card */}
              {m.suggestedDesign && (
                <div className="mt-2.5 pt-2 border-t border-[#F0E6E5] space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#8E3A59]">
                    <span>{m.suggestedDesign.name}</span>
                    {m.suggestedDesign.colorHex && (
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/10 inline-block"
                        style={{ backgroundColor: m.suggestedDesign.colorHex }}
                      />
                    )}
                  </div>
                  <p className="text-[10px] text-[#7A7279]">
                    {m.suggestedDesign.shape} • {m.suggestedDesign.length} • {m.suggestedDesign.finish}
                  </p>
                  <button
                    onClick={() => handleApply(m.suggestedDesign, m.id)}
                    className="w-full mt-1 py-1 px-2 rounded-lg bg-white hover:bg-[#8E3A59] hover:text-white border border-[#E8A0BF]/40 text-[10px] font-semibold text-[#8E3A59] transition-all flex items-center justify-center gap-1 cursor-pointer shadow-2xs"
                  >
                    {appliedMsgId === m.id ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-500" />
                        <span>Applied!</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3 h-3" />
                        <span>Try on Hand</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
            <span className="text-[9px] text-[#A89FA4] mt-0.5 px-1">{m.timestamp}</span>
          </div>
        ))}

        {isThinking && (
          <div className="flex items-center gap-2 p-2 rounded-xl bg-[#FAF7F5] text-[#7A7279] text-[11px] w-fit">
            <RefreshCw className="w-3 h-3 animate-spin text-[#8E3A59]" />
            <span>Aria is thinking...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Quick Questions */}
      <div className="px-3.5 py-1.5 border-t border-[#F0E6E5] bg-[#FAF7F5]/50 overflow-x-auto no-scrollbar shrink-0">
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              onClick={() => handleSendMessage(q)}
              className="text-[10px] px-2 py-1 rounded-full bg-white border border-[#F0E6E5] text-[#7A7279] hover:text-[#8E3A59] hover:border-[#8E3A59] transition-colors shrink-0 cursor-pointer shadow-2xs"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Input Field */}
      <div className="p-3 border-t border-[#F0E6E5] bg-white shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Ask Aria for styling advice..."
            className="flex-1 text-xs px-3 py-2 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] text-[#2C272E] placeholder-[#A89FA4] focus:outline-none focus:border-[#8E3A59]"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || isThinking}
            className="p-2 rounded-xl bg-[#8E3A59] hover:bg-[#742E48] text-white disabled:opacity-40 transition-colors cursor-pointer shadow-2xs shrink-0"
            aria-label="Send message"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}
