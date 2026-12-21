import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  MessageSquareHeart,
  PlusCircle,
  Send,
  Star,
  Trash2,
} from 'lucide-react';
import {
  FeedbackCategory,
  FeedbackRecord,
  FeedbackStatus,
  NavView,
  UserProfile,
} from '../types';
import {
  deleteFeedbackRecord,
  fetchMyFeedback,
  submitFeedback,
} from '../lib/firestoreService';

interface Props {
  user: UserProfile | null;
  onRequireAuth: () => void;
  onNavigate: (view: NavView) => void;
  onToast: (msg: string) => void;
}

const FEEDBACK_CATEGORIES: Array<{ value: FeedbackCategory; label: string; hint: string }> = [
  { value: 'general', label: 'General Feedback', hint: 'Overall thoughts on CivNora' },
  { value: 'experience', label: 'App Experience', hint: 'Ease of use, map, or mobile layout' },
  { value: 'resolution', label: 'Issue Resolution', hint: 'Response quality and updates' },
  { value: 'feature', label: 'Feature Suggestion', hint: 'Ideas to improve the platform' },
  { value: 'bug', label: 'Report a Bug', hint: 'Something not working as expected' },
];

const STATUS_STYLE: Record<FeedbackStatus, string> = {
  New: 'bg-blue-50 text-[#2563EB] border-blue-200',
  Reviewed: 'bg-amber-50 text-amber-800 border-amber-200',
  Planned: 'bg-purple-50 text-purple-800 border-purple-200',
  Resolved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

const RATING_LABELS: Record<number, string> = {
  1: 'Needs major improvement',
  2: 'Below expectations',
  3: 'Good, can be better',
  4: 'Very good',
  5: 'Excellent',
};

export function FeedbackView({ user, onRequireAuth, onNavigate, onToast }: Props) {
  const [category, setCategory] = useState<FeedbackCategory>('general');
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const [history, setHistory] = useState<FeedbackRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadHistory = async (uid: string) => {
    setLoadingHistory(true);
    try {
      const items = await fetchMyFeedback(uid);
      setHistory(items);
    } catch {
      setHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (user?.uid) {
      void loadHistory(user.uid);
    } else {
      setHistory([]);
    }
  }, [user?.uid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }

    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();
    if (cleanSubject.length < 3) {
      setError('Please enter a short subject (at least 3 characters).');
      return;
    }
    if (cleanMessage.length < 10) {
      setError('Please share at least 10 characters of feedback.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const created = await submitFeedback({
        user,
        category,
        rating,
        subject: cleanSubject,
        message: cleanMessage,
        pageContext: 'feedback',
      });
      setHistory((prev) => [created, ...prev]);
      setSubject('');
      setMessage('');
      setCategory('general');
      setRating(5);
      setSubmitted(true);
      onToast('Thank you! Your feedback has been submitted.');
      setTimeout(() => setSubmitted(false), 4500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit feedback right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (feedbackId: string) => {
    try {
      await deleteFeedbackRecord(feedbackId);
      setHistory((prev) => prev.filter((item) => item.feedbackId !== feedbackId));
      onToast('Feedback entry removed.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to remove feedback.');
    }
  };

  const activeRating = hoverRating || rating;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#142B4A] flex items-center gap-2">
            <MessageSquareHeart className="w-6 h-6 text-[#0D9488]" />
            Share Feedback
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Help us improve CivNora by rating your experience, suggesting features, or reporting bugs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('report')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#142B4A] transition-colors"
        >
          <PlusCircle className="w-4 h-4 text-[#2563EB]" />
          Reporting a street issue?
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Submit Feedback Form */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          {!user ? (
            <div className="py-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#0D9488] flex items-center justify-center mx-auto">
                <MessageSquareHeart className="w-6 h-6" />
              </div>
              <h2 className="font-display text-base font-bold text-[#142B4A]">
                Sign in to submit feedback
              </h2>
              <p className="text-xs text-slate-600 max-w-sm mx-auto">
                Signing in lets us save your feedback, track its status, and share official responses right here.
              </p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors"
              >
                Sign In to Continue
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {submitted && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Feedback received! Our team reviews every submission carefully.</span>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                  {error}
                </div>
              )}

              {/* Star Rating */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#142B4A]">
                  How would you rate your experience with CivNora?
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1" onMouseLeave={() => setHoverRating(0)}>
                    {[1, 2, 3, 4, 5].map((value) => {
                      const filled = value <= activeRating;
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setRating(value)}
                          onMouseEnter={() => setHoverRating(value)}
                          aria-label={`Rate ${value} out of 5 stars`}
                          className="p-1 rounded-lg hover:bg-amber-50 transition-colors"
                        >
                          <Star
                            className={`w-7 h-7 transition-colors ${
                              filled
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-xs font-medium text-slate-600">
                    {RATING_LABELS[activeRating]}
                  </span>
                </div>
              </div>

              {/* Category */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#142B4A]">
                  Feedback Category
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {FEEDBACK_CATEGORIES.map((item) => {
                    const selected = category === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setCategory(item.value)}
                        className={`text-left px-3 py-2.5 rounded-xl border transition-colors ${
                          selected
                            ? 'border-[#2563EB] bg-blue-50/70 text-[#142B4A]'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="text-xs font-semibold">{item.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{item.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Subject */}
              <div className="space-y-1.5">
                <label htmlFor="feedback-subject" className="block text-xs font-semibold text-[#142B4A]">
                  Subject
                </label>
                <input
                  id="feedback-subject"
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Short summary (e.g., Live map search works great)"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                />
              </div>

              {/* Message */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="feedback-message" className="block text-xs font-semibold text-[#142B4A]">
                    Your Message
                  </label>
                  <span className="font-mono text-[11px] text-slate-400">
                    {message.length}/1500
                  </span>
                </div>
                <textarea
                  id="feedback-message"
                  required
                  minLength={10}
                  maxLength={1500}
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us what you loved, what could be smoother, or any issue you encountered…"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white resize-y focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white text-sm font-semibold disabled:opacity-60 transition-colors"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Submitting…
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Submit Feedback
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        {/* Submitted History */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#142B4A]">
              Your Submitted Feedback
            </h2>
            {history.length > 0 && (
              <span className="font-mono text-xs text-slate-500">{history.length}</span>
            )}
          </div>

          {!user ? (
            <p className="text-xs text-slate-500">
              Sign in to see your past feedback and any replies from the CivNora team.
            </p>
          ) : loadingHistory ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading feedback…
            </div>
          ) : history.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              You haven’t submitted any feedback yet. Your suggestions and ratings will appear here.
            </p>
          ) : (
            <ul className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
              {history.map((item) => (
                <li
                  key={item.feedbackId}
                  className="rounded-xl border border-slate-200 p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#142B4A] leading-snug">
                        {item.subject}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="inline-flex items-center gap-0.5 text-amber-500">
                          {Array.from({ length: item.rating }).map((_, i) => (
                            <Star key={i} className="w-3 h-3 fill-amber-400 text-amber-400" />
                          ))}
                        </span>
                        <span className="text-[11px] text-slate-500 capitalize">
                          {item.category}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {new Date(item.createdAtMs).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${STATUS_STYLE[item.status]}`}
                      >
                        {item.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.feedbackId)}
                        title="Delete feedback"
                        aria-label="Delete feedback"
                        className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                    {item.message}
                  </p>
                  {item.adminReply && (
                    <div className="rounded-lg bg-blue-50/70 border border-blue-200 px-3 py-2 text-xs text-[#142B4A]">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-[#2563EB] mb-0.5">
                        Team Response
                      </div>
                      <p className="leading-relaxed whitespace-pre-wrap">{item.adminReply}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
