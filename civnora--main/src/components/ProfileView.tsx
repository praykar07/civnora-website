import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Shield, Trophy, User } from 'lucide-react';
import { SupportedLanguage, UserPrivateInfo, UserProfile } from '../types';
import { LANGUAGES, TranslationDict } from '../i18n/translations';
import { fetchLeaderboard, updateUserProfileData } from '../lib/firestoreService';

interface Props {
  user: UserProfile;
  privateInfo: UserPrivateInfo | null;
  language: SupportedLanguage;
  t: TranslationDict;
  onLanguageChange: (lang: SupportedLanguage) => void;
  onUpdated: (profile: UserProfile, priv: UserPrivateInfo) => void;
  onToast: (msg: string) => void;
}

export function ProfileView({
  user,
  privateInfo,
  language,
  t,
  onLanguageChange,
  onUpdated,
  onToast,
}: Props) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [city, setCity] = useState(user.city || 'Pune');
  const [stateName, setStateName] = useState(user.state || 'Maharashtra');
  const [phone, setPhone] = useState(privateInfo?.phone || '');
  const [homeAddress, setHomeAddress] = useState(privateInfo?.homeAddress || '');
  const [emailNotifications, setEmailNotifications] = useState(privateInfo?.emailNotifications ?? true);
  const [pushNotifications, setPushNotifications] = useState(privateInfo?.pushNotifications ?? false);
  const [saving, setSaving] = useState(false);
  const [leaderboard, setLeaderboard] = useState<UserProfile[]>([]);

  useEffect(() => {
    fetchLeaderboard().then(setLeaderboard);
  }, []);

  const badges = [
    { name: 'First Reporter', earned: (user.issuesReported || 0) >= 1, rule: 'Report 1 issue' },
    { name: 'Civic Supporter', earned: (user.issuesSupported || 0) >= 3, rule: 'Support 3 issues' },
    { name: 'Truth Verifier', earned: (user.issuesConfirmed || 0) >= 1, rule: 'Verify 1 resolution' },
    { name: 'City Champion', earned: user.civicPoints >= 100, rule: 'Reach 100 civic points' },
  ];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updatedPriv: UserPrivateInfo = {
        uid: user.uid,
        email: privateInfo?.email || '',
        phone: phone || '',
        homeAddress: homeAddress || '',
        emailNotifications,
        pushNotifications,
      };
      await updateUserProfileData(
        user.uid,
        { displayName, city, state: stateName, language },
        {
          email: updatedPriv.email,
          phone: updatedPriv.phone || '',
          homeAddress: updatedPriv.homeAddress || '',
          emailNotifications,
          pushNotifications,
        },
      );
      onUpdated({ ...user, displayName, city, state: stateName, language }, updatedPriv);
      onToast('Profile preferences saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-xl bg-[#142B4A] text-white flex items-center justify-center font-display text-xl font-bold overflow-hidden">
            {user.photoURL ? (
              <img src={user.photoURL} alt={user.displayName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            ) : (
              <User className="w-6 h-6" />
            )}
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[#142B4A]">{user.displayName}</h1>
            <p className="text-xs text-slate-500">
              {user.role.toUpperCase()} · {user.city || 'Pune'}{user.state ? `, ${user.state}` : ''} ·{' '}
              <span className="font-mono text-[#0D9488] font-semibold tabular-nums">{user.civicPoints} Civic Points</span>
            </p>
          </div>
        </div>
        <div className="text-xs text-slate-500 font-mono">
          UID: <span className="select-all text-[#142B4A]">{user.uid}</span>
        </div>
      </div>

      {/* Contribution stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Civic Impact Score', value: user.civicPoints },
          { label: 'Issues Reported', value: user.issuesReported || 0 },
          { label: 'Issues Supported', value: user.issuesSupported || 0 },
          { label: 'Resolutions Confirmed', value: user.issuesConfirmed || 0 },
        ].map((s) => (
          <div key={s.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">{s.label}</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#142B4A] tabular-nums">{s.value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSave} className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-[#142B4A] flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#2563EB]" />
            Account & Privacy Settings
          </h2>
          <p className="text-xs text-slate-500">Your email, phone, and home address are stored in a private profile record accessible only to you and verified administrators.</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Display name</label>
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Preferred language</label>
              <select value={language} onChange={(e) => onLanguageChange(e.target.value as SupportedLanguage)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.nativeLabel} ({l.label})</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
              <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">State / Region</label>
              <input value={stateName} onChange={(e) => setStateName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Private Email</label>
              <input value={privateInfo?.email || ''} disabled className="w-full px-3 py-2 text-sm border border-slate-200 bg-slate-50 rounded-lg text-slate-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Private Phone (optional)</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Neighborhood / Address (private)</label>
            <input value={homeAddress} onChange={(e) => setHomeAddress(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={emailNotifications} onChange={(e) => setEmailNotifications(e.target.checked)} />
              Receive email updates on status transitions and resolutions
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={pushNotifications} onChange={(e) => setPushNotifications(e.target.checked)} />
              Enable browser push alerts when nearby issues trend
            </label>
          </div>

          <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold">
            {saving ? 'Saving...' : t.actions.save}
          </button>
        </form>

        <div className="lg:col-span-5 space-y-5">
          {/* Contribution Badges */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold text-[#142B4A] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#0D9488]" />
              Contribution Badges
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {badges.map((b) => (
                <div
                  key={b.name}
                  className={`p-3 rounded-lg border text-xs ${
                    b.earned ? 'border-[#0D9488]/30 bg-teal-50/50 text-[#142B4A]' : 'border-slate-200 bg-slate-50 text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className={`w-3.5 h-3.5 ${b.earned ? 'text-[#0D9488]' : 'text-slate-300'}`} />
                    {b.name}
                  </div>
                  <div className="mt-1 text-[11px]">{b.rule}</div>
                </div>
              ))}
            </div>
          </div>

          {/* City Leaderboard */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display text-sm font-bold text-[#142B4A] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#D97706]" />
              {t.sections.leaderboardTitle}
            </h2>
            {leaderboard.length === 0 ? (
              <p className="text-xs text-slate-500">Contribute verified reports and confirmations to appear on the city leaderboard.</p>
            ) : (
              <ol className="divide-y divide-slate-100 text-xs">
                {leaderboard.slice(0, 8).map((c, idx) => (
                  <li key={c.uid} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono font-bold text-slate-400 w-5 tabular-nums">#{idx + 1}</span>
                      <span className="font-medium text-[#142B4A] truncate">{c.displayName}</span>
                      <span className="text-slate-400 truncate">{c.city}</span>
                    </div>
                    <span className="font-mono font-semibold text-[#0D9488] tabular-nums">{c.civicPoints} pts</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
