import {
  CivicIssue,
  DEFAULT_RANKING_WEIGHTS,
  IssueSeverity,
  RankingMode,
  RankingWeights,
} from '../types';

const SEVERITY_BASE: Record<IssueSeverity, number> = {
  Low: 25,
  Medium: 52,
  High: 78,
  Critical: 100,
};

export interface ScoreBreakdown {
  total: number;
  supportScore: number;
  severityScore: number;
  recencyScore: number;
  impactScore: number;
  explanation: string;
}

export function computeSmartScoreBreakdown(
  issue: Pick<CivicIssue, 'likeCount' | 'severity' | 'createdAtMs' | 'status' | 'affectedCitizens' | 'isEmergency'>,
  weights: RankingWeights = DEFAULT_RANKING_WEIGHTS,
  nowMs: number = Date.now(),
): ScoreBreakdown {
  // Normalize weights to sum to 1.0
  const sum = weights.supportWeight + weights.severityWeight + weights.recencyWeight + weights.impactWeight;
  const wSupport = sum > 0 ? weights.supportWeight / sum : 0.35;
  const wSeverity = sum > 0 ? weights.severityWeight / sum : 0.4;
  const wRecency = sum > 0 ? weights.recencyWeight / sum : 0.15;
  const wImpact = sum > 0 ? weights.impactWeight / sum : 0.1;

  // Logarithmic community support scaling (0–100) so likes alone can't override emergency severity
  const supportScore = Math.min(100, Math.round((Math.log10(1 + Math.max(0, issue.likeCount)) / Math.log10(201)) * 100));

  // Severity score with emergency safety floor
  const severityScore = Math.min(100, SEVERITY_BASE[issue.severity] + (issue.isEmergency ? 15 : 0));

  // Recency decays gracefully over 30 days
  const ageHours = Math.max(0, (nowMs - issue.createdAtMs) / (1000 * 60 * 60));
  const recencyScore = Math.round(Math.max(5, 100 * Math.exp(-ageHours / (24 * 14))));

  // Verified affected citizens impact score
  const affected = Math.max(0, issue.affectedCitizens ?? Math.round(issue.likeCount * 1.4));
  const impactScore = Math.min(100, Math.round((Math.log10(1 + affected) / Math.log10(301)) * 100));

  let raw =
    supportScore * wSupport +
    severityScore * wSeverity +
    recencyScore * wRecency +
    impactScore * wImpact;

  // Prevent resolved/closed/rejected complaints from dominating active issue rankings
  if (issue.status === 'Resolved' || issue.status === 'Closed' || issue.status === 'Rejected') {
    raw *= 0.25;
  }

  // Emergency safety guarantee so emergency hazards stay near the top
  if (issue.isEmergency && issue.status !== 'Resolved' && issue.status !== 'Closed' && issue.status !== 'Rejected') {
    raw = Math.max(raw, 86);
  }

  const total = Math.max(0, Math.min(100, Math.round(raw * 10) / 10));

  const reasons: string[] = [];
  if (issue.isEmergency && issue.status !== 'Resolved' && issue.status !== 'Closed') {
    reasons.push('Emergency safety priority');
  } else if (issue.severity === 'Critical' || issue.severity === 'High') {
    reasons.push(`${issue.severity} severity`);
  }
  if (issue.likeCount >= 25) {
    reasons.push(`${issue.likeCount} community supporters`);
  }
  if (ageHours < 48) {
    reasons.push('Reported recently');
  }
  if (issue.status === 'Resolved' || issue.status === 'Closed') {
    reasons.push('De-prioritized (resolved)');
  }

  return {
    total,
    supportScore,
    severityScore,
    recencyScore,
    impactScore,
    explanation: reasons.length > 0 ? reasons.join(' · ') : 'Balanced civic priority',
  };
}

