import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  Flame,
  Loader2,
  LocateFixed,
  Lock,
  MapPin,
  RefreshCw,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import {
  AIAnalysisResult,
  ALL_CATEGORIES,
  ALL_SEVERITIES,
  CATEGORY_TO_DEPT,
  CivicIssue,
  IssueCategory,
  IssueSeverity,
  RankingWeights,
  SupportedLanguage,
  UserProfile,
} from '../types';
import { TranslationDict } from '../i18n/translations';
import { GoogleLocationPicker, PickedPlaceDetails } from './GoogleLocationPicker';
import { CompressedImage, compressImageFile, uploadIssueImageToStorage } from '../lib/imageUtils';
import { createCivicIssue, generateId } from '../lib/firestoreService';
import { findNearbySimilarIssues } from '../lib/ranking';
import { detectBrowserLocation, GeoDetectError } from '../lib/geoUtils';

interface Props {
  issues: CivicIssue[];
  user: UserProfile | null;
  language: SupportedLanguage;
  weights: RankingWeights;
  liveLocation?: { lat: number; lng: number; accuracy?: number; label?: string } | null;
  t: TranslationDict;
  onRequireAuth: () => void;
  onCreated: (issue: CivicIssue) => void;
  onSupportExisting: (issue: CivicIssue) => void;
}

