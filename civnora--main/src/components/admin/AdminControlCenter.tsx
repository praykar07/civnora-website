import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Clock,
  Cpu,
  HardHat,
  LayoutDashboard,
  Loader2,
  Map as MapIcon,
  Menu,
  Moon,
  RefreshCw,
  Settings,
  Shield,
  Siren,
  Sun,
  Users,
  X,
} from 'lucide-react';
import {
  AdminRoleAssignment,
  ALL_CATEGORIES,
  AnnouncementRecord,
  AuditLogEntry,
  CityRecord,
  CivicIssue,
  CivicPoll,
  DEFAULT_SLA_HOURS,
  DepartmentRecord,
  EmergencyAlert,
  EscalationRecord,
  FeedbackRecord,
  InfrastructureProject,
  IssueCategory,
  ModerationReport,
  OfficerRecord,
  RankingWeights,
  SlaPolicy,
  SupportedLanguage,
  UserProfile,
} from '../../types';
import { fetchAdminData, fetchAllFeedback } from '../../lib/firestoreService';
import {
  evaluateIssueSla,
  fetchAdminRoles,
  fetchAnnouncements,
  fetchAuditLogs,
  fetchCitizens,
  fetchEmergencies,
  fetchEscalations,
  fetchPolls,
  fetchProjects,
  fetchSlaPolicies,
} from '../../lib/adminService';
import { OverviewSection } from './OverviewSection';
import { SmartCityMapSection } from './SmartCityMapSection';
import { AIIntelligenceSection } from './AIIntelligenceSection';
import { OfficersDeptsSection } from './OfficersDeptsSection';
import { SlaEscalationsSection } from './SlaEscalationsSection';
import { EmergencyCenterSection } from './EmergencyCenterSection';
import { InfrastructureSection } from './InfrastructureSection';
import { EngagementSection } from './EngagementSection';
import { SecurityAuditSection } from './SecurityAuditSection';
import { SettingsSection } from './SettingsSection';

