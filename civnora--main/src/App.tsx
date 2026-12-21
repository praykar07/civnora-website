import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ClipboardList,
  Compass,
  Globe,
  Home,
  Loader2,
  LocateFixed,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageSquareHeart,
  PlusCircle,
  Search,
  Shield,
  ShieldCheck,
  Siren,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import {
  ALL_CATEGORIES,
  ALL_SEVERITIES,
  ALL_STATUSES,
  AppNotification,
  CivicIssue,
  DEFAULT_RANKING_WEIGHTS,
  DepartmentRecord,
  EmergencyAlert,
  IssueCategory,
  IssueSeverity,
  IssueStatus,
  NavView,
  RankingMode,
  RankingWeights,
  SupportedLanguage,
  UserPrivateInfo,
  UserProfile,
} from './types';
import { LANGUAGES, TRANSLATIONS } from './i18n/translations';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  ensureUserProfile,
  fetchAdminData,
  fetchRankingWeights,
  fetchUserLikedAndFollowedIds,
  mapIssueDoc,
  markNotificationRead,
  toggleIssueFollow,
  toggleIssueSupport,
} from './lib/firestoreService';
import { DEFAULT_DEPARTMENTS, HERO_BANNER_IMAGE } from './data/demoIssues';
import { haversineMeters, sortIssuesByMode } from './lib/ranking';
import { detectBrowserLocation, GeoDetectError } from './lib/geoUtils';
import { ErrorBoundary } from './components/ErrorBoundary';
import { IssueCard, isHighPriorityRedAlert } from './components/IssueCard';
import { AuthModal } from './components/AuthModal';
import { GoogleIssueMap } from './components/GoogleIssueMap';
import { PickedPlaceDetails } from './components/GoogleLocationPicker';
import { ReportIssueView } from './components/ReportIssueView';
import { IssueDetailModal } from './components/IssueDetailModal';
import { AuthorityDashboard } from './components/AuthorityDashboard';
import { AdminControlCenter } from './components/admin/AdminControlCenter';
import { fetchEmergencies } from './lib/adminService';
import { CivicHealthPanel } from './components/CivicHealthPanel';
import { ProfileView } from './components/ProfileView';
import { FeedbackView } from './components/FeedbackView';
import { CivNoraChatbot } from './components/CivNoraChatbot';

const LANG_STORAGE_KEY = 'smartcity_connect_lang';

function readInitialLanguage(): SupportedLanguage {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY) as SupportedLanguage | null;
    if (saved && saved in TRANSLATIONS) return saved;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