export function sortIssuesByMode(
  issues: CivicIssue[],
  mode: RankingMode,
  weights: RankingWeights = DEFAULT_RANKING_WEIGHTS,
): CivicIssue[] {
  const copy = [...issues];
  if (mode === 'supported') {
    return copy.sort((a, b) => b.likeCount - a.likeCount || b.smartScore - a.smartScore);
  }
  if (mode === 'newest') {
    return copy.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }
  if (mode === 'priority') {
    return copy.sort((a, b) => {
      const aClosed = a.status === 'Resolved' || a.status === 'Closed' || a.status === 'Rejected' ? 1 : 0;
      const bClosed = b.status === 'Resolved' || b.status === 'Closed' || b.status === 'Rejected' ? 1 : 0;
      if (aClosed !== bClosed) return aClosed - bClosed;
      const aEm = a.isEmergency ? 1 : 0;
      const bEm = b.isEmergency ? 1 : 0;
      if (aEm !== bEm) return bEm - aEm;
      return SEVERITY_BASE[b.severity] - SEVERITY_BASE[a.severity] || b.likeCount - a.likeCount;
    });
  }
  return copy.sort(
    (a, b) =>
      computeSmartScoreBreakdown(b, weights).total -
      computeSmartScoreBreakdown(a, weights).total,
  );
}

// Haversine distance in meters for duplicate & recurring issue detection
export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearbySimilarIssues(
  issues: CivicIssue[],
  lat: number,
  lon: number,
  category: string,
  maxDistanceMeters = 600,
): Array<CivicIssue & { distanceMeters: number }> {
  return issues
    .map((issue) => ({
      ...issue,
      distanceMeters: haversineMeters(lat, lon, issue.latitude, issue.longitude),
    }))
    .filter(
      (i) =>
        i.distanceMeters <= maxDistanceMeters &&
        (i.category === category || i.distanceMeters <= 180) &&
        i.status !== 'Rejected',
    )
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 5);
}

export interface CivicHealthMetrics {
  overallScore: number;
  resolutionRate: number;
  avgResolutionHours: number;
  openCount: number;
  criticalOpenCount: number;
  recurringCount: number;
  components: {
    resolutionFactor: number;
    backlogFactor: number;
    severityFactor: number;
    speedFactor: number;
    recurrenceFactor: number;
  };
}

export function computeCivicHealthIndex(issues: CivicIssue[]): CivicHealthMetrics {
  if (issues.length === 0) {
    return {
      overallScore: 100,
      resolutionRate: 0,
      avgResolutionHours: 0,
      openCount: 0,
      criticalOpenCount: 0,
      recurringCount: 0,
      components: {
        resolutionFactor: 100,
        backlogFactor: 100,
        severityFactor: 100,
        speedFactor: 100,
        recurrenceFactor: 100,
      },
    };
  }

  const resolved = issues.filter((i) => i.status === 'Resolved' || i.status === 'Closed');
  const open = issues.filter(
    (i) => i.status !== 'Resolved' && i.status !== 'Closed' && i.status !== 'Rejected',
  );
  const criticalOpen = open.filter((i) => i.severity === 'Critical' || i.isEmergency);
  const recurring = issues.filter((i) => i.isRecurring);

  const validTotal = issues.filter((i) => i.status !== 'Rejected').length || 1;
  const resolutionRate = Math.round((resolved.length / validTotal) * 100);

  const durations = resolved
    .filter((i) => i.resolvedAtMs && i.resolvedAtMs > i.createdAtMs)
    .map((i) => ((i.resolvedAtMs as number) - i.createdAtMs) / (1000 * 60 * 60));
  const avgResolutionHours =
    durations.length > 0
      ? Math.round((durations.reduce((s, d) => s + d, 0) / durations.length) * 10) / 10
      : 0;

  const resolutionFactor = resolutionRate;
  const backlogFactor = Math.max(0, 100 - Math.round((open.length / validTotal) * 80));
  const severityFactor = Math.max(0, 100 - criticalOpen.length * 16);
  const speedFactor = avgResolutionHours > 0 ? Math.max(15, Math.min(100, Math.round(100 - avgResolutionHours * 0.6))) : 75;
  const recurrenceFactor = Math.max(0, 100 - recurring.length * 12);

  const overallScore = Math.round(
    resolutionFactor * 0.3 +
      backlogFactor * 0.2 +
      severityFactor * 0.25 +
      speedFactor * 0.15 +
      recurrenceFactor * 0.1,
  );

  return {
    overallScore: Math.max(0, Math.min(100, overallScore)),
    resolutionRate,
    avgResolutionHours,
    openCount: open.length,
    criticalOpenCount: criticalOpen.length,
    recurringCount: recurring.length,
    components: {
      resolutionFactor,
      backlogFactor,
      severityFactor,
      speedFactor,
      recurrenceFactor,
    },
  };
}
