export type UserRole = 'citizen' | 'officer' | 'admin';

export type SupportedLanguage = 'en' | 'hi' | 'mr' | 'es' | 'fr' | 'ta';

export type IssueCategory =
  | 'roads'
  | 'garbage'
  | 'streetlight'
  | 'water'
  | 'drainage'
  | 'property'
  | 'traffic'
  | 'trees'
  | 'other';

export type IssueSeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export type IssueStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Verified'
  | 'Assigned'
  | 'Work in Progress'
  | 'Resolved'
  | 'Closed'
  | 'Rejected'
  | 'Reopened';

export type RankingMode = 'smart' | 'supported' | 'newest' | 'priority';

export type NavView =
  | 'home'
  | 'explore'
  | 'report'
  | 'map'
  | 'trending'
  | 'my-complaints'
  | 'notifications'
  | 'feedback'
  | 'profile'
  | 'authority'
  | 'admin';

export interface RankingWeights {
  supportWeight: number;
  severityWeight: number;
  recencyWeight: number;
  impactWeight: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  city?: string;
  state?: string;
  photoURL?: string;
  civicPoints: number;
  issuesReported?: number;
  issuesSupported?: number;
  issuesConfirmed?: number;
  language?: SupportedLanguage;
  suspended?: boolean;
  createdAt: Date | number;
  updatedAt: Date | number;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone?: string;
  homeAddress?: string;
  emailNotifications: boolean;
  pushNotifications: boolean;
}

export interface CivicIssue {
  issueId: string;
  title: string;
  description: string;
  notes?: string;
  imageUrls: string[];
  videoUrl?: string;
  category: IssueCategory;
  aiCategory?: string;
  aiSummary?: string;
  aiSeverityReason?: string;
  severity: IssueSeverity;
  isEmergency: boolean;
  latitude: number;
  longitude: number;
  address: string;
  city: string;
  state?: string;
  pinCode?: string;
  reporterId: string;
  reporterName: string;
  status: IssueStatus;
  likeCount: number;
  commentCount: number;
  followCount: number;
  affectedCitizens?: number;
  smartScore: number;
  assignedDepartment?: string;
  assignedOfficer?: string;
  resolutionNote?: string;
  resolutionImageUrl?: string;
  rejectionReason?: string;
  estimatedResolutionDate?: string;
  reporterConfirmed?: boolean;
  reopenReason?: string;
  isRecurring?: boolean;
  isDemo?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
  resolvedAtMs?: number;
}

