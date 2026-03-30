'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
  scenePreview?: ScenePreview;
  timestamp: number;
}

interface ScenePreview {
  label: string;
  gradient: string;
  environmentId?: string;
  propsUsed?: string[];
  timeOfDay?: number;
}

type CopilotStatus = 'idle' | 'thinking' | 'generating' | 'ready';

interface AISceneCopilotProps {
  isOpen: boolean;
  onToggle: () => void;
  onApplyScene?: (preview: ScenePreview) => void;
  onSendMessage?: (message: string) => void;
}

/* ------------------------------------------------------------------ */
/*  Suggested Prompts                                                  */
/* ------------------------------------------------------------------ */

const SUGGESTIONS = [
  'Put my avatar in a coffee shop',
  'Neon-lit cyberpunk alley at night',
  'Sunny beach with palm trees',
  'Professional studio headshot setup',
  'Cozy mountain cabin with fireplace',
  'Art gallery with spotlight',
];

/* ------------------------------------------------------------------ */
/*  Simulated AI Responses                                             */
/* ------------------------------------------------------------------ */

function simulateAIResponse(userMsg: string): { text: string; preview?: ScenePreview } {
  const lower = userMsg.toLowerCase();
  if (lower.includes('coffee') || lower.includes('cafe')) {
    return {
      text: 'I\'ve set up a warm coffee shop scene with ambient lighting, wooden furniture, and soft morning light coming through the windows.',
      preview: {
        label: 'Coffee Shop',
        gradient: 'from-amber-900 via-orange-800 to-yellow-900',
        environmentId: 'interior-cafe',
        propsUsed: ['table-round', 'chair-modern', 'lamp-floor'],
        timeOfDay: 9,
      },
    };
  }
  if (lower.includes('cyberpunk') || lower.includes('neon')) {
    return {
      text: 'Generating a neon-drenched cyberpunk alley. Rain-slicked streets reflect purple and cyan signage. Adding fog particles for atmosphere.',
      preview: {
        label: 'Cyberpunk Alley',
        gradient: 'from-purple-900 via-cyan-900 to-pink-900',
        environmentId: 'urban-alley',
        propsUsed: [],
        timeOfDay: 23,
      },
    };
  }
  if (lower.includes('beach') || lower.includes('sunny')) {
    return {
      text: 'Here\'s a sunset beach scene with golden hour lighting, gentle waves, and scattered palm trees.',
      preview: {
        label: 'Sunset Beach',
        gradient: 'from-orange-800 via-amber-700 to-sky-700',
        environmentId: 'outdoor-beach',
        propsUsed: ['tree-oak', 'rock-cluster'],
        timeOfDay: 17,
      },
    };
  }
  if (lower.includes('studio') || lower.includes('headshot')) {
    return {
      text: 'Professional 3-point lighting setup ready. Clean backdrop with soft key light from the left and subtle rim light.',
      preview: {
        label: 'Pro Studio',
        gradient: 'from-slate-800 via-slate-700 to-slate-800',
        environmentId: 'studio-soft',
        propsUsed: [],
        timeOfDay: 12,
      },
    };
  }
  return {
    text: `I'll create a scene based on "${userMsg}". Setting up the environment with matching lighting and props.`,
    preview: {
      label: 'Custom Scene',
      gradient: 'from-indigo-900 via-slate-800 to-purple-900',
      timeOfDay: 12,
    },
  };
}

/* ------------------------------------------------------------------ */
/*  Scene Preview Card                                                 */
/* ------------------------------------------------------------------ */