export function ReportIssueView({
  issues,
  user,
  language,
  weights,
  liveLocation,
  t,
  onRequireAuth,
  onCreated,
  onSupportExisting,
}: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [category, setCategory] = useState<IssueCategory>('roads');
  const [severity, setSeverity] = useState<IssueSeverity>('Medium');
  const [isEmergency, setIsEmergency] = useState(false);

  const [coords, setCoords] = useState<{ lat: number; lng: number }>(
    liveLocation ? { lat: liveLocation.lat, lng: liveLocation.lng } : { lat: 18.5204, lng: 73.8567 },
  );
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(liveLocation?.accuracy ?? null);
  const [recenterKey, setRecenterKey] = useState(liveLocation ? 1 : 0);
  const [address, setAddress] = useState(liveLocation?.label || '');
  const [city, setCity] = useState(user?.city || 'Pune');
  const [stateName, setStateName] = useState(user?.state || 'Maharashtra');
  const [pinCode, setPinCode] = useState('');
  const [locating, setLocating] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [locationStatus, setLocationStatus] = useState('');
  const gpsWatchRef = useRef<number | null>(null);
  const gpsStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userAdjustedPinRef = useRef(false);
  const lastSyncedLiveRef = useRef<string>('');
  const autoLocatedRef = useRef(false);

  const [images, setImages] = useState<CompressedImage[]>([]);
  const [aiResult, setAiResult] = useState<AIAnalysisResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [dismissedDuplicate, setDismissedDuplicate] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const nearbySimilar = useMemo(
    () => findNearbySimilarIssues(issues, coords.lat, coords.lng, category, 650),
    [issues, coords.lat, coords.lng, category],
  );

  const aiDuplicateMatch = useMemo(() => {
    if (!aiResult?.possibleDuplicateId) return null;
    return issues.find((i) => i.issueId === aiResult.possibleDuplicateId) || null;
  }, [aiResult, issues]);

  const activeDuplicate = dismissedDuplicate ? null : aiDuplicateMatch || nearbySimilar[0] || null;
  const isRecurringNearby = nearbySimilar.some(
    (i) => i.category === category && (i.status === 'Resolved' || i.status === 'Closed'),
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setSubmitError('');

    const remaining = Math.max(0, 4 - images.length);
    const toProcess = files.slice(0, remaining);
    try {
      const compressed = await Promise.all(toProcess.map((f) => compressImageFile(f)));
      setImages((prev) => [...prev, ...compressed].slice(0, 4));
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to process image.');
    }
    e.target.value = '';
  };

  const stopGpsWatch = () => {
    if (gpsWatchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchRef.current);
      gpsWatchRef.current = null;
    }
    if (gpsStopTimerRef.current) {
      clearTimeout(gpsStopTimerRef.current);
      gpsStopTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopGpsWatch();
  }, []);

  const reverseGeocodeWithGoogle = async (lat: number, lng: number, fillCoordsIfEmpty = false) => {
    setResolvingAddress(true);
    try {
      const resp = await fetch(`/api/maps/reverse-geocode?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`);
      if (resp.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        if (fillCoordsIfEmpty) {
          setAddress((prev) => prev || `Near ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
        }
        return;
      }
      if (!resp.ok) {
        if (fillCoordsIfEmpty) {
          setAddress((prev) => prev || `Near ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
        }
        return;
      }
      const data = (await resp.json()) as {
        formattedAddress?: string;
        city?: string;
        state?: string;
        pinCode?: string;
      };
      if (data.formattedAddress) {
        setAddress(data.formattedAddress);
      } else if (fillCoordsIfEmpty) {
        setAddress((prev) => prev || `Near ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      }
      if (data.city) setCity(data.city);
      if (data.state) setStateName(data.state);
      if (data.pinCode) setPinCode(data.pinCode);
    } catch {
      if (fillCoordsIfEmpty) {
        setAddress((prev) => prev || `Near ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      }
    } finally {
      setResolvingAddress(false);
    }
  };

  // Sync liveLocation prop dynamically if user enables Live Location from header or it resolves after mount
  useEffect(() => {
    if (!liveLocation || userAdjustedPinRef.current) return;
    const key = `${liveLocation.lat.toFixed(5)},${liveLocation.lng.toFixed(5)}`;
    if (key === lastSyncedLiveRef.current) return;
    lastSyncedLiveRef.current = key;
    setCoords({ lat: liveLocation.lat, lng: liveLocation.lng });
    setGpsAccuracy(liveLocation.accuracy ?? null);
    setRecenterKey((k) => k + 1);
    setLocationError('');
    setLocationStatus(
      liveLocation.accuracy
        ? `Live location active (±${liveLocation.accuracy} m)`
        : 'Live location active',
    );
    if (liveLocation.label) {
      setAddress((prev) => prev || liveLocation.label || '');
    } else {
      void reverseGeocodeWithGoogle(liveLocation.lat, liveLocation.lng, true);
    }
  }, [liveLocation?.lat, liveLocation?.lng, liveLocation?.accuracy, liveLocation?.label]);

  const applyPinnedCoords = (next: { lat: number; lng: number }, shouldRecenter = false) => {
    stopGpsWatch();
    userAdjustedPinRef.current = true;
    setCoords(next);
    setGpsAccuracy(null);
    setLocationError('');
    setLocationStatus('Pin position updated manually.');
    if (shouldRecenter) setRecenterKey((k) => k + 1);
    void reverseGeocodeWithGoogle(next.lat, next.lng, true);
  };

  const handlePlaceSelected = (details: PickedPlaceDetails) => {
    stopGpsWatch();
    userAdjustedPinRef.current = true;
    setCoords({ lat: details.lat, lng: details.lng });
    setGpsAccuracy(null);
    setLocationError('');
    setLocationStatus('Location selected from Google Maps search.');
    if (details.formattedAddress) setAddress(details.formattedAddress);
    if (details.city) setCity(details.city);
    if (details.state) setStateName(details.state);
    if (details.pinCode) setPinCode(details.pinCode);
    setRecenterKey((k) => k + 1);
  };

  const handleDetectLocation = async () => {
    stopGpsWatch();
    userAdjustedPinRef.current = false;
    setLocating(true);
    setLocationError('');
    setLocationStatus('Detecting your live location...');
    setSubmitError('');

    try {
      const result = await detectBrowserLocation();
      let bestAccuracy = result.accuracy || Number.POSITIVE_INFINITY;
      setCoords({ lat: result.lat, lng: result.lng });
      setGpsAccuracy(result.accuracy > 0 ? result.accuracy : null);
      setRecenterKey((k) => k + 1);
      lastSyncedLiveRef.current = `${result.lat.toFixed(5)},${result.lng.toFixed(5)}`;
      setLocationStatus(
        result.usedFallback
          ? `Live network location found (±${result.accuracy || '—'} m). Drag the blue pin if needed.`
          : `Live GPS location locked (±${result.accuracy || '—'} m).`,
      );
      void reverseGeocodeWithGoogle(result.lat, result.lng, true);

      // Refine accuracy briefly if coarse (> 40m)
      if ((result.accuracy || 999) > 40 && navigator.geolocation?.watchPosition) {
        gpsWatchRef.current = navigator.geolocation.watchPosition(
          (pos) => {
            const acc = Math.round(pos.coords.accuracy || 0);
            if (acc <= 0 || acc >= bestAccuracy) return;
            bestAccuracy = acc;
            const lat = Number(pos.coords.latitude.toFixed(6));
            const lng = Number(pos.coords.longitude.toFixed(6));
            setCoords({ lat, lng });
            setGpsAccuracy(acc);
            setRecenterKey((k) => k + 1);
            setLocationStatus(`Live GPS refined (±${acc} m).`);
            void reverseGeocodeWithGoogle(lat, lng, true);
            if (acc <= 25) stopGpsWatch();
          },
          () => undefined,
          { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 },
        );
        gpsStopTimerRef.current = setTimeout(() => stopGpsWatch(), 8000);
      }
    } catch (err) {
      const geoErr = err as GeoDetectError;
      setLocationStatus('');
      setLocationError(
        geoErr?.message ||
          'Unable to detect your live location. Search an address or click directly on the map.',
      );
    } finally {
      setLocating(false);
    }
  };

  // Automatically select user's live location when opening the report form (signed-in users only)
  useEffect(() => {
    if (!user || autoLocatedRef.current) return;
    autoLocatedRef.current = true;
    if (!liveLocation) {
      void handleDetectLocation();
    }
  }, [user?.uid]);

  const handleAnalyzeWithAI = async () => {
    if (!title.trim() && !description.trim() && images.length === 0) {
      setAiError('Upload a photo or enter a title/description before running AI analysis.');
      return;
    }
    setAiLoading(true);
    setAiError('');
    setDismissedDuplicate(false);
    try {
      const response = await fetch('/api/ai/analyze-issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          city,
          language,
          imageBase64: images[0]?.base64,
          imageMimeType: images[0]?.mimeType,
          nearbyIssues: nearbySimilar.map((n) => ({
            issueId: n.issueId,
            title: n.title,
            category: n.category,
            distanceMeters: n.distanceMeters,
            description: n.description.slice(0, 350),
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'AI analysis failed.');
      }
      const parsed = data as AIAnalysisResult;
      setAiResult(parsed);
      if (parsed.suggestedCategory) setCategory(parsed.suggestedCategory);
      if (parsed.severity) setSeverity(parsed.severity);
      if (!title.trim() && parsed.suggestedTitle) setTitle(parsed.suggestedTitle);
      if (!description.trim() && parsed.descriptionSummary) setDescription(parsed.descriptionSummary);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI service unavailable. Please categorize manually.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (title.trim().length < 4) {
      setSubmitError('Issue title must be at least 4 characters.');
      return;
    }
    if (description.trim().length < 10) {
      setSubmitError('Please provide at least 10 characters in the description.');
      return;
    }
    if (!address.trim() || !city.trim()) {
      setSubmitError('Please enter a street/landmark and city name.');
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      const issueId = generateId('iss');
      const uploadedUrls: string[] = [];
      for (let i = 0; i < images.length; i++) {
        const url = await uploadIssueImageToStorage(issueId, i, images[i], 'issues');
        if (url) uploadedUrls.push(url);
      }

      const created = await createCivicIssue(
        {
          issueId,
          title,
          description,
          notes,
          imageUrls: uploadedUrls,
          videoUrl: videoUrl.trim() || undefined,
          category,
          aiCategory: aiResult?.suggestedCategory,
          aiSummary: aiResult?.descriptionSummary,
          aiSeverityReason: aiResult?.severityReasoning,
          severity,
          isEmergency,
          latitude: coords.lat,
          longitude: coords.lng,
          address,
          city,
          state: stateName,
          pinCode,
          reporterId: user.uid,
          reporterName: user.displayName,
          assignedDepartment: aiResult?.recommendedDepartment || CATEGORY_TO_DEPT[category],
          isRecurring: isRecurringNearby,
        },
        weights,
      );

      setTitle('');
      setDescription('');
      setNotes('');
      setVideoUrl('');
      setImages([]);
      setAiResult(null);
      setIsEmergency(false);
      onCreated(created);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold text-[#142B4A]">{t.report.title}</h1>
        <p className="text-sm text-slate-600 max-w-2xl">{t.report.subtitle}</p>
      </div>

      {isEmergency && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-red-900">
          <Flame className="w-5 h-5 shrink-0 text-[#DC2626] mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold">Urgent Hazard Notice</p>
            <p className="mt-0.5 text-red-800">{t.report.emergencyWarning}</p>
          </div>
        </div>
      )}

      {activeDuplicate && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
              <AlertTriangle className="w-4 h-4 text-[#D97706]" />
              {t.report.duplicateAlert}
            </div>
            <p className="text-xs text-amber-800">
              <strong className="font-semibold">{activeDuplicate.title}</strong> · {activeDuplicate.address} ·{' '}
              <span className="font-mono tabular-nums">{activeDuplicate.likeCount}</span> supports
              {aiResult?.duplicateReason ? ` — ${aiResult.duplicateReason}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSupportExisting(activeDuplicate)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-semibold hover:bg-teal-700 whitespace-nowrap"
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              {t.report.supportExisting}
            </button>
            <button
              type="button"
              onClick={() => setDismissedDuplicate(true)}
              className="px-3 py-2 rounded-lg border border-amber-300 text-amber-900 text-xs font-medium hover:bg-amber-100 whitespace-nowrap"
            >
              {t.report.continueNew}
            </button>
          </div>
        </div>
      )}

      {!user ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 sm:p-14 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-[#2563EB] flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="font-display text-xl font-bold text-[#142B4A]">
              Sign in required to report an issue
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              To keep civic reports verified, prevent spam, and send you real-time resolution updates, please sign in with your CivNora account before submitting a complaint.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequireAuth}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors shadow-sm"
          >
            Sign In to Report Issue
          </button>
        </div>
      ) : (
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          {/* Photos */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-semibold text-[#142B4A]">{t.report.uploadPhotos}</label>
              <span className="text-xs text-slate-400 font-mono tabular-nums">{images.length}/4</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {images.map((img, idx) => (
                <div key={idx} className="relative aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                  <img src={img.previewUrl} alt={`Evidence ${idx + 1}`} className="w-full h-full object-cover" />
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px] font-mono">
                    {img.sizeKB}KB
                  </span>
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-1 right-1 p-1 rounded bg-white/90 text-red-600 hover:bg-white"
                    aria-label="Remove photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {images.length < 4 && (
                <label className="aspect-[4/3] rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 flex flex-col items-center justify-center gap-1 cursor-pointer text-slate-500 transition-colors">
                  <Camera className="w-5 h-5" />
                  <span className="text-[11px] font-medium">Add Photo</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          {/* AI Analysis Trigger */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-y border-slate-100">
            <div className="text-xs text-slate-600">
              <strong className="text-[#142B4A]">AI Triage Assistant</strong> inspects your photo and notes to suggest category, severity, and duplicates.
            </div>
            <button
              type="button"
              onClick={handleAnalyzeWithAI}
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#142B4A] hover:bg-[#0E2038] text-white text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cpu className="w-3.5 h-3.5" />}
              {aiLoading ? t.report.analyzing : t.actions.analyzeAI}
            </button>
          </div>

          {aiError && <p className="text-xs text-[#DC2626]">{aiError}</p>}

          {aiResult && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700">
              <div className="flex items-center gap-2 font-semibold text-[#142B4A]">
                <CheckCircle2 className="w-4 h-4 text-[#0D9488]" />
                {t.report.aiSuggestions}
              </div>
              <p>{aiResult.severityReasoning}</p>
              <p className="text-slate-500">
                Safety impact: {aiResult.safetyImpact}
                {aiResult.detectedElements.length > 0 ? ` · Detected: ${aiResult.detectedElements.join(', ')}` : ''}
              </p>
              <p className="text-[11px] text-slate-400">
                AI suggestions are advisory and reviewed by municipal officers before official priority confirmation.
              </p>
            </div>
          )}

          {/* Title & Description */}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#142B4A] mb-1">{t.report.issueTitle}</label>
              <input
                type="text"
                required
                minLength={4}
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Deep pothole blocking lane near school gate"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#142B4A] mb-1">{t.report.description}</label>
              <textarea
                required
                minLength={10}
                maxLength={2000}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe exact dimensions, traffic or safety impact, and how long it has been present..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[#142B4A] mb-1">{t.report.category}</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as IssueCategory)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  {ALL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{t.categories[cat]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#142B4A] mb-1">{t.report.severity}</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  {ALL_SEVERITIES.map((sev) => (
                    <option key={sev} value={sev}>{t.severities[sev]}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[#142B4A] mb-1">{t.report.notes}</label>
                <input
                  type="text"
                  maxLength={600}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional landmark or timing details"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#142B4A] mb-1">Video evidence URL (optional)</label>
                <input
                  type="url"
                  maxLength={500}
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={isEmergency}
                onChange={(e) => {
                  setIsEmergency(e.target.checked);
                  if (e.target.checked) setSeverity('Critical');
                }}
                className="mt-1 w-4 h-4 accent-[#DC2626]"
              />
              <span className="text-sm text-[#142B4A]">
                <strong className="font-semibold">{t.report.emergencyToggle}</strong>
                <span className="block text-xs text-slate-500">
                  For major water pipeline bursts, dangerous road obstructions, or exposed electrical wiring.
                </span>
              </span>
            </label>

            {isRecurringNearby && (
              <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                A previously resolved complaint in this category exists nearby. This submission will be flagged for recurring defect review.
              </div>
            )}
          </div>

          {submitError && (
            <p className="text-xs text-[#DC2626] bg-red-50 border border-red-200 rounded-lg px-3 py-2">{submitError}</p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {user ? t.actions.submitReport : `${t.auth.signIn} & ${t.actions.submitReport}`}
            </button>
          </div>
        </div>

        {/* Location & Interactive Map Pin Picker */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#142B4A] flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#2563EB]" />
              {t.report.locationHeading}
            </h2>
            <button
              type="button"
              onClick={handleDetectLocation}
              disabled={locating}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-[#142B4A] whitespace-nowrap"
            >
              {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LocateFixed className="w-3.5 h-3.5" />}
              {t.actions.detectLocation}
            </button>
          </div>

          <p className="text-xs text-slate-500">
            Use live GPS, search on Google Maps, click anywhere on the map, or drag the blue pin to lock the exact issue location.
          </p>

          {locationError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start justify-between gap-3">
              <span>{locationError}</span>
              <button
                type="button"
                onClick={() => void handleDetectLocation()}
                className="font-semibold text-[#DC2626] underline whitespace-nowrap shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {!locationError && locationStatus && (
            <div
              className={`px-3 py-2 rounded-lg text-xs border ${
                gpsAccuracy !== null && gpsAccuracy <= 40
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-blue-50 border-blue-200 text-[#142B4A]'
              }`}
            >
              {locationStatus}
            </div>
          )}

          <GoogleLocationPicker
            coords={coords}
            accuracyMeters={gpsAccuracy}
            recenterKey={recenterKey}
            locating={locating}
            nearbyIssues={nearbySimilar}
            heightClass="h-[300px]"
            onPickCoords={(c) => applyPinnedCoords(c)}
            onPlaceSelected={handlePlaceSelected}
            onRequestLiveLocation={() => void handleDetectLocation()}
          />

          <div className="text-xs font-mono tabular-nums text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>Lat: {coords.lat.toFixed(6)}</span>
            <span>Lng: {coords.lng.toFixed(6)}</span>
            {gpsAccuracy !== null && (
              <span className={gpsAccuracy <= 30 ? 'text-[#16A34A] font-medium' : 'text-[#D97706]'}>
                GPS ±{gpsAccuracy}m
              </span>
            )}
            {resolvingAddress && (
              <span className="inline-flex items-center gap-1 text-[#2563EB] font-sans">
                <Loader2 className="w-3 h-3 animate-spin" />
                Updating address...
              </span>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.report.address}</label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street name, junction, or nearby landmark"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.report.city}</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.report.pinCode}</label>
                <input
                  type="text"
                  maxLength={20}
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t.report.state}</label>
              <input
                type="text"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>
        </div>
      </form>
      )}
    </div>
  );
}
