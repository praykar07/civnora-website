import { useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Clock,
  Flame,
  MapPin,
  MessageSquare,
  RefreshCw,
  ThumbsUp,
  TrendingUp,
} from 'lucide-react';
import { CivicIssue, IssueSeverity, IssueStatus, RankingWeights } from '../types';
import { computeSmartScoreBreakdown } from '../lib/ranking';
import { validateSafeUrl } from '../lib/imageUtils';
import { TranslationDict } from '../i18n/translations';

interface Props {
  issue: CivicIssue;
  rankIndex?: number;
  distanceMeters?: number;
  liked: boolean;
  followed: boolean;
  weights: RankingWeights;
  t: TranslationDict;
  onSelect: (issue: CivicIssue) => void;
  onToggleLike: (issue: CivicIssue) => void;
  onToggleFollow: (issue: CivicIssue) => void;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m away`;
  return `${(meters / 1000).toFixed(1)} km away`;
}

export function statusColorClass(status: IssueStatus): string {
  switch (status) {
    case 'Resolved':
    case 'Closed':
      return 'text-[#16A34A]';
    case 'Work in Progress':
    case 'Assigned':
      return 'text-[#D97706]';
    case 'Under Review':
    case 'Verified':
      return 'text-[#2563EB]';
    case 'Rejected':
      return 'text-slate-500';
    case 'Reopened':
      return 'text-[#DC2626]';
    default:
      return 'text-[#B45309]';
  }
}

export function severityColorClass(severity: IssueSeverity): string {
  switch (severity) {
    case 'Critical':
      return 'text-[#DC2626]';
    case 'High':
      return 'text-[#EA580C]';
    case 'Medium':
      return 'text-[#D97706]';
    default:
      return 'text-slate-600';
  }
}

export function formatRelativeTime(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ms).toLocaleDateString();
}

export function IssueImageFallback({ title, category }: { title: string; category: string }) {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#142B4A]/5 via-slate-100 to-[#0D9488]/10 text-[#142B4A]/60 p-4 text-center">
      <MapPin className="w-7 h-7 mb-1.5 opacity-60" />
      <span className="text-xs font-medium line-clamp-1">{category}</span>
      <span className="text-[11px] opacity-70 line-clamp-1 mt-0.5">{title}</span>
    </div>
  );
}

export const HIGH_SUPPORT_THRESHOLD = 50;

export function isHighPriorityRedAlert(
  issue: Pick<CivicIssue, 'severity' | 'isEmergency' | 'likeCount' | 'status'>,
): boolean {
  const isActive =
    issue.status !== 'Resolved' &&
    issue.status !== 'Closed' &&
    issue.status !== 'Rejected';
  const isSerious =
    issue.severity === 'Critical' ||
    issue.severity === 'High' ||
    Boolean(issue.isEmergency);
  return isActive && isSerious && issue.likeCount >= HIGH_SUPPORT_THRESHOLD;
}

export function IssueCard({
  issue,
  rankIndex,
  distanceMeters,
  liked,
  followed,
  weights,
  t,
  onSelect,
  onToggleLike,
  onToggleFollow,
}: Props) {
  const [imgError, setImgError] = useState(false);
  const safeImg = issue.imageUrls?.[0] ? validateSafeUrl(issue.imageUrls[0]) : null;
  const breakdown = computeSmartScoreBreakdown(issue, weights);
  const isTrending =
    issue.likeCount >= HIGH_SUPPORT_THRESHOLD &&
    issue.status !== 'Resolved' &&
    issue.status !== 'Closed' &&
    issue.status !== 'Rejected';
  const isRedAlert = isHighPriorityRedAlert(issue);

  return (
    <article
      className={`border rounded-xl overflow-hidden flex flex-col transition-colors ${
        isRedAlert
          ? 'bg-red-50 border-red-300 hover:border-red-400 ring-1 ring-red-200/70'
          : 'bg-white border-slate-200 hover:border-slate-300'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(issue)}
        className="relative w-full aspect-[4/3] bg-slate-100 overflow-hidden text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
      >
        {safeImg && !imgError ? (
          <img
            src={safeImg}
            alt={issue.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
          />
        ) : (
          <IssueImageFallback title={issue.title} category={t.categories[issue.category]} />
        )}
        {isRedAlert && (
          <div className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#DC2626] text-white text-[11px] font-semibold shadow-sm">
            <Flame className="w-3.5 h-3.5 shrink-0" />
            <span>Urgent · High Support</span>
          </div>
        )}
        <div
          className={`absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t pointer-events-none ${
            isRedAlert ? 'from-[#7F1D1D]/85 via-[#991B1B]/35 to-transparent' : 'from-[#0E2038]/80 via-[#0E2038]/30 to-transparent'
          }`}
        />
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs text-white font-medium">
          <span className="truncate">
            {rankIndex !== undefined ? `#${rankIndex + 1} · ` : ''}
            {t.ranking.smartScore}: <span className="font-mono tabular-nums font-semibold">{breakdown.total.toFixed(1)}</span>
          </span>
          {isTrending && (
            <span className="inline-flex items-center gap-1 text-amber-200 whitespace-nowrap shrink-0">
              <TrendingUp className="w-3.5 h-3.5" />
              {t.ranking.trendingLabel}
            </span>
          )}
        </div>
      </button>

      <div className="p-4 flex-1 flex flex-col">
        <div className={`flex items-center gap-1.5 text-xs flex-wrap ${isRedAlert ? 'text-red-900/70' : 'text-slate-500'}`}>
          <span className={`font-medium ${isRedAlert ? 'text-[#7F1D1D]' : 'text-[#142B4A]'}`}>{t.categories[issue.category]}</span>
          <span aria-hidden="true">·</span>
          <span className={`inline-flex items-center gap-1 font-medium ${statusColorClass(issue.status)}`}>
            {(issue.status === 'Resolved' || issue.status === 'Closed') && <CheckCircle2 className="w-3.5 h-3.5" />}
            {(issue.status === 'Submitted' || issue.status === 'Under Review') && <Clock className="w-3.5 h-3.5" />}
            {t.statuses[issue.status]}
          </span>
          <span aria-hidden="true">·</span>
          <span className={`inline-flex items-center gap-1 font-semibold ${severityColorClass(issue.severity)}`}>
            {(issue.severity === 'Critical' || issue.isEmergency) && <AlertTriangle className="w-3.5 h-3.5" />}
            {t.severities[issue.severity]}
          </span>
          {issue.isRecurring && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                <RefreshCw className="w-3 h-3" />
                Recurring
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelect(issue)}
          className="mt-2 text-left group focus:outline-none"
        >
          <h3
            className={`font-display text-base font-bold leading-snug line-clamp-2 transition-colors ${
              isRedAlert
                ? 'text-[#7F1D1D] group-hover:text-[#B91C1C]'
                : 'text-[#142B4A] group-hover:text-[#2563EB]'
            }`}
          >
            {issue.isEmergency && (
              <Flame className="w-4 h-4 inline-block text-[#DC2626] mr-1 -mt-0.5" />
            )}
            {issue.title}
          </h3>
        </button>

        <p className={`mt-1.5 text-sm line-clamp-2 flex-1 ${isRedAlert ? 'text-red-950/80' : 'text-slate-600'}`}>
          {issue.description}
        </p>

        <div
          className={`mt-3 pt-3 border-t text-xs flex items-center justify-between gap-2 ${
            isRedAlert ? 'border-red-200/80 text-red-900/75' : 'border-slate-100 text-slate-500'
          }`}
        >
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className={`w-3.5 h-3.5 shrink-0 ${isRedAlert ? 'text-red-400' : 'text-slate-400'}`} />
            <span className="truncate">{issue.address}, {issue.city}</span>
          </span>
          <span className="whitespace-nowrap shrink-0 tabular-nums">
            {distanceMeters !== undefined ? (
              <span className={`font-mono font-medium ${isRedAlert ? 'text-[#B91C1C]' : 'text-[#2563EB]'}`}>
                {formatDistance(distanceMeters)}
              </span>
            ) : (
              formatRelativeTime(issue.createdAtMs)
            )}
          </span>
        </div>

        <div className={`mt-1.5 text-[11px] flex items-center justify-between gap-2 ${isRedAlert ? 'text-red-900/70' : 'text-slate-500'}`}>
          <span className="truncate">By {issue.reporterName}</span>
          <span className={`truncate ${isRedAlert ? 'text-red-800/70' : 'text-slate-400'}`} title={breakdown.explanation}>
            {breakdown.explanation}
          </span>
        </div>

        <div
          className={`mt-3 pt-3 border-t flex items-center justify-between gap-2 ${
            isRedAlert ? 'border-red-200/80' : 'border-slate-100'
          }`}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleLike(issue)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                liked
                  ? isRedAlert
                    ? 'bg-[#DC2626] text-white'
                    : 'bg-[#0D9488] text-white'
                  : isRedAlert
                    ? 'bg-red-100 text-[#991B1B] hover:bg-red-200'
                    : 'bg-slate-100 text-[#142B4A] hover:bg-slate-200'
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span className="tabular-nums font-mono">{issue.likeCount}</span>
              <span>{liked ? t.actions.supported : t.actions.support}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelect(issue)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isRedAlert
                  ? 'text-red-900/80 hover:bg-red-100'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="tabular-nums font-mono">{issue.commentCount}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onToggleFollow(issue)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              followed
                ? isRedAlert
                  ? 'text-[#B91C1C] bg-red-100'
                  : 'text-[#2563EB] bg-blue-50'
                : isRedAlert
                  ? 'text-red-900/70 hover:text-red-950 hover:bg-red-100'
                  : 'text-slate-500 hover:text-[#142B4A] hover:bg-slate-100'
            }`}
            aria-label={followed ? t.actions.following : t.actions.follow}
          >
            <Bookmark className={`w-3.5 h-3.5 ${followed ? 'fill-current' : ''}`} />
            <span>{followed ? t.actions.following : t.actions.follow}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