function ScenePreviewCard({ preview, onApply }: { preview: ScenePreview; onApply: () => void }) {
  return (
    <div className="mt-2 rounded-xl overflow-hidden border border-white/[0.08]">
      {/* Preview thumbnail */}
      <div className={`h-28 bg-gradient-to-br ${preview.gradient} relative`}>
        <div className="absolute inset-0 bg-black/20" />
        <div className="absolute bottom-2 left-3">
          <p className="text-[10px] font-[Manrope] font-bold text-white/90 uppercase tracking-wider">{preview.label}</p>
          {preview.timeOfDay !== undefined && (
            <p className="text-[8px] text-white/50 tabular-nums">{String(preview.timeOfDay).padStart(2, '0')}:00</p>
          )}
        </div>
        {preview.propsUsed && preview.propsUsed.length > 0 && (
          <div className="absolute top-2 right-2">
            <span className="px-1.5 py-0.5 text-[7px] font-bold text-white/60 bg-black/40 rounded-md backdrop-blur-sm">
              {preview.propsUsed.length} props
            </span>
          </div>
        )}
      </div>
      {/* Apply button */}
      <motion.button
        whileHover={{ backgroundColor: 'rgba(99, 102, 241, 0.15)' }}
        whileTap={{ scale: 0.98 }}
        onClick={onApply}
        className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#6366F1]/10 text-[#6366F1] text-[10px] font-[Manrope] font-bold uppercase tracking-wider transition-all"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="20 6 9 17 4 12" />
        </svg>
        Apply Scene
      </motion.button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Typing Indicator                                                   */
/* ------------------------------------------------------------------ */

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-3 py-2">
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-slate-500"
          animate={{ opacity: [0.3, 1, 0.3] }}
          transition={{ repeat: Infinity, duration: 1.2, delay: i * 0.2 }}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Generation Progress                                                */
/* ------------------------------------------------------------------ */

function GenerationProgress({ status }: { status: CopilotStatus }) {
  if (status !== 'generating') return null;
  const stages = ['Analyzing prompt', 'Selecting environment', 'Placing props', 'Setting lighting', 'Finalizing'];
  const [stage, setStage] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setStage((prev) => (prev < stages.length - 1 ? prev + 1 : prev));
    }, 600);
    return () => clearInterval(interval);
  }, [stages.length]);

  return (
    <div className="px-3 py-2 space-y-2">
      <div className="flex items-center gap-2">
        <motion.div
          className="w-3 h-3 border-2 border-[#6366F1] border-t-transparent rounded-full"
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 0.8, ease: 'linear' }}
        />
        <span className="text-[10px] text-[#6366F1] font-medium">{stages[stage]}...</span>
      </div>
      <div className="h-1 rounded-full bg-white/[0.04] overflow-hidden">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-[#6366F1] to-[#06B6D4]"
          initial={{ width: '0%' }}
          animate={{ width: `${((stage + 1) / stages.length) * 100}%` }}
          transition={{ type: 'spring', stiffness: 100, damping: 20 }}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Component — Floating Chat Panel                               */
/* ------------------------------------------------------------------ */

export default function AISceneCopilot({
  isOpen,
  onToggle,
  onApplyScene,
  onSendMessage,
}: AISceneCopilotProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<CopilotStatus>('idle');
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, status]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  const sendMessage = useCallback((text: string) => {
    if (!text.trim()) return;
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      text: text.trim(),
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    onSendMessage?.(text.trim());

    // Simulate AI thinking
    setStatus('thinking');
    setTimeout(() => {
      setStatus('generating');
      setTimeout(() => {
        const response = simulateAIResponse(text);
        const aiMsg: ChatMessage = {
          id: `msg-${Date.now()}-ai`,
          role: 'ai',
          text: response.text,
          scenePreview: response.preview,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, aiMsg]);
        setStatus('ready');
        setTimeout(() => setStatus('idle'), 1000);
      }, 2500);
    }, 800);
  }, [onSendMessage]);

  return (
    <>
      {/* Floating Toggle Button */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={onToggle}
        className={`fixed bottom-6 right-6 z-50 w-14 h-14 rounded-2xl flex items-center justify-center transition-all ${
          isOpen
            ? 'bg-[#6366F1] shadow-[0_0_30px_rgba(99,102,241,0.4)]'
            : 'bg-[#131B2E] border border-white/[0.1] shadow-[0_8px_32px_rgba(0,0,0,0.4)] hover:border-[#6366F1]/30'
        }`}
      >
        <AnimatePresence mode="wait">
          {isOpen ? (
            <motion.svg key="close" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </motion.svg>
          ) : (
            <motion.svg key="open" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-[#6366F1]">
              <path d="M12 2a2 2 0 0 1 2 2c0 .74-.4 1.39-1 1.73V7h1a7 7 0 0 1 7 7h1a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-1.07A7.001 7.001 0 0 1 8 18H7a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1h1a5 5 0 0 1 5-5V5.73c-.6-.34-1-.99-1-1.73a2 2 0 0 1 2-2z" />
            </motion.svg>
          )}
        </AnimatePresence>
      </motion.button>

      {/* Chat Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="fixed bottom-24 right-6 z-50 w-[380px] max-h-[520px] flex flex-col rounded-2xl overflow-hidden border border-white/[0.08] bg-[#0A0E17]/95 backdrop-blur-2xl shadow-[0_16px_64px_rgba(0,0,0,0.6)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06] bg-white/[0.02]">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#6366F1] to-[#06B6D4] flex items-center justify-center">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                    <path d="M12 2a2 2 0 0 1 2 2c0 .74-.4 1.39-1 1.73V7h1a7 7 0 0 1 7 7h1a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-1.07A7.001 7.001 0 0 1 8 18H7a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1h1a5 5 0 0 1 5-5V5.73c-.6-.34-1-.99-1-1.73a2 2 0 0 1 2-2z" />
                  </svg>
                </div>
                <div>
                  <h4 className="font-[Manrope] text-xs font-bold text-slate-200">AI Scene Copilot</h4>
                  <p className="text-[9px] text-slate-500">Describe a scene, I will build it</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <div className={`w-1.5 h-1.5 rounded-full ${
                  status === 'idle' ? 'bg-[#22C55E]' :
                  status === 'thinking' ? 'bg-[#F59E0B] animate-pulse' :
                  status === 'generating' ? 'bg-[#6366F1] animate-pulse' :
                  'bg-[#22C55E]'
                }`} />
                <span className="text-[8px] text-slate-500 uppercase tracking-wider font-medium">
                  {status === 'idle' ? 'Ready' : status === 'thinking' ? 'Thinking' : status === 'generating' ? 'Building' : 'Done'}
                </span>
              </div>
            </div>

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3 min-h-[200px] max-h-[340px]">
              {messages.length === 0 && (
                <div className="space-y-3 py-4">
                  <p className="text-xs text-slate-500 text-center">Try one of these:</p>
                  <div className="flex flex-wrap gap-1.5 justify-center">
                    {SUGGESTIONS.map((s) => (
                      <motion.button
                        key={s}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => sendMessage(s)}
                        className="px-2.5 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.06] text-[10px] text-slate-400 hover:text-slate-300 hover:border-white/[0.12] transition-all"
                      >
                        {s}
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((msg) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`max-w-[85%] ${msg.role === 'user' ? '' : ''}`}>
                    <div className={`px-3 py-2 rounded-xl text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#6366F1]/20 text-slate-200 rounded-br-sm'
                        : 'bg-white/[0.04] text-slate-300 rounded-bl-sm border border-white/[0.05]'
                    }`}>
                      {msg.text}
                    </div>
                    {msg.scenePreview && (
                      <ScenePreviewCard
                        preview={msg.scenePreview}
                        onApply={() => onApplyScene?.(msg.scenePreview!)}
                      />
                    )}
                  </div>
                </motion.div>
              ))}

              {/* Typing / Generation indicators */}
              {status === 'thinking' && <TypingIndicator />}
              <GenerationProgress status={status} />
            </div>

            {/* Input */}
            <div className="px-4 py-3 border-t border-white/[0.06] bg-white/[0.01]">
              <div className="flex gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendMessage(input)}
                  placeholder="Describe your scene..."
                  disabled={status !== 'idle' && status !== 'ready'}
                  className="flex-1 bg-white/[0.03] border border-white/[0.08] rounded-xl px-3 py-2.5 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-[#6366F1]/40 disabled:opacity-50 transition-all"
                />
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  onClick={() => sendMessage(input)}
                  disabled={!input.trim() || (status !== 'idle' && status !== 'ready')}
                  className="px-3 py-2.5 rounded-xl bg-[#6366F1] text-white disabled:opacity-30 transition-opacity"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