export interface IssueComment {
  commentId: string;
  issueId: string;
  userId: string;
  authorName: string;
  authorRole: UserRole;
  content: string;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface IssueHistoryEntry {
  historyId: string;
  issueId: string;
  previousStatus: string;
  newStatus: string;
  updatedBy: string;
  updatedByName?: string;
  explanation?: string;
  timestampMs: number;
}

export interface InternalNote {
  noteId: string;
  issueId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAtMs: number;
}

export interface AppNotification {
  notificationId: string;
  userId: string;
  senderId: string;
  title: string;
  message: string;
  issueId?: string;
  isRead: boolean;
  createdAtMs: number;
}

export interface CityRecord {
  cityId: string;
  name: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  active: boolean;
}

export interface DepartmentRecord {
  departmentId: string;
  name: string;
  code: string;
  city?: string;
  slaHours: number;
  active: boolean;
}

export interface OfficerRecord {
  uid: string;
  displayName: string;
  departmentId: string;
  city: string;
  region?: string;
  badgeNumber?: string;
  verified: boolean;
  active?: boolean;
}

export interface ModerationReport {
  reportId: string;
  issueId: string;
  reporterId: string;
  reason: string;
  status: 'Open' | 'Reviewed' | 'Dismissed';
  createdAtMs: number;
}

export interface AuditLogEntry {
  logId: string;
  actorId: string;
  action: string;
  targetPath?: string;
  summary: string;
  timestampMs: number;
}

export type FeedbackCategory = 'general' | 'experience' | 'resolution' | 'feature' | 'bug';

export type FeedbackStatus = 'New' | 'Reviewed' | 'Planned' | 'Resolved';

export interface FeedbackRecord {
  feedbackId: string;
  userId: string;
  authorName: string;
  category: FeedbackCategory;
  rating: number;
  subject: string;
  message: string;
  pageContext?: string;
  status: FeedbackStatus;
  adminReply?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type AdminSubRole =
  | 'super_admin'
  | 'city_admin'
  | 'department_admin'
  | 'regional_officer'
  | 'field_officer'
  | 'auditor';

export interface AdminRoleAssignment {
  uid: string;
  displayName: string;
  email: string;
  adminRole: AdminSubRole;
  city: string;
  departmentId?: string;
  region?: string;
  active: boolean;
  grantedBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type EmergencySeverity = 'Advisory' | 'High' | 'Critical' | 'Catastrophic';
export type EmergencyStatus = 'Active' | 'Responding' | 'Contained' | 'Resolved';

export interface EmergencyAlert {
  alertId: string;
  title: string;
  message: string;
  category: 'Flood' | 'Power' | 'Water' | 'Traffic' | 'Fire' | 'Weather' | 'Health' | 'Other';
  severity: EmergencySeverity;
  city: string;
  area: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  assignedTeam: string;
  status: EmergencyStatus;
  broadcastCount: number;
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type ProjectStatus = 'Planned' | 'In Progress' | 'Delayed' | 'Completed' | 'On Hold';

export interface ProjectMilestone {
  id: string;
  title: string;
  done: boolean;
  dueDate?: string;
}

export interface InfrastructureProject {
  projectId: string;
  title: string;
  description: string;
  departmentId: string;
  city: string;
  budgetAllocated: number;
  budgetSpent: number;
  progressPct: number;
  status: ProjectStatus;
  latitude: number;
  longitude: number;
  milestones: ProjectMilestone[];
  evidenceUrl?: string;
  isPublished: boolean;
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SlaPolicy {
  category: IssueCategory;
  resolutionHours: number;
  warningThresholdPct: number;
  escalateToRole: AdminSubRole;
  updatedBy?: string;
  updatedAtMs: number;
}

export type EscalationStatus = 'Open' | 'Acknowledged' | 'Resolved';

export interface EscalationRecord {
  escalationId: string;
  issueId: string;
  issueTitle: string;
  category: IssueCategory;
  hoursOverdue: number;
  previousOwner?: string;
  escalatedToRole: AdminSubRole;
  escalatedToName: string;
  reason: string;
  status: EscalationStatus;
  createdBy: string;
  createdAtMs: number;
}

export interface CivicPoll {
  pollId: string;
  title: string;
  question: string;
  city: string;
  options: string[];
  voteCounts: number[];
  totalVotes: number;
  status: 'Active' | 'Closed';
  closesAt?: string;
  createdBy: string;
  createdAtMs: number;
}

export interface AnnouncementRecord {
  announcementId: string;
  title: string;
  body: string;
  city: string;
  tone: 'info' | 'warning' | 'success';
  scheduledFor?: string;
  status: 'Scheduled' | 'Published' | 'Archived';
  createdBy: string;
  createdAtMs: number;
}

export interface MonthlyAnalyticalReport {
  reportTitle: string;
  periodLabel: string;
  executiveSummary: string;
  kpiNarrative: string;
  departmentPerformance: Array<{
    department: string;
    assessment: string;
    recommendedAction: string;
  }>;
  riskAreas: string[];
  budgetObservations: string[];
  nextMonthPriorities: string[];
  disclaimer: string;
}

export interface AIAnalysisResult {
  suggestedTitle: string;
  suggestedCategory: IssueCategory;
  descriptionSummary: string;
  severity: IssueSeverity;
  severityReasoning: string;
  safetyImpact: string;
  recommendedDepartment: string;
  possibleDuplicateId: string;
  duplicateReason: string;
  detectedElements: string[];
}

export interface AIAnalyticsResult {
  executiveSummary: string;
  hotspots: Array<{
    area: string;
    category: string;
    pattern: string;
    priority: IssueSeverity;
  }>;
  departmentAdvice: Array<{
    department: string;
    recommendation: string;
  }>;
  emergingRisks: string[];
}

export const ALL_CATEGORIES: IssueCategory[] = [
  'roads',
  'garbage',
  'streetlight',
  'water',
  'drainage',
  'property',
  'traffic',
  'trees',
  'other',
];

export const ALL_STATUSES: IssueStatus[] = [
  'Submitted',
  'Under Review',
  'Verified',
  'Assigned',
  'Work in Progress',
  'Resolved',
  'Closed',
  'Rejected',
  'Reopened',
];

export const ALL_SEVERITIES: IssueSeverity[] = ['Low', 'Medium', 'High', 'Critical'];

export const DEFAULT_RANKING_WEIGHTS: RankingWeights = {
  supportWeight: 0.35,
  severityWeight: 0.4,
  recencyWeight: 0.15,
  impactWeight: 0.1,
};

export const CATEGORY_TO_DEPT: Record<IssueCategory, string> = {
  roads: 'road-maintenance',
  garbage: 'sanitation',
  streetlight: 'electrical-maintenance',
  water: 'water-supply',
  drainage: 'drainage',
  property: 'public-works',
  traffic: 'road-maintenance',
  trees: 'public-works',
  other: 'public-works',
};

export const DEFAULT_SLA_HOURS: Record<IssueCategory, number> = {
  water: 12,
  streetlight: 24,
  garbage: 24,
  drainage: 36,
  traffic: 24,
  roads: 48,
  trees: 36,
  property: 72,
  other: 72,
};

export const ADMIN_ROLE_LABELS: Record<AdminSubRole, string> = {
  super_admin: 'Super Admin',
  city_admin: 'City Admin',
  department_admin: 'Department Admin',
  regional_officer: 'Regional Officer',
  field_officer: 'Field Officer',
  auditor: 'Auditor (Read-only)',
};