export interface AdminControlCenterProps {
  user: UserProfile;
  issues: CivicIssue[];
  weights: RankingWeights;
  language?: SupportedLanguage;
  onWeightsUpdated: (w: RankingWeights) => void;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

type AdminSection =
  | 'overview'
  | 'map'
  | 'ai'
  | 'officers'
  | 'sla'
  | 'emergencies'
  | 'infrastructure'
  | 'engagement'
  | 'security'
  | 'settings';

const DEFAULT_POLICIES = ALL_CATEGORIES.reduce((acc, cat) => {
  acc[cat] = {
    category: cat,
    resolutionHours: DEFAULT_SLA_HOURS[cat],
    warningThresholdPct: 75,
    escalateToRole: cat === 'water' || cat === 'traffic' ? 'city_admin' : 'department_admin',
    updatedAtMs: Date.now(),
  };
  return acc;
}, {} as Record<IssueCategory, SlaPolicy>);

const SECTION_META: Record<AdminSection, { title: string; subtitle: string }> = {
  overview: {
    title: 'Command Center',
    subtitle: 'Live city-wide KPIs, lifecycle flow, department performance, and activity.',
  },
  map: {
    title: 'Smart City Map',
    subtitle: 'Complaints, infrastructure projects, emergencies, zones, and radial heatmaps.',
  },
  ai: {
    title: 'AI Intelligence',
    subtitle: 'Human-reviewable recommendations, duplicate clusters, hotspots, and monthly reports.',
  },
  officers: {
    title: 'Officers & Departments',
    subtitle: 'Manage municipal departments, officer accounts, dispatch assignments, and histories.',
  },
  sla: {
    title: 'SLA & Escalations',
    subtitle: 'Category deadlines, overdue detection, escalations, and resolution tracking.',
  },
  emergencies: {
    title: 'Emergency Control Center',
    subtitle: 'Broadcast severity-graded alerts, notify affected residents, and track response.',
  },
  infrastructure: {
    title: 'Infrastructure & Budget',
    subtitle: 'Track capital projects, budgets, expenditures, milestones, and public progress.',
  },
  engagement: {
    title: 'Citizen Engagement',
    subtitle: 'Manage accounts, content moderation, polls, announcements, and satisfaction ratings.',
  },
  security: {
    title: 'Security & Audit',
    subtitle: 'Role-based access control, security posture, and immutable audit trail.',
  },
  settings: {
    title: 'Platform Settings',
    subtitle: 'Smart Ranking algorithm weights, managed service cities, and cleanup tools.',
  },
};

export function AdminControlCenter({
  user,
  issues,
  weights,
  language = 'en',
  onWeightsUpdated,
  onRefresh,
  onToast,
}: AdminControlCenterProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('civnora_admin_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [cities, setCities] = useState<CityRecord[]>([]);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [officers, setOfficers] = useState<OfficerRecord[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [citizens, setCitizens] = useState<UserProfile[]>([]);
  const [totalCitizens, setTotalCitizens] = useState(0);
  const [adminRoles, setAdminRoles] = useState<AdminRoleAssignment[]>([]);
  const [slaPolicies, setSlaPolicies] = useState<Record<IssueCategory, SlaPolicy>>(DEFAULT_POLICIES);
  const [escalations, setEscalations] = useState<EscalationRecord[]>([]);
  const [emergencies, setEmergencies] = useState<EmergencyAlert[]>([]);
  const [projects, setProjects] = useState<InfrastructureProject[]>([]);
  const [polls, setPolls] = useState<CivicPoll[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [feedbackList, setFeedbackList] = useState<FeedbackRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const toggleTheme = () => {
    setDark((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('civnora_admin_theme', next ? 'dark' : 'light');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const loadAll = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    else setRefreshing(true);
    setError(null);
    try {
      const [
        baseData,
        citizenRes,
        rolesRes,
        slaRes,
        escRes,
        emgRes,
        projRes,
        pollRes,
        annRes,
        fbRes,
        logsRes,
      ] = await Promise.all([
        fetchAdminData(),
        fetchCitizens(120),
        fetchAdminRoles(),
        fetchSlaPolicies(),
        fetchEscalations(),
        fetchEmergencies(false),
        fetchProjects(),
        fetchPolls(),
        fetchAnnouncements(),
        fetchAllFeedback(),
        fetchAuditLogs(100),
      ]);
      setCities(baseData.cities);
      setDepartments(baseData.departments);
      setOfficers(baseData.officers);
      setReports(baseData.reports);
      setCitizens(citizenRes.citizens);
      setTotalCitizens(citizenRes.totalCount);
      setAdminRoles(rolesRes);
      setSlaPolicies(slaRes);
      setEscalations(escRes);
      setEmergencies(emgRes);
      setProjects(projRes);
      setPolls(pollRes);
      setAnnouncements(annRes);
      setFeedbackList(fbRes);
      setAuditLogs(logsRes.length > 0 ? logsRes : baseData.auditLogs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin datasets from Firestore.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAll(true);
  }, [loadAll]);

  const badges = useMemo(() => {
    const overdueSla = issues.filter((i) => evaluateIssueSla(i, slaPolicies).status === 'overdue').length;
    const activeEmergencies = emergencies.filter((e) => e.status !== 'Resolved').length;
    const openEngagement =
      reports.filter((r) => r.status === 'Open').length +
      feedbackList.filter((f) => f.status === 'New').length;
    return { overdueSla, activeEmergencies, openEngagement };
  }, [issues, slaPolicies, emergencies, reports, feedbackList]);

  const navItems: Array<{
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    badgeTone?: string;
  }> = [
    { id: 'overview', label: 'Command Center', icon: LayoutDashboard },
    { id: 'map', label: 'Smart City Map', icon: MapIcon },
    { id: 'ai', label: 'AI Intelligence', icon: Cpu },
    { id: 'officers', label: 'Officers & Depts', icon: Building2 },
    {
      id: 'sla',
      label: 'SLA & Escalations',
      icon: Clock,
      badge: badges.overdueSla,
      badgeTone: 'bg-amber-500 text-white',
    },
    {
      id: 'emergencies',
      label: 'Emergency Center',
      icon: Siren,
      badge: badges.activeEmergencies,
      badgeTone: 'bg-red-600 text-white',
    },
    { id: 'infrastructure', label: 'Infrastructure', icon: HardHat },
    {
      id: 'engagement',
      label: 'Engagement',
      icon: Users,
      badge: badges.openEngagement,
      badgeTone: 'bg-[#2563EB] text-white',
    },
    { id: 'security', label: 'Security & Audit', icon: Shield },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const shellBg = dark ? 'bg-slate-950 text-slate-100 border-slate-800' : 'bg-[#F8FAFC] text-[#142B4A] border-slate-200';
  const sidebarBg = dark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const defaultCity = cities[0]?.name || 'Pune';

  const renderNav = (onSelect?: () => void) => (
    <nav className="space-y-1 p-3">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = section === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setSection(item.id);
              onSelect?.();
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
              active
                ? dark
                  ? 'bg-[#2563EB]/20 text-blue-400 border border-[#2563EB]/40'
                  : 'bg-[#142B4A] text-white'
                : dark
                  ? 'text-slate-300 hover:bg-slate-800 border border-transparent'
                  : 'text-slate-600 hover:bg-slate-100 border border-transparent'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
            {Boolean(item.badge && item.badge > 0) && (
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${item.badgeTone}`}>
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className={`rounded-2xl border overflow-hidden shadow-sm min-h-[760px] flex ${shellBg}`}>
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:flex lg:flex-col w-60 shrink-0 border-r ${sidebarBg}`}>
        <div className={`px-4 py-4 border-b ${dark ? 'border-slate-800' : 'border-slate-200'}`}>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#142B4A] text-white flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-xs font-bold truncate">CivNora Control</div>
              <div className={`text-[10px] ${muted} truncate`}>Super Admin · {user.displayName}</div>
            </div>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">{renderNav()}</div>
        <div className={`px-4 py-3 border-t text-[10px] ${muted} ${dark ? 'border-slate-800' : 'border-slate-200'}`}>
          Connected to live Firestore · {issues.length} complaints
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="lg:hidden fixed inset-0 z-[60] bg-slate-950/60 flex"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className={`w-64 h-full border-r flex flex-col ${sidebarBg}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`px-4 py-3.5 border-b flex items-center justify-between ${dark ? 'border-slate-800' : 'border-slate-200'}`}>
              <span className="font-display text-sm font-bold flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#2563EB]" /> Admin Menu
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1 rounded-lg"
                aria-label="Close admin menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{renderNav(() => setMobileNavOpen(false))}</div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className={`px-4 sm:px-6 py-4 border-b flex flex-wrap items-center justify-between gap-3 ${sidebarBg}`}>
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin navigation"
              className={`lg:hidden p-2 rounded-lg border ${dark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'}`}
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold truncate">
                {SECTION_META[section].title}
              </h1>
              <p className={`text-xs truncate ${muted}`}>{SECTION_META[section].subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle admin dark mode"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                dark
                  ? 'border-slate-700 bg-slate-800 text-amber-400 hover:bg-slate-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{dark ? 'Light' : 'Dark'}</span>
            </button>
            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => {
                onRefresh();
                loadAll(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-60 transition-colors ${
                dark
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 p-4 sm:p-6 overflow-y-auto">
          {error && (
            <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 flex items-center gap-2.5 text-xs text-red-500">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-24 flex flex-col items-center justify-center gap-3 text-xs">
              <Loader2 className="w-7 h-7 animate-spin text-[#2563EB]" />
              <span className={muted}>Loading live municipal command data…</span>
            </div>
          ) : (
            <>
              {section === 'overview' && (
                <OverviewSection
                  issues={issues}
                  totalCitizens={totalCitizens}
                  departments={departments}
                  emergencies={emergencies}
                  logs={auditLogs}
                  slaPolicies={slaPolicies}
                  dark={dark}
                  onJumpToEmergencies={() => setSection('emergencies')}
                  onJumpToSla={() => setSection('sla')}
                />
              )}
              {section === 'map' && (
                <SmartCityMapSection
                  issues={issues}
                  projects={projects}
                  emergencies={emergencies}
                  cities={cities}
                  dark={dark}
                />
              )}
              {section === 'ai' && (
                <AIIntelligenceSection
                  issues={issues}
                  totalCitizens={totalCitizens}
                  departments={departments}
                  emergencies={emergencies}
                  projects={projects}
                  feedbackList={feedbackList}
                  slaPolicies={slaPolicies}
                  language={language}
                  dark={dark}
                  onToast={onToast}
                />
              )}
              {section === 'officers' && (
                <OfficersDeptsSection
                  actorId={user.uid}
                  cities={cities}
                  departments={departments}
                  officers={officers}
                  issues={issues}
                  logs={auditLogs}
                  dark={dark}
                  onReload={() => loadAll(false)}
                  onRefreshIssues={onRefresh}
                  onToast={onToast}
                />
              )}
              {section === 'sla' && (
                <SlaEscalationsSection
                  actorId={user.uid}
                  issues={issues}
                  slaPolicies={slaPolicies}
                  escalations={escalations}
                  dark={dark}
                  onReload={() => loadAll(false)}
                  onToast={onToast}
                />
              )}
              {section === 'emergencies' && (
                <EmergencyCenterSection
                  actorId={user.uid}
                  emergencies={emergencies}
                  citizens={citizens}
                  defaultCity={defaultCity}
                  dark={dark}
                  onReload={() => loadAll(false)}
                  onToast={onToast}
                />
              )}
              {section === 'infrastructure' && (
                <InfrastructureSection
                  actorId={user.uid}
                  projects={projects}
                  departments={departments}
                  defaultCity={defaultCity}
                  dark={dark}
                  onReload={() => loadAll(false)}
                  onToast={onToast}
                />
              )}
              {section === 'engagement' && (
                <EngagementSection
                  actorId={user.uid}
                  citizens={citizens}
                  reports={reports}
                  polls={polls}
                  announcements={announcements}
                  feedbackList={feedbackList}
                  defaultCity={defaultCity}
                  dark={dark}
                  onReload={() => loadAll(false)}
                  onRefreshIssues={onRefresh}
                  onToast={onToast}
                />
              )}
              {section === 'security' && (
                <SecurityAuditSection
                  actorId={user.uid}
                  adminRoles={adminRoles}
                  departments={departments}
                  auditLogs={auditLogs}
                  dark={dark}
                  onReload={() => loadAll(false)}
                  onToast={onToast}
                />
              )}
              {section === 'settings' && (
                <SettingsSection
                  actorId={user.uid}
                  issues={issues}
                  cities={cities}
                  weights={weights}
                  dark={dark}
                  onWeightsUpdated={onWeightsUpdated}
                  onReload={() => loadAll(false)}
                  onRefreshIssues={onRefresh}
                  onToast={onToast}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