function SmartCityApp() {
  const [language, setLanguage] = useState<SupportedLanguage>(readInitialLanguage);
  const t = TRANSLATIONS[language];

  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userPrivate, setUserPrivate] = useState<UserPrivateInfo | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [staffLoginMode, setStaffLoginMode] = useState(false);
  const pendingStaffRedirectRef = useRef(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const [activeView, setActiveView] = useState<NavView>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [liveIssues, setLiveIssues] = useState<CivicIssue[]>([]);
  const [departments, setDepartments] = useState<DepartmentRecord[]>(DEFAULT_DEPARTMENTS);
  const [rankingWeights, setRankingWeights] = useState<RankingWeights>(DEFAULT_RANKING_WEIGHTS);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [followedIds, setFollowedIds] = useState<Set<string>>(new Set());
  const [activeEmergencies, setActiveEmergencies] = useState<EmergencyAlert[]>([]);
  const [dismissedEmergencyIds, setDismissedEmergencyIds] = useState<Set<string>>(new Set());
  const [refreshTick, setRefreshTick] = useState(0);

  // Explore filters & ranking
  const [rankingMode, setRankingMode] = useState<RankingMode>('smart');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<IssueCategory | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<IssueStatus | 'ALL'>('ALL');
  const [severityFilter, setSeverityFilter] = useState<IssueSeverity | 'ALL'>('ALL');
  const [cityFilter, setCityFilter] = useState<string>('ALL');

  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Live GPS location state
  const [liveLocation, setLiveLocation] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
    label?: string;
  } | null>(null);
  const [locatingLive, setLocatingLive] = useState(false);
  const [watchId, setWatchId] = useState<number | null>(null);
  const [mapRecenterKey, setMapRecenterKey] = useState(0);
  const [sortByNearest, setSortByNearest] = useState(false);
  const autoLocatedMapRef = useRef(false);

  const showToast = (msg: string) => {
    let display = msg;
    if (msg.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(msg) as { error?: string; operationType?: string; path?: string };
        if (parsed?.error) {
          display = parsed.path
            ? `Action denied: ${parsed.error} (${parsed.operationType || 'write'} on ${parsed.path})`
            : parsed.error;
        }
      } catch {
        // leave as-is if not valid JSON
      }
    }
    setToast(display);
    setTimeout(() => {
      setToast((curr) => (curr === display ? null : curr));
    }, 4500);
  };

  const handleLanguageChange = (next: SupportedLanguage) => {
    setLanguage(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  // Stop live GPS watch cleanly on unmount
  useEffect(() => {
    return () => {
      if (watchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [watchId]);

  // Listen for Google Maps quota/auth errors globally
  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Discrete Staff / Admin login access via ?admin=1, #admin, or Ctrl+Shift+A / Cmd+Shift+A
  useEffect(() => {
    const openAdminEntry = () => {
      if (userProfile?.role === 'admin') {
        setActiveView('admin');
        return;
      }
      if (userProfile?.role === 'officer') {
        setActiveView('authority');
        return;
      }
      setStaffLoginMode(true);
      setAuthModalOpen(true);
    };

    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === '1' || window.location.hash === '#admin') {
      openAdminEntry();
      // Clean URL parameter without reloading so the citizen URL stays tidy
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, '', cleanUrl);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        openAdminEntry();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [userProfile?.role]);

  const stopLiveLocation = () => {
    if (watchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
      setWatchId(null);
    }
    setLiveLocation(null);
    setSortByNearest(false);
    showToast('Live location tracking stopped.');
  };

  const handleSelectMapLocation = (details: PickedPlaceDetails) => {
    if (watchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
      setWatchId(null);
    }
    const label = details.formattedAddress || details.city || '';
    setLiveLocation({
      lat: details.lat,
      lng: details.lng,
      label: label || undefined,
    });
    setMapRecenterKey((k) => k + 1);
    showToast(label ? `Location set to ${label.split(',').slice(0, 2).join(', ')}.` : 'Selected location pinned on map.');
  };

  const clearSelectedLocation = () => {
    if (watchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
      setWatchId(null);
    }
    setLiveLocation(null);
    setSortByNearest(false);
  };

  const startLiveLocation = async (centerMap = true) => {
    setLocatingLive(true);
    try {
      const result = await detectBrowserLocation();
      setLiveLocation({
        lat: result.lat,
        lng: result.lng,
        accuracy: result.accuracy,
      });
      if (centerMap) setMapRecenterKey((k) => k + 1);
      showToast(
        result.usedFallback
          ? `Live network location active (±${result.accuracy || '—'} m).`
          : `Live GPS active (±${result.accuracy || '—'} m).`,
      );

      // Reverse-geocode via server-side Google Maps proxy
      try {
        const resp = await fetch(
          `/api/maps/reverse-geocode?lat=${encodeURIComponent(String(result.lat))}&lng=${encodeURIComponent(String(result.lng))}`,
        );
        if (resp.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        } else if (resp.ok) {
          const data = (await resp.json()) as { formattedAddress?: string };
          if (data.formattedAddress) {
            const label = data.formattedAddress.split(',').slice(0, 3).join(', ');
            setLiveLocation({
              lat: result.lat,
              lng: result.lng,
              accuracy: result.accuracy,
              label,
            });
          }
        }
      } catch {
        // Keep exact coordinates even if address lookup fails
      }

      // Attach continuous tracking only after initial fix succeeds
      if (watchId === null && navigator.geolocation?.watchPosition) {
        const id = navigator.geolocation.watchPosition(
          (pos) => {
            const lat = Number(pos.coords.latitude.toFixed(6));
            const lng = Number(pos.coords.longitude.toFixed(6));
            const accuracy = Math.round(pos.coords.accuracy || 0);
            setLiveLocation((prev) => ({ lat, lng, accuracy, label: prev?.label }));
          },
          () => undefined,
          { enableHighAccuracy: !result.usedFallback, maximumAge: 15000, timeout: 15000 },
        );
        setWatchId(id);
      }
    } catch (err) {
      const geoErr = err as GeoDetectError;
      showToast(geoErr?.message || 'Unable to acquire your live location right now.');
    } finally {
      setLocatingLive(false);
    }
  };

  // Automatically detect live location the first time Map View is opened
  useEffect(() => {
    if (activeView === 'map' && !autoLocatedMapRef.current) {
      autoLocatedMapRef.current = true;
      if (!liveLocation) {
        void startLiveLocation(true);
      }
    }
  }, [activeView, liveLocation]);

  // Auth readiness listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUserProfile(null);
        setUserPrivate(null);
        setLiveIssues([]);
        setNotifications([]);
        setLikedIds(new Set());
        setFollowedIds(new Set());
        setActiveEmergencies([]);
        setAuthReady(true);
        return;
      }

      try {
        const { profile, privateInfo } = await ensureUserProfile(
          fbUser.uid,
          fbUser.displayName || fbUser.email?.split('@')[0] || 'Citizen',
          fbUser.email || '',
          fbUser.photoURL,
          fbUser.emailVerified,
          language,
        );
        setUserProfile(profile);
        setUserPrivate(privateInfo);
        if (pendingStaffRedirectRef.current) {
          pendingStaffRedirectRef.current = false;
          if (profile.role === 'admin') {
            setActiveView('admin');
            showToast('Welcome back, Admin Dashboard unlocked.');
          } else if (profile.role === 'officer') {
            setActiveView('authority');
            showToast('Welcome back, Authority Portal unlocked.');
          } else {
            showToast('This account does not have staff or administrator privileges.');
          }
        }
      } catch (err) {
        console.error('Failed to sync user profile:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Load ranking weights & departments once signed in
  useEffect(() => {
    if (!authReady || !userProfile?.uid) return;
    fetchRankingWeights().then((w) => {
      if (w) setRankingWeights(w);
    });
    fetchAdminData().then((d) => {
      if (d.departments.length > 0) setDepartments(d.departments);
    });
  }, [authReady, userProfile?.uid, refreshTick]);

  // Live Firestore issues subscription (gated strictly on authReady && userProfile)
  useEffect(() => {
    if (!authReady || !userProfile?.uid) return;
    const issuesPath = 'issues';
    const q = query(
      collection(db, issuesPath),
      where('status', 'in', ALL_STATUSES),
      limit(60),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => mapIssueDoc(d.id, d.data() as Record<string, unknown>));
        setLiveIssues(items);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, issuesPath);
      },
    );
    return unsub;
  }, [authReady, userProfile?.uid, refreshTick]);

  // Sync user's liked & followed IDs for loaded issues
  useEffect(() => {
    if (!userProfile?.uid || liveIssues.length === 0) return;
    fetchUserLikedAndFollowedIds(
      liveIssues.map((i) => i.issueId),
      userProfile.uid,
    ).then(({ liked, followed }) => {
      setLikedIds(liked);
      setFollowedIds(followed);
    });
  }, [userProfile?.uid, liveIssues.length, refreshTick]);

  // Live notifications subscription scoped strictly to userId == request.auth.uid
  useEffect(() => {
    if (!authReady || !userProfile?.uid) return;
    const uid = userProfile.uid;
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setNotifications(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              notificationId: d.id,
              userId: String(data.userId),
              senderId: String(data.senderId),
              title: String(data.title),
              message: String(data.message),
              issueId: data.issueId ? String(data.issueId) : undefined,
              isRead: Boolean(data.isRead),
              createdAtMs:
                data.createdAt && typeof data.createdAt === 'object' && 'seconds' in data.createdAt
                  ? Number(data.createdAt.seconds) * 1000
                  : Date.now(),
            };
          }),
        );
      },
      (err) => {
        console.warn('Notifications listener error:', err);
      },
    );
    return unsub;
  }, [authReady, userProfile?.uid]);

  // Show real live Firestore issues only (no sample/demo fallback records)
  const activeIssues = liveIssues;

  const rankedIssues = useMemo(
    () => sortIssuesByMode(activeIssues, rankingMode, rankingWeights),
    [activeIssues, rankingMode, rankingWeights],
  );

  const uniqueCities = useMemo(() => {
    const s = new Set<string>();
    activeIssues.forEach((i) => s.add(i.city));
    return Array.from(s).sort();
  }, [activeIssues]);

  const getDistance = (issue: CivicIssue): number | undefined => {
    if (!liveLocation) return undefined;
    return haversineMeters(liveLocation.lat, liveLocation.lng, issue.latitude, issue.longitude);
  };

  const nearbyIssues = useMemo(() => {
    if (!liveLocation) return [];
    return [...activeIssues]
      .filter((i) => i.status !== 'Rejected')
      .sort((a, b) => (getDistance(a) ?? 0) - (getDistance(b) ?? 0))
      .slice(0, 3);
  }, [activeIssues, liveLocation]);

  const filteredIssues = useMemo(() => {
    const base = rankedIssues.filter((i) => {
      if (categoryFilter !== 'ALL' && i.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && i.status !== statusFilter) return false;
      if (severityFilter !== 'ALL' && i.severity !== severityFilter) return false;
      if (cityFilter !== 'ALL' && i.city !== cityFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          i.title.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q) ||
          i.address.toLowerCase().includes(q) ||
          i.city.toLowerCase().includes(q)
        );
      }
      return true;
    });
    if (sortByNearest && liveLocation) {
      return [...base].sort((a, b) => (getDistance(a) ?? 0) - (getDistance(b) ?? 0));
    }
    return base;
  }, [rankedIssues, categoryFilter, statusFilter, severityFilter, cityFilter, searchQuery, sortByNearest, liveLocation]);

  const kpis = useMemo(() => {
    const total = activeIssues.length;
    const resolved = activeIssues.filter((i) => i.status === 'Resolved' || i.status === 'Closed').length;
    const pending = activeIssues.filter((i) => i.status !== 'Resolved' && i.status !== 'Closed' && i.status !== 'Rejected').length;
    const critical = activeIssues.filter((i) => (i.severity === 'Critical' || i.isEmergency) && i.status !== 'Resolved' && i.status !== 'Closed').length;
    return { total, resolved, pending, critical };
  }, [activeIssues]);

  const trendingIssues = useMemo(
    () =>
      [...activeIssues]
        .filter((i) => i.status !== 'Resolved' && i.status !== 'Closed' && i.status !== 'Rejected')
        .sort((a, b) => b.likeCount - a.likeCount)
        .slice(0, 6),
    [activeIssues],
  );

  const myComplaints = useMemo(() => {
    if (!userProfile) return [];
    return activeIssues.filter((i) => i.reporterId === userProfile.uid);
  }, [activeIssues, userProfile]);

  const selectedIssue = useMemo(
    () => activeIssues.find((i) => i.issueId === selectedIssueId) || null,
    [activeIssues, selectedIssueId],
  );

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const isStaff = userProfile?.role === 'officer' || userProfile?.role === 'admin';
  const isAdmin = userProfile?.role === 'admin';

  // Fetch live active emergency alerts for authenticated users
  useEffect(() => {
    if (!authReady || !userProfile) return;
    let cancelled = false;
    fetchEmergencies(true)
      .then((list) => {
        if (!cancelled) setActiveEmergencies(list);
      })
      .catch(() => {
        if (!cancelled) setActiveEmergencies([]);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, userProfile, refreshTick]);

  // Ensure restricted views never stay mounted if signed out or lacking role
  useEffect(() => {
    if (!authReady) return;
    if (activeView === 'admin' && !isAdmin) setActiveView('home');
    if (activeView === 'authority' && !isStaff) setActiveView('home');
  }, [authReady, activeView, isAdmin, isStaff]);

  const handleToggleLike = async (issue: CivicIssue) => {
    if (!userProfile) {
      setAuthModalOpen(true);
      return;
    }
    const currentlyLiked = likedIds.has(issue.issueId);
    try {
      const res = await toggleIssueSupport(issue, userProfile.uid, currentlyLiked, rankingWeights);
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (res.liked) next.add(issue.issueId);
        else next.delete(issue.issueId);
        return next;
      });
      showToast(res.liked ? 'Support added (+2 civic points).' : 'Support removed.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update support.');
    }
  };

  const handleToggleFollow = async (issue: CivicIssue) => {
    if (!userProfile) {
      setAuthModalOpen(true);
      return;
    }
    const currentlyFollowing = followedIds.has(issue.issueId);
    try {
      const res = await toggleIssueFollow(issue, userProfile.uid, currentlyFollowing);
      setFollowedIds((prev) => {
        const next = new Set(prev);
        if (res.following) next.add(issue.issueId);
        else next.delete(issue.issueId);
        return next;
      });
      showToast(res.following ? 'Following this complaint for status updates.' : 'Unfollowed complaint.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update follow status.');
    }
  };

  const navItems: Array<{ id: NavView; label: string; icon: typeof Home; badge?: number }> = [
    { id: 'home', label: t.nav.home, icon: Home },
    { id: 'explore', label: t.nav.explore, icon: Compass },
    { id: 'report', label: t.nav.report, icon: PlusCircle },
    { id: 'map', label: t.nav.map, icon: MapIcon },
    { id: 'trending', label: t.nav.trending, icon: TrendingUp },
    { id: 'my-complaints', label: t.nav.myComplaints, icon: ClipboardList },
    { id: 'notifications', label: t.nav.notifications, icon: Bell, badge: unreadCount },
    { id: 'feedback', label: t.nav.feedback, icon: MessageSquareHeart },
    { id: 'profile', label: t.nav.profile, icon: User },
    ...(isStaff ? [{ id: 'authority' as NavView, label: t.nav.authority, icon: ShieldCheck }] : []),
    ...(isAdmin ? [{ id: 'admin' as NavView, label: 'Admin Dashboard', icon: Shield }] : []),
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#142B4A] flex flex-col">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <div className="flex flex-1 min-h-0">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 bg-[#142B4A] text-white shrink-0 sticky top-0 h-screen">
        <div className="px-4 py-4 border-b border-white/10">
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="w-full rounded-xl bg-white px-2.5 py-2 shadow-sm hover:opacity-95 transition-opacity flex items-center justify-center"
            aria-label={t.brandName}
          >
            <img
              src="/assets/aistudio/8f3ae32c-294c-4568-97ab-e9e5ed9d0409_cde4fab0.png"
              alt={t.brandName}
              className="h-24 w-auto max-w-full object-contain mix-blend-multiply"
            />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 ? (
                  <span className="font-mono text-[11px] font-bold bg-[#DC2626] text-white px-1.5 py-0.5 rounded-md tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          {userProfile ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{userProfile.displayName}</div>
                <div className="text-[11px] text-slate-300 capitalize">
                  {userProfile.role} · <span className="font-mono tabular-nums">{userProfile.civicPoints} pts</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
                title={t.auth.signOut}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="w-full py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors"
            >
              {t.auth.signIn}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-[#0E2038]/60" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="w-72 max-w-[85vw] h-full bg-[#142B4A] text-white p-4 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
              <button
                type="button"
                onClick={() => {
                  setActiveView('home');
                  setMobileMenuOpen(false);
                }}
                className="rounded-xl bg-white px-2.5 py-1.5 shadow-sm flex items-center justify-center"
                aria-label={t.brandName}
              >
                <img
                  src="/assets/aistudio/8f3ae32c-294c-4568-97ab-e9e5ed9d0409_cde4fab0.png"
                  alt={t.brandName}
                  className="h-12 w-auto object-contain mix-blend-multiply"
                />
              </button>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 text-slate-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                      activeView === item.id ? 'bg-[#2563EB] text-white' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            {userProfile ? (
              <button
                type="button"
                onClick={() => {
                  signOut(auth);
                  setMobileMenuOpen(false);
                }}
                className="w-full py-2.5 rounded-lg bg-white/10 text-white text-sm font-medium"
              >
                {t.auth.signOut}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAuthModalOpen(true);
                }}
                className="w-full py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold"
              >
                {t.auth.signIn}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: single-row clean header */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#142B4A] hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveView('home')}
              className="lg:hidden flex items-center shrink-0"
              aria-label={t.brandName}
            >
              <img
                src="/assets/aistudio/8f3ae32c-294c-4568-97ab-e9e5ed9d0409_cde4fab0.png"
                alt={t.brandName}
                className="h-11 w-auto object-contain mix-blend-multiply"
              />
            </button>
            <span className="hidden lg:inline font-display font-semibold text-sm text-slate-600 whitespace-nowrap">
              {navItems.find((n) => n.id === activeView)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Live GPS Location Button */}
            <button
              type="button"
              onClick={() => (liveLocation ? stopLiveLocation() : startLiveLocation(true))}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                liveLocation
                  ? 'border-[#0D9488] bg-teal-50 text-[#0D9488]'
                  : 'border-slate-200 bg-slate-50 text-[#142B4A] hover:bg-slate-100'
              }`}
              title={liveLocation?.label || 'Enable live GPS location'}
            >
              {locatingLive ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden md:inline max-w-[140px] truncate">
                {liveLocation ? liveLocation.label || 'Live GPS On' : 'Live Location'}
              </span>
            </button>

            {/* Global Language Selector */}
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-[#142B4A]">
              <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value as SupportedLanguage)}
                className="bg-transparent focus:outline-none cursor-pointer"
                aria-label="Select language"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => setActiveView('report')}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">{t.nav.report}</span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-[1440px] w-full mx-auto space-y-8">
          {activeView !== 'admin' &&
            activeEmergencies
              .filter((e) => !dismissedEmergencyIds.has(e.alertId))
              .slice(0, 2)
              .map((alert) => (
                <div
                  key={alert.alertId}
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 flex items-start justify-between gap-3 text-red-900"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Siren className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
                    <div className="min-w-0 text-xs">
                      <div className="font-bold flex flex-wrap items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-[#DC2626] text-white text-[10px] uppercase">
                          {alert.severity}
                        </span>
                        <span>{alert.title}</span>
                        {alert.area && (
                          <span className="font-normal text-red-700">· {alert.area}, {alert.city}</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-red-800 leading-relaxed">{alert.message}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss emergency alert"
                    onClick={() =>
                      setDismissedEmergencyIds((prev) => new Set(prev).add(alert.alertId))
                    }
                    className="p-1 rounded-lg text-red-500 hover:bg-red-100 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}

          {/* HOME DASHBOARD */}
          {activeView === 'home' && (
            <div className="space-y-8">
              {/* Hero Split */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7 bg-[#142B4A] text-white rounded-xl p-8 flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight [text-wrap:balance]">
                      {t.hero.title}
                    </h1>
                    <p className="text-sm sm:text-base text-slate-200 max-w-2xl leading-relaxed">
                      {t.hero.subtitle}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveView('report')}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      <PlusCircle className="w-4 h-4" />
                      {t.hero.reportCta}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveView('explore')}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      {t.hero.exploreCta}
                    </button>
                  </div>
                </div>
                <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 bg-slate-200 min-h-[240px]">
                  <img
                    src={HERO_BANNER_IMAGE}
                    alt="Clean modern smart city avenue"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </section>

              {/* Full-width 4-column KPI strip */}
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: t.stats.totalReported, value: kpis.total, color: 'text-[#142B4A]' },
                  { label: t.stats.resolved, value: kpis.resolved, color: 'text-[#16A34A]' },
                  { label: t.stats.pending, value: kpis.pending, color: 'text-[#D97706]' },
                  { label: t.stats.critical, value: kpis.critical, color: 'text-[#DC2626]' },
                ].map((stat) => (
                  <div key={stat.label} className="bg-white border border-slate-200 rounded-xl p-5">
                    <div className="text-xs font-medium text-slate-500">{stat.label}</div>
                    <div className={`mt-2 font-mono text-3xl font-bold tabular-nums ${stat.color}`}>
                      {stat.value}
                    </div>
                  </div>
                ))}
              </section>

              {/* City Civic Health Index */}
              {activeIssues.length > 0 && <CivicHealthPanel issues={activeIssues} t={t} />}

              {/* Nearby Active Issues (Live GPS) */}
              {liveLocation && nearbyIssues.length > 0 && (
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#142B4A]">{t.sections.nearbyIssues}</h2>
                      <p className="text-xs text-slate-500">
                        Sorted from your live location{liveLocation.label ? ` (${liveLocation.label})` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveView('map')}
                      className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                    >
                      View on map →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {nearbyIssues.map((issue) => (
                      <IssueCard
                        key={issue.issueId}
                        issue={issue}
                        distanceMeters={getDistance(issue)}
                        liked={likedIds.has(issue.issueId)}
                        followed={followedIds.has(issue.issueId)}
                        weights={rankingWeights}
                        t={t}
                        onSelect={(i) => setSelectedIssueId(i.issueId)}
                        onToggleLike={handleToggleLike}
                        onToggleFollow={handleToggleFollow}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Trending Issues */}
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="font-display text-xl font-bold text-[#142B4A]">{t.sections.trendingNow}</h2>
                  <button
                    type="button"
                    onClick={() => setActiveView('trending')}
                    className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                  >
                    View all trending →
                  </button>
                </div>
                {trendingIssues.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
                    <p className="text-sm text-slate-600">
                      {userProfile
                        ? 'No active civic issues have been reported yet. Be the first to report an issue in your area.'
                        : 'Sign in to view live civic reports and submit issues from your neighborhood.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => (userProfile ? setActiveView('report') : setAuthModalOpen(true))}
                      className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold"
                    >
                      {userProfile ? t.hero.reportCta : t.auth.signIn}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {trendingIssues.slice(0, 3).map((issue, idx) => (
                      <IssueCard
                        key={issue.issueId}
                        issue={issue}
                        rankIndex={idx}
                        distanceMeters={getDistance(issue)}
                        liked={likedIds.has(issue.issueId)}
                        followed={followedIds.has(issue.issueId)}
                        weights={rankingWeights}
                        t={t}
                        onSelect={(i) => setSelectedIssueId(i.issueId)}
                        onToggleLike={handleToggleLike}
                        onToggleFollow={handleToggleFollow}
                      />
                    ))}
                  </div>
                )}
              </section>

              {/* Recently Reported */}
              {activeIssues.length > 0 && (
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="font-display text-xl font-bold text-[#142B4A]">{t.sections.recentReports}</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setRankingMode('newest');
                        setActiveView('explore');
                      }}
                      className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                    >
                      Explore feed →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {sortIssuesByMode(activeIssues, 'newest', rankingWeights).slice(0, 3).map((issue) => (
                      <IssueCard
                        key={issue.issueId}
                        issue={issue}
                        liked={likedIds.has(issue.issueId)}
                        followed={followedIds.has(issue.issueId)}
                        weights={rankingWeights}
                        t={t}
                        onSelect={(i) => setSelectedIssueId(i.issueId)}
                        onToggleLike={handleToggleLike}
                        onToggleFollow={handleToggleFollow}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* EXPLORE ISSUES */}
          {activeView === 'explore' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="font-display text-2xl font-bold text-[#142B4A]">{t.nav.explore}</h1>
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
                  {(['smart', 'supported', 'newest', 'priority'] as RankingMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setSortByNearest(false);
                        setRankingMode(mode);
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        !sortByNearest && rankingMode === mode
                          ? 'bg-white text-[#142B4A] shadow-sm'
                          : 'text-slate-600 hover:text-[#142B4A]'
                      }`}
                    >
                      {t.ranking[mode]}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      if (!liveLocation) startLiveLocation(false);
                      setSortByNearest(true);
                    }}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      sortByNearest
                        ? 'bg-white text-[#2563EB] shadow-sm'
                        : 'text-slate-600 hover:text-[#142B4A]'
                    }`}
                  >
                    <LocateFixed className="w-3.5 h-3.5" />
                    Nearest
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="relative sm:col-span-2 lg:col-span-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.sections.searchPlaceholder}
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
                <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value as IssueCategory | 'ALL')} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                  <option value="ALL">All categories</option>
                  {ALL_CATEGORIES.map((c) => <option key={c} value={c}>{t.categories[c]}</option>)}
                </select>
                <select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                  <option value="ALL">All cities</option>
                  {uniqueCities.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as IssueStatus | 'ALL')} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                  <option value="ALL">All statuses</option>
                  {ALL_STATUSES.map((s) => <option key={s} value={s}>{t.statuses[s]}</option>)}
                </select>
                <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value as IssueSeverity | 'ALL')} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                  <option value="ALL">All severities</option>
                  {ALL_SEVERITIES.map((s) => <option key={s} value={s}>{t.severities[s]}</option>)}
                </select>
              </div>

              {filteredIssues.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
                  <p className="text-sm text-slate-500">{t.sections.noIssuesFound}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCategoryFilter('ALL');
                      setStatusFilter('ALL');
                      setSeverityFilter('ALL');
                      setCityFilter('ALL');
                    }}
                    className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold text-[#142B4A]"
                  >
                    Clear Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {filteredIssues.map((issue, idx) => (
                    <IssueCard
                      key={issue.issueId}
                      issue={issue}
                      rankIndex={idx}
                      distanceMeters={getDistance(issue)}
                      liked={likedIds.has(issue.issueId)}
                      followed={followedIds.has(issue.issueId)}
                      weights={rankingWeights}
                      t={t}
                      onSelect={(i) => setSelectedIssueId(i.issueId)}
                      onToggleLike={handleToggleLike}
                      onToggleFollow={handleToggleFollow}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* REPORT AN ISSUE */}
          {activeView === 'report' && (
            <ReportIssueView
              issues={activeIssues}
              user={userProfile}
              language={language}
              weights={rankingWeights}
              liveLocation={liveLocation}
              t={t}
              onRequireAuth={() => setAuthModalOpen(true)}
              onCreated={(created) => {
                showToast('Issue submitted! (+10 civic points)');
                setSelectedIssueId(created.issueId);
                setActiveView('explore');
                setRefreshTick((x) => x + 1);
              }}
              onSupportExisting={(existing) => {
                handleToggleLike(existing);
                setSelectedIssueId(existing.issueId);
              }}
            />
          )}

          {/* MAP VIEW */}
          {activeView === 'map' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#142B4A]">{t.nav.map}</h1>
                  <p className="text-sm text-slate-600">
                    {liveLocation
                      ? liveLocation.accuracy
                        ? `Live GPS active${liveLocation.label ? ` · ${liveLocation.label}` : ''} (±${liveLocation.accuracy} m)`
                        : `Showing area: ${liveLocation.label || `${liveLocation.lat.toFixed(4)}, ${liveLocation.lng.toFixed(4)}`}`
                      : locatingLive
                        ? 'Detecting your live location… or search for any place below.'
                        : 'Search for any location below or use your live GPS location.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void startLiveLocation(true)}
                    disabled={locatingLive}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-70"
                  >
                    {locatingLive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LocateFixed className="w-3.5 h-3.5" />}
                    {watchId !== null ? 'Center on Me' : 'Use My Live Location'}
                  </button>
                  {liveLocation && (
                    <button
                      type="button"
                      onClick={watchId !== null ? stopLiveLocation : clearSelectedLocation}
                      className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap"
                    >
                      {watchId !== null ? 'Stop GPS' : 'Clear Location'}
                    </button>
                  )}
                  <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value as IssueCategory | 'ALL')} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                    <option value="ALL">All categories</option>
                    {ALL_CATEGORIES.map((c) => <option key={c} value={c}>{t.categories[c]}</option>)}
                  </select>
                </div>
              </div>
              <GoogleIssueMap
                issues={activeIssues.filter((i) => categoryFilter === 'ALL' || i.category === categoryFilter)}
                userLocation={liveLocation}
                recenterKey={mapRecenterKey}
                locating={locatingLive}
                heightClass="h-[560px]"
                t={t}
                onSelectIssue={(i) => setSelectedIssueId(i.issueId)}
                onSelectLocation={handleSelectMapLocation}
                onRequestLiveLocation={() => void startLiveLocation(true)}
              />
              {liveLocation && nearbyIssues.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="text-xs font-semibold text-[#142B4A]">Closest Reported Issues to Selected Location</div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    {nearbyIssues.map((i) => {
                      const isRedAlert = isHighPriorityRedAlert(i);
                      return (
                        <button
                          key={i.issueId}
                          type="button"
                          onClick={() => setSelectedIssueId(i.issueId)}
                          className={`text-left p-3 rounded-lg border transition-colors ${
                            isRedAlert
                              ? 'bg-red-50 border-red-300 hover:border-red-400'
                              : 'border-slate-200 hover:border-[#2563EB]'
                          }`}
                        >
                          <div className={`font-semibold line-clamp-1 ${isRedAlert ? 'text-[#7F1D1D]' : 'text-[#142B4A]'}`}>
                            {i.title}
                          </div>
                          <div className={`mt-0.5 flex justify-between gap-2 ${isRedAlert ? 'text-red-900/70' : 'text-slate-500'}`}>
                            <span className="truncate">{i.address}</span>
                            <span className={`font-mono shrink-0 ${isRedAlert ? 'text-[#DC2626] font-semibold' : 'text-[#2563EB]'}`}>
                              {((getDistance(i) ?? 0) / 1000).toFixed(1)} km
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TRENDING */}
          {activeView === 'trending' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#142B4A]">{t.sections.trendingNow}</h1>
                <p className="text-sm text-slate-600">Most supported active complaints, critical unresolved hazards, and recurring neighborhood issues.</p>
              </div>
              {trendingIssues.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                  <p className="text-sm text-slate-600">
                    {userProfile
                      ? 'No trending issues yet. Report an issue to get started.'
                      : 'Sign in to view trending civic issues in your area.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => (userProfile ? setActiveView('report') : setAuthModalOpen(true))}
                    className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold"
                  >
                    {userProfile ? t.hero.reportCta : t.auth.signIn}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {trendingIssues.map((issue, idx) => (
                    <IssueCard
                      key={issue.issueId}
                      issue={issue}
                      rankIndex={idx}
                      liked={likedIds.has(issue.issueId)}
                      followed={followedIds.has(issue.issueId)}
                      weights={rankingWeights}
                      t={t}
                      onSelect={(i) => setSelectedIssueId(i.issueId)}
                      onToggleLike={handleToggleLike}
                      onToggleFollow={handleToggleFollow}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MY COMPLAINTS */}
          {activeView === 'my-complaints' && (
            <div className="space-y-5">
              <h1 className="font-display text-2xl font-bold text-[#142B4A]">{t.nav.myComplaints}</h1>
              {!userProfile ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                  <p className="text-sm text-slate-600">Sign in to view your submitted complaints and verify resolutions.</p>
                  <button type="button" onClick={() => setAuthModalOpen(true)} className="px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold">
                    {t.auth.signIn}
                  </button>
                </div>
              ) : myComplaints.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                  <p className="text-sm text-slate-600">You have not submitted any complaints yet.</p>
                  <button type="button" onClick={() => setActiveView('report')} className="px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold">
                    {t.hero.reportCta}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {myComplaints.map((issue) => (
                    <IssueCard
                      key={issue.issueId}
                      issue={issue}
                      liked={likedIds.has(issue.issueId)}
                      followed={followedIds.has(issue.issueId)}
                      weights={rankingWeights}
                      t={t}
                      onSelect={(i) => setSelectedIssueId(i.issueId)}
                      onToggleLike={handleToggleLike}
                      onToggleFollow={handleToggleFollow}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* NOTIFICATIONS */}
          {activeView === 'notifications' && (
            <div className="max-w-3xl space-y-4">
              <h1 className="font-display text-2xl font-bold text-[#142B4A]">{t.nav.notifications}</h1>
              {!userProfile ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
                  <p className="text-sm text-slate-600 mb-3">Sign in to receive status alerts, comments, and resolution updates.</p>
                  <button type="button" onClick={() => setAuthModalOpen(true)} className="px-5 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold">
                    {t.auth.signIn}
                  </button>
                </div>
              ) : notifications.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                  No notifications yet. Status updates and comments on your complaints will appear here.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {notifications.map((n) => (
                    <button
                      key={n.notificationId}
                      type="button"
                      onClick={() => {
                        if (!n.isRead) markNotificationRead(n.notificationId);
                        if (n.issueId) setSelectedIssueId(n.issueId);
                      }}
                      className={`w-full text-left p-4 hover:bg-slate-50 transition-colors flex items-start justify-between gap-4 ${
                        n.isRead ? 'opacity-70' : 'bg-blue-50/30'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#142B4A]">{n.title}</div>
                        <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                      </div>
                      <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {new Date(n.createdAtMs).toLocaleDateString()}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* FEEDBACK */}
          {activeView === 'feedback' && (
            <FeedbackView
              user={userProfile}
              onRequireAuth={() => setAuthModalOpen(true)}
              onNavigate={(view) => setActiveView(view)}
              onToast={showToast}
            />
          )}

          {/* PROFILE */}
          {activeView === 'profile' && (
            userProfile ? (
              <ProfileView
                user={userProfile}
                privateInfo={userPrivate}
                language={language}
                t={t}
                onLanguageChange={handleLanguageChange}
                onUpdated={(p, priv) => {
                  setUserProfile(p);
                  setUserPrivate(priv);
                }}
                onToast={showToast}
              />
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                <p className="text-sm text-slate-600">Sign in to manage your profile, view civic impact points, and earn badges.</p>
                <button type="button" onClick={() => setAuthModalOpen(true)} className="px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold">
                  {t.auth.signIn}
                </button>
              </div>
            )
          )}

          {/* AUTHORITY PORTAL (visible only to verified officers & admins) */}
          {activeView === 'authority' && isStaff && (
            <AuthorityDashboard
              issues={activeIssues}
              departments={departments}
              language={language}
              t={t}
              onSelectIssue={(i) => setSelectedIssueId(i.issueId)}
            />
          )}

          {/* ADMIN CONTROL CENTER (visible only to verified Super Admins) */}
          {activeView === 'admin' && isAdmin && userProfile && (
            <AdminControlCenter
              user={userProfile}
              issues={activeIssues}
              weights={rankingWeights}
              language={language}
              onWeightsUpdated={setRankingWeights}
              onRefresh={() => setRefreshTick((x) => x + 1)}
              onToast={showToast}
            />
          )}
        </main>
      </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white border-t border-slate-200 grid grid-cols-5 items-center text-[10px] font-medium">
        {[
          { id: 'home' as NavView, label: t.nav.home, icon: Home },
          { id: 'explore' as NavView, label: t.nav.explore, icon: Compass },
          { id: 'report' as NavView, label: 'Report', icon: PlusCircle },
          { id: 'map' as NavView, label: t.nav.map, icon: MapIcon },
          { id: 'profile' as NavView, label: t.nav.profile, icon: User },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 h-full ${
                active ? 'text-[#2563EB]' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-[64px]">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Floating CivNora AI Chatbot */}
      <CivNoraChatbot
        issues={activeIssues}
        language={language}
        onNavigate={(view) => setActiveView(view)}
      />

      {/* Modals & Toast */}
      <AuthModal
        open={authModalOpen}
        initialStaffMode={staffLoginMode}
        t={t}
        onClose={() => {
          setAuthModalOpen(false);
          setStaffLoginMode(false);
        }}
        onSuccess={(msg, intent) => {
          showToast(msg);
          if (intent === 'staff') {
            pendingStaffRedirectRef.current = true;
          }
        }}
      />

      <IssueDetailModal
        issue={selectedIssue}
        user={userProfile}
        departments={departments}
        liked={selectedIssue ? likedIds.has(selectedIssue.issueId) : false}
        followed={selectedIssue ? followedIds.has(selectedIssue.issueId) : false}
        weights={rankingWeights}
        t={t}
        onClose={() => setSelectedIssueId(null)}
        onRequireAuth={() => setAuthModalOpen(true)}
        onToggleLike={handleToggleLike}
        onToggleFollow={handleToggleFollow}
        onRefresh={() => setRefreshTick((x) => x + 1)}
        onToast={showToast}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 max-w-sm px-4 py-3 rounded-xl bg-[#142B4A] text-white shadow-lg flex items-center gap-2.5 text-xs font-medium"
        >
          {toast.toLowerCase().includes('fail') || toast.toLowerCase().includes('error') || toast.toLowerCase().includes('unable') ? (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SmartCityApp />
    </ErrorBoundary>
  );
}
