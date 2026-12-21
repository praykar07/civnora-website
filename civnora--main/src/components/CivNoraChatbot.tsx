import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  MessageCircle,
  MessageSquareHeart,
  PlusCircle,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { CivicIssue, NavView, SupportedLanguage } from '../types';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface Props {
  issues: CivicIssue[];
  language: SupportedLanguage;
  onNavigate: (view: NavView) => void;
}

const STARTER_PROMPTS = [
  'How do I report a civic issue?',
  'What are the most urgent open issues?',
  'How does priority ranking work?',
];

export function CivNoraChatbot({ issues, language, onNavigate }: Props) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const citySummary = useMemo(() => {
    const active = issues.filter(
      (i) => i.status !== 'Resolved' && i.status !== 'Closed' && i.status !== 'Rejected',
    );
    const resolved = issues.filter((i) => i.status === 'Resolved' || i.status === 'Closed');
    const critical = active.filter((i) => i.severity === 'Critical' || i.isEmergency);

    const catCounts = new Map<string, number>();
    active.forEach((i) => {
      catCounts.set(i.category, (catCounts.get(i.category) || 0) + 1);
    });
    const topCategories = Array.from(catCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([cat, count]) => `${cat} (${count})`);

    const urgentHighlights = [...active]
      .sort((a, b) => {
        const aCrit = a.severity === 'Critical' || a.isEmergency ? 1 : 0;
        const bCrit = b.severity === 'Critical' || b.isEmergency ? 1 : 0;
        if (aCrit !== bCrit) return bCrit - aCrit;
        return b.likeCount - a.likeCount;
      })
      .slice(0, 4)
      .map(
        (i) =>
          `${i.title} in ${i.city} [${i.severity}, ${i.status}, ${i.likeCount} supports]`.slice(
            0,
            175,
          ),
      );

    return {
      totalActive: active.length,
      resolvedCount: resolved.length,
      criticalCount: critical.length,
      topCategories,
      urgentHighlights,
    };
  }, [issues]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || loading) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    };
    const nextHistory = [...messages, userMsg].slice(-16);
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
          citySummary,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!resp.ok || !data.reply) {
        throw new Error(data.error || 'Unable to get a response right now. Please try again.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply!,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach CivNora Assistant.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <div className="fixed bottom-18 right-4 lg:bottom-6 lg:right-6 z-40 flex flex-col items-end gap-3">
      {open && (
        <div
          className="w-[calc(100vw-2rem)] sm:w-[380px] h-[500px] max-h-[72vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          role="dialog"
          aria-label="CivNora Assistant Chatbot"
        >
          {/* Header */}
          <div className="bg-[#142B4A] text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#0D9488] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm font-bold leading-tight truncate">
                  CivNora Assistant
                </div>
                <div className="text-[11px] text-teal-200 leading-tight">
                  Civic help & live issue guide
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setError(null);
                  }}
                  title="Start new conversation"
                  aria-label="Start new conversation"
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close chatbot"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F5F7FA]">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-3.5 py-3 text-xs text-slate-700 leading-relaxed shadow-sm">
                  Hi! I’m the <strong className="text-[#142B4A]">CivNora Assistant</strong>. Ask me
                  how to report a problem, check urgent civic issues in your area, or understand how
                  complaints are prioritized and resolved.
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-500 px-1">Quick questions</div>
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="w-full text-left px-3 py-2 rounded-xl bg-white hover:bg-blue-50 border border-slate-200 hover:border-[#2563EB]/40 text-xs font-medium text-[#142B4A] transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('report');
                      setOpen(false);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold transition-colors"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    Report Issue
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('feedback');
                      setOpen(false);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-[#142B4A] text-[11px] font-semibold transition-colors"
                  >
                    <MessageSquareHeart className="w-3.5 h-3.5 text-[#0D9488]" />
                    Give Feedback
                  </button>
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap shadow-sm ${
                      m.role === 'user'
                        ? 'bg-[#2563EB] text-white rounded-tr-sm'
                        : 'bg-white border border-slate-200 text-[#142B4A] rounded-tl-sm'
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="flex justify-start">
                <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-xs text-slate-500 inline-flex items-center gap-2 shadow-sm">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0D9488]" />
                  Thinking…
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-600" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={1500}
              placeholder="Ask about CivNora or local issues…"
              disabled={loading}
              className="flex-1 min-w-0 px-3 py-2 text-xs rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="w-9 h-9 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center shrink-0 disabled:opacity-50 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? 'Close CivNora Assistant' : 'Open CivNora Assistant'}
        className="group h-12 sm:h-13 px-4 rounded-full bg-[#142B4A] hover:bg-[#1E3A63] text-white shadow-lg border border-white/10 flex items-center gap-2 transition-all"
      >
        {open ? (
          <X className="w-5 h-5" />
        ) : (
          <>
            <MessageCircle className="w-5 h-5 text-teal-300" />
            <span className="font-display text-xs sm:text-sm font-semibold hidden sm:inline">
              Ask CivNora
            </span>
          </>
        )}
      </button>
    </div>
  );
}
