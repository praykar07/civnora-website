import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AppNotification,
  AuditLogEntry,
  CityRecord,
  CivicIssue,
  DepartmentRecord,
  FeedbackCategory,
  FeedbackRecord,
  FeedbackStatus,
  InternalNote,
  IssueCategory,
  IssueComment,
  IssueHistoryEntry,
  IssueSeverity,
  IssueStatus,
  ModerationReport,
  OfficerRecord,
  RankingWeights,
  SupportedLanguage,
  UserPrivateInfo,
  UserProfile,
  UserRole,
} from '../types';
import { BOOTSTRAPPED_ADMIN_EMAIL, db, handleFirestoreError, OperationType } from './firebase';
import { computeSmartScoreBreakdown } from './ranking';
import { DEFAULT_CITIES, DEFAULT_DEPARTMENTS } from '../data/demoIssues';

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  if (typeof val === 'number') return val;
  return Date.now();
}

export function cleanId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120) || `id-${Date.now()}`;
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return cleanId(`${prefix}-${Date.now()}-${rand}`);
}

export function mapIssueDoc(id: string, d: Record<string, unknown>): CivicIssue {
  return {
    issueId: String(d.issueId || id),
    title: String(d.title || ''),
    description: String(d.description || ''),
    notes: d.notes ? String(d.notes) : undefined,
    imageUrls: Array.isArray(d.imageUrls) ? (d.imageUrls as string[]).filter(Boolean) : [],
    videoUrl: d.videoUrl ? String(d.videoUrl) : undefined,
    category: (d.category as IssueCategory) || 'other',
    aiCategory: d.aiCategory ? String(d.aiCategory) : undefined,
    aiSummary: d.aiSummary ? String(d.aiSummary) : undefined,
    aiSeverityReason: d.aiSeverityReason ? String(d.aiSeverityReason) : undefined,
    severity: (d.severity as IssueSeverity) || 'Medium',
    isEmergency: Boolean(d.isEmergency),
    latitude: Number(d.latitude ?? 18.5204),
    longitude: Number(d.longitude ?? 73.8567),
    address: String(d.address || ''),
    city: String(d.city || 'Pune'),
    state: d.state ? String(d.state) : undefined,
    pinCode: d.pinCode ? String(d.pinCode) : undefined,
    reporterId: String(d.reporterId || ''),
    reporterName: String(d.reporterName || 'Citizen'),
    status: (d.status as IssueStatus) || 'Submitted',
    likeCount: Number(d.likeCount ?? 0),
    commentCount: Number(d.commentCount ?? 0),
    followCount: Number(d.followCount ?? 0),
    affectedCitizens: d.affectedCitizens !== undefined ? Number(d.affectedCitizens) : undefined,
    smartScore: Number(d.smartScore ?? 0),
    assignedDepartment: d.assignedDepartment ? String(d.assignedDepartment) : undefined,
    assignedOfficer: d.assignedOfficer ? String(d.assignedOfficer) : undefined,
    resolutionNote: d.resolutionNote ? String(d.resolutionNote) : undefined,
    resolutionImageUrl: d.resolutionImageUrl ? String(d.resolutionImageUrl) : undefined,
    rejectionReason: d.rejectionReason ? String(d.rejectionReason) : undefined,
    estimatedResolutionDate: d.estimatedResolutionDate ? String(d.estimatedResolutionDate) : undefined,
    reporterConfirmed: d.reporterConfirmed !== undefined ? Boolean(d.reporterConfirmed) : undefined,
    reopenReason: d.reopenReason ? String(d.reopenReason) : undefined,
    isRecurring: Boolean(d.isRecurring),
    isDemo: Boolean(d.isDemo),
    createdAtMs: toMs(d.createdAt),
    updatedAtMs: toMs(d.updatedAt),
    resolvedAtMs: d.resolvedAt ? toMs(d.resolvedAt) : undefined,
  };
}

// Resolve user role cleanly (checks admin email, /admins/{uid}, /officers/{uid})
export async function resolveUserRole(uid: string, email: string | null, emailVerified: boolean): Promise<UserRole> {
  if (emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL) {
    return 'admin';
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists()) return 'admin';
    const officerSnap = await getDoc(doc(db, 'officers', uid));
    if (officerSnap.exists() && officerSnap.data().verified === true) return 'officer';
  } catch {
    // Fallback to citizen if lookup unavailable
  }
  return 'citizen';
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email: string,
  photoURL: string | null,
  emailVerified: boolean,
  defaultLang: SupportedLanguage = 'en',
): Promise<{ profile: UserProfile; privateInfo: UserPrivateInfo }> {
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  const resolvedRole = await resolveUserRole(uid, email, emailVerified);

  try {
    const snap = await getDoc(userRef);
    let profile: UserProfile;

    if (!snap.exists()) {
      const safeName = (displayName || 'Citizen').trim().slice(0, 80);
      const initialRole: UserRole = resolvedRole === 'admin' ? 'admin' : 'citizen';
      const newProfile = {
        uid,
        displayName: safeName,
        role: initialRole,
        city: 'Pune',
        state: 'Maharashtra',
        photoURL: photoURL ? photoURL.slice(0, 500) : '',
        civicPoints: 0,
        issuesReported: 0,
        issuesSupported: 0,
        issuesConfirmed: 0,
        language: defaultLang,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, newProfile);
      profile = {
        ...newProfile,
        role: resolvedRole,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    } else {
      const data = snap.data();
      profile = {
        uid: String(data.uid),
        displayName: String(data.displayName || 'Citizen'),
        role: resolvedRole,
        city: data.city ? String(data.city) : 'Pune',
        state: data.state ? String(data.state) : 'Maharashtra',
        photoURL: data.photoURL ? String(data.photoURL) : undefined,
        civicPoints: Number(data.civicPoints ?? 0),
        issuesReported: Number(data.issuesReported ?? 0),
        issuesSupported: Number(data.issuesSupported ?? 0),
        issuesConfirmed: Number(data.issuesConfirmed ?? 0),
        language: (data.language as SupportedLanguage) || defaultLang,
        createdAt: toMs(data.createdAt),
        updatedAt: toMs(data.updatedAt),
      };
    }

    const privSnap = await getDoc(privateRef);
    let privateInfo: UserPrivateInfo;
    if (!privSnap.exists()) {
      privateInfo = {
        uid,
        email: email.slice(0, 200),
        phone: '',
        homeAddress: '',
        emailNotifications: true,
        pushNotifications: false,
      };
      await setDoc(privateRef, {
        ...privateInfo,
        updatedAt: serverTimestamp(),
      });
    } else {
      const pd = privSnap.data();
      privateInfo = {
        uid,
        email: String(pd.email || email),
        phone: pd.phone ? String(pd.phone) : '',
        homeAddress: pd.homeAddress ? String(pd.homeAddress) : '',
        emailNotifications: Boolean(pd.emailNotifications ?? true),
        pushNotifications: Boolean(pd.pushNotifications ?? false),
      };
    }

    return { profile, privateInfo };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserProfileData(
  uid: string,
  updates: { displayName: string; city: string; state: string; language: SupportedLanguage },
  privUpdates: { email: string; phone: string; homeAddress: string; emailNotifications: boolean; pushNotifications: boolean },
) {
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.trim().slice(0, 80) || 'Citizen',
      city: updates.city.trim().slice(0, 80),
      state: updates.state.trim().slice(0, 80),
      language: updates.language,
      updatedAt: serverTimestamp(),
    });
    await setDoc(
      doc(db, 'users', uid, 'private', 'info'),
      {
        uid,
        email: privUpdates.email.trim().slice(0, 200),
        phone: privUpdates.phone.trim().slice(0, 30),
        homeAddress: privUpdates.homeAddress.trim().slice(0, 240),
        emailNotifications: privUpdates.emailNotifications,
        pushNotifications: privUpdates.pushNotifications,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// Create new civic issue + initial history entry + citizen impact points (+10)
export async function createCivicIssue(
  payload: {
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
    assignedDepartment?: string;
    isRecurring?: boolean;
  },
  weights: RankingWeights,
): Promise<CivicIssue> {
  const nowMs = Date.now();
  const score = computeSmartScoreBreakdown(
    {
      likeCount: 0,
      severity: payload.severity,
      createdAtMs: nowMs,
      status: 'Submitted',
      affectedCitizens: 1,
      isEmergency: payload.isEmergency,
    },
    weights,
    nowMs,
  ).total;

  const docData: Record<string, unknown> = {
    issueId: payload.issueId,
    title: payload.title.trim().slice(0, 140),
    description: payload.description.trim().slice(0, 2000),
    category: payload.category,
    severity: payload.severity,
    isEmergency: payload.isEmergency,
    latitude: payload.latitude,
    longitude: payload.longitude,
    address: payload.address.trim().slice(0, 240),
    city: payload.city.trim().slice(0, 80),
    reporterId: payload.reporterId,
    reporterName: payload.reporterName.trim().slice(0, 80) || 'Citizen',
    status: 'Submitted',
    likeCount: 0,
    commentCount: 0,
    followCount: 0,
    affectedCitizens: 1,
    smartScore: score,
    imageUrls: payload.imageUrls.slice(0, 4),
    isRecurring: Boolean(payload.isRecurring),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (payload.notes?.trim()) docData.notes = payload.notes.trim().slice(0, 600);
  if (payload.videoUrl?.trim()) docData.videoUrl = payload.videoUrl.trim().slice(0, 500);
  if (payload.aiCategory) docData.aiCategory = payload.aiCategory.slice(0, 40);
  if (payload.aiSummary) docData.aiSummary = payload.aiSummary.slice(0, 500);
  if (payload.aiSeverityReason) docData.aiSeverityReason = payload.aiSeverityReason.slice(0, 500);
  if (payload.state?.trim()) docData.state = payload.state.trim().slice(0, 80);
  if (payload.pinCode?.trim()) docData.pinCode = payload.pinCode.trim().slice(0, 20);
  if (payload.assignedDepartment) docData.assignedDepartment = payload.assignedDepartment.slice(0, 64);

  const historyId = generateId('hist');
  const batch = writeBatch(db);
  batch.set(doc(db, 'issues', payload.issueId), docData);
  batch.set(doc(db, 'issues', payload.issueId, 'history', historyId), {
    historyId,
    issueId: payload.issueId,
    previousStatus: '',
    newStatus: 'Submitted',
    updatedBy: payload.reporterId,
    updatedByName: payload.reporterName.slice(0, 80),
    explanation: 'Issue reported by citizen.',
    timestamp: serverTimestamp(),
  });
  batch.update(doc(db, 'users', payload.reporterId), {
    civicPoints: increment(10),
    issuesReported: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return mapIssueDoc(payload.issueId, { ...docData, createdAt: nowMs, updatedAt: nowMs });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `issues/${payload.issueId}`);
  }
}

// Atomic Like / Support toggle using writeBatch (enforced by existsAfter/getAfter in firestore.rules)
export async function toggleIssueSupport(
  issue: CivicIssue,
  userId: string,
  currentlyLiked: boolean,
  weights: RankingWeights,
): Promise<{ liked: boolean; likeCount: number; smartScore: number }> {
  const newLiked = !currentlyLiked;
  const newCount = Math.max(0, issue.likeCount + (newLiked ? 1 : -1));
  const newScore = computeSmartScoreBreakdown(
    { ...issue, likeCount: newCount },
    weights,
  ).total;

  const issueRef = doc(db, 'issues', issue.issueId);
  const likeRef = doc(db, 'issues', issue.issueId, 'likes', userId);
  const batch = writeBatch(db);

  if (newLiked) {
    batch.set(likeRef, {
      issueId: issue.issueId,
      userId,
      createdAt: serverTimestamp(),
    });
    batch.update(issueRef, {
      likeCount: newCount,
      smartScore: newScore,
      updatedAt: serverTimestamp(),
    });
    if (issue.reporterId !== userId) {
      batch.update(doc(db, 'users', userId), {
        civicPoints: increment(2),
        issuesSupported: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
  } else {
    batch.delete(likeRef);
    batch.update(issueRef, {
      likeCount: newCount,
      smartScore: newScore,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return { liked: newLiked, likeCount: newCount, smartScore: newScore };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `issues/${issue.issueId}/likes/${userId}`);
  }
}

// Atomic Follow toggle
export async function toggleIssueFollow(
  issue: CivicIssue,
  userId: string,
  currentlyFollowing: boolean,
): Promise<{ following: boolean; followCount: number }> {
  const newFollowing = !currentlyFollowing;
  const newCount = Math.max(0, issue.followCount + (newFollowing ? 1 : -1));
  const batch = writeBatch(db);
  const followRef = doc(db, 'issues', issue.issueId, 'follows', userId);
  const issueRef = doc(db, 'issues', issue.issueId);

  if (newFollowing) {
    batch.set(followRef, { issueId: issue.issueId, userId, createdAt: serverTimestamp() });
  } else {
    batch.delete(followRef);
  }
  batch.update(issueRef, { followCount: newCount, updatedAt: serverTimestamp() });

  try {
    await batch.commit();
    return { following: newFollowing, followCount: newCount };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `issues/${issue.issueId}/follows/${userId}`);
  }
}

export async function fetchUserLikedAndFollowedIds(issueIds: string[], userId: string): Promise<{ liked: Set<string>; followed: Set<string> }> {
  const liked = new Set<string>();
  const followed = new Set<string>();
  if (!userId || issueIds.length === 0) return { liked, followed };

  await Promise.all(
    issueIds.slice(0, 40).map(async (issueId) => {
      try {
        const [lSnap, fSnap] = await Promise.all([
          getDoc(doc(db, 'issues', issueId, 'likes', userId)),
          getDoc(doc(db, 'issues', issueId, 'follows', userId)),
        ]);
        if (lSnap.exists()) liked.add(issueId);
        if (fSnap.exists()) followed.add(issueId);
      } catch {
        // Ignore individual missing subcollection reads
      }
    }),
  );
  return { liked, followed };
}

export async function addIssueComment(
  issue: CivicIssue,
  userId: string,
  authorName: string,
  authorRole: UserRole,
  content: string,
): Promise<IssueComment> {
  const commentId = generateId('cmt');
  const trimmed = content.trim().slice(0, 1000);
  if (!trimmed) {
    throw new Error('Comment cannot be empty.');
  }
  const safeName = (authorName || 'Citizen').trim().slice(0, 80) || 'Citizen';
  const batch = writeBatch(db);

  batch.set(doc(db, 'issues', issue.issueId, 'comments', commentId), {
    commentId,
    issueId: issue.issueId,
    userId,
    authorName: safeName,
    authorRole,
    content: trimmed,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'issues', issue.issueId), {
    commentCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `issues/${issue.issueId}/comments`);
  }

  // Send reporter notification non-blockingly so a notification edge-case cannot fail commenting
  if (issue.reporterId && issue.reporterId !== userId && !issue.isDemo) {
    const notifId = generateId('notif');
    try {
      await setDoc(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        userId: issue.reporterId,
        senderId: userId,
        title: 'New comment on your complaint',
        message: `${safeName}: "${trimmed.slice(0, 140)}"`.slice(0, 400),
        issueId: issue.issueId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    } catch (notifErr) {
      console.warn('Comment notification skipped:', notifErr);
    }
  }

  return {
    commentId,
    issueId: issue.issueId,
    userId,
    authorName: safeName,
    authorRole,
    content: trimmed,
    createdAtMs: Date.now(),
  };
}

export async function updateIssueComment(
  issueId: string,
  commentId: string,
  content: string,
): Promise<{ content: string; updatedAtMs: number }> {
  const trimmed = content.trim().slice(0, 1000);
  if (!trimmed) {
    throw new Error('Comment cannot be empty.');
  }
  try {
    await updateDoc(doc(db, 'issues', issueId, 'comments', commentId), {
      content: trimmed,
      updatedAt: serverTimestamp(),
    });
    return { content: trimmed, updatedAtMs: Date.now() };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `issues/${issueId}/comments/${commentId}`);
  }
}

export async function deleteIssueComment(
  issue: CivicIssue,
  commentId: string,
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'issues', issue.issueId, 'comments', commentId));
  if (issue.commentCount > 0) {
    batch.update(doc(db, 'issues', issue.issueId), {
      commentCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `issues/${issue.issueId}/comments/${commentId}`);
  }
}

export async function fetchIssueDetails(issueId: string, isStaff: boolean): Promise<{
  comments: IssueComment[];
  history: IssueHistoryEntry[];
  notes: InternalNote[];
}> {
  const comments: IssueComment[] = [];
  const history: IssueHistoryEntry[] = [];
  const notes: InternalNote[] = [];

  try {
    const cSnap = await getDocs(
      query(collection(db, 'issues', issueId, 'comments'), where('issueId', '==', issueId), orderBy('createdAt', 'asc'), limit(50)),
    );
    cSnap.forEach((docSnap) => {
      const d = docSnap.data();
      comments.push({
        commentId: docSnap.id,
        issueId,
        userId: String(d.userId),
        authorName: String(d.authorName),
        authorRole: (d.authorRole as UserRole) || 'citizen',
        content: String(d.content),
        createdAtMs: toMs(d.createdAt),
        updatedAtMs: d.updatedAt ? toMs(d.updatedAt) : undefined,
      });
    });
  } catch (err) {
    console.warn('Could not load comments:', err);
  }

  try {
    const hSnap = await getDocs(
      query(collection(db, 'issues', issueId, 'history'), where('issueId', '==', issueId), orderBy('timestamp', 'desc'), limit(50)),
    );
    hSnap.forEach((docSnap) => {
      const d = docSnap.data();
      history.push({
        historyId: docSnap.id,
        issueId,
        previousStatus: String(d.previousStatus || ''),
        newStatus: String(d.newStatus || ''),
        updatedBy: String(d.updatedBy || ''),
        updatedByName: d.updatedByName ? String(d.updatedByName) : undefined,
        explanation: d.explanation ? String(d.explanation) : undefined,
        timestampMs: toMs(d.timestamp),
      });
    });
  } catch (err) {
    console.warn('Could not load history:', err);
  }

  if (isStaff) {
    try {
      const nSnap = await getDocs(
        query(collection(db, 'issues', issueId, 'notes'), where('issueId', '==', issueId), orderBy('createdAt', 'desc'), limit(50)),
      );
      nSnap.forEach((docSnap) => {
        const d = docSnap.data();
        notes.push({
          noteId: docSnap.id,
          issueId,
          authorId: String(d.authorId),
          authorName: String(d.authorName),
          content: String(d.content),
          createdAtMs: toMs(d.createdAt),
        });
      });
    } catch (err) {
      console.warn('Could not load internal notes:', err);
    }
  }

  return { comments, history, notes };
}

// Officer / Admin status & triage workflow update + history + notification + audit log
export async function updateIssueAsStaff(
  issue: CivicIssue,
  actorId: string,
  actorName: string,
  updates: {
    status: IssueStatus;
    severity: IssueSeverity;
    assignedDepartment?: string;
    assignedOfficer?: string;
    resolutionNote?: string;
    resolutionImageUrl?: string;
    rejectionReason?: string;
    estimatedResolutionDate?: string;
    affectedCitizens?: number;
    isRecurring?: boolean;
    explanation?: string;
  },
  weights: RankingWeights,
) {
  const newScore = computeSmartScoreBreakdown(
    {
      ...issue,
      severity: updates.severity,
      status: updates.status,
      affectedCitizens: updates.affectedCitizens ?? issue.affectedCitizens,
    },
    weights,
  ).total;

  const patch: Record<string, unknown> = {
    status: updates.status,
    severity: updates.severity,
    smartScore: newScore,
    updatedAt: serverTimestamp(),
  };

  if (updates.assignedDepartment !== undefined) patch.assignedDepartment = updates.assignedDepartment.slice(0, 64);
  if (updates.assignedOfficer !== undefined) patch.assignedOfficer = updates.assignedOfficer.slice(0, 128);
  if (updates.resolutionNote !== undefined) patch.resolutionNote = updates.resolutionNote.slice(0, 800);
  if (updates.resolutionImageUrl) patch.resolutionImageUrl = updates.resolutionImageUrl.slice(0, 500);
  if (updates.rejectionReason !== undefined) patch.rejectionReason = updates.rejectionReason.slice(0, 500);
  if (updates.estimatedResolutionDate !== undefined) patch.estimatedResolutionDate = updates.estimatedResolutionDate.slice(0, 40);
  if (updates.affectedCitizens !== undefined) patch.affectedCitizens = Math.max(0, updates.affectedCitizens);
  if (updates.isRecurring !== undefined) patch.isRecurring = updates.isRecurring;
  if (updates.status === 'Resolved' && !issue.resolvedAtMs) {
    patch.resolvedAt = serverTimestamp();
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'issues', issue.issueId), patch);

  const histId = generateId('hist');
  batch.set(doc(db, 'issues', issue.issueId, 'history', histId), {
    historyId: histId,
    issueId: issue.issueId,
    previousStatus: issue.status,
    newStatus: updates.status,
    updatedBy: actorId,
    updatedByName: actorName.slice(0, 80),
    explanation: (updates.explanation || updates.resolutionNote || updates.rejectionReason || `Updated to ${updates.status}`).slice(0, 600),
    timestamp: serverTimestamp(),
  });

  if (issue.reporterId && !issue.isDemo && issue.reporterId !== actorId) {
    const notifId = generateId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      notificationId: notifId,
      userId: issue.reporterId,
      senderId: actorId,
      title: `Status updated: ${updates.status}`,
      message: `"${issue.title.slice(0, 80)}" is now ${updates.status}. ${(updates.explanation || updates.resolutionNote || '').slice(0, 200)}`.slice(0, 400),
      issueId: issue.issueId,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  }

  const logId = generateId('log');
  batch.set(doc(db, 'auditLogs', logId), {
    logId,
    actorId,
    action: 'UPDATE_ISSUE',
    targetPath: `issues/${issue.issueId}`,
    summary: `${actorName} changed status ${issue.status} → ${updates.status} (${issue.title.slice(0, 80)})`.slice(0, 400),
    timestamp: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `issues/${issue.issueId}`);
  }
}

export async function addInternalNote(issueId: string, authorId: string, authorName: string, content: string): Promise<InternalNote> {
  const noteId = generateId('note');
  const trimmed = content.trim().slice(0, 1500);
  try {
    await setDoc(doc(db, 'issues', issueId, 'notes', noteId), {
      noteId,
      issueId,
      authorId,
      authorName: authorName.slice(0, 80),
      content: trimmed,
      createdAt: serverTimestamp(),
    });
    return { noteId, issueId, authorId, authorName, content: trimmed, createdAtMs: Date.now() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `issues/${issueId}/notes`);
  }
}

export async function citizenVerifyOrReopen(
  issue: CivicIssue,
  userId: string,
  userName: string,
  confirmed: boolean,
  reason?: string,
) {
  const newStatus: IssueStatus = confirmed ? 'Closed' : 'Reopened';
  const batch = writeBatch(db);
  batch.update(doc(db, 'issues', issue.issueId), {
    status: newStatus,
    reporterConfirmed: confirmed,
    reopenReason: confirmed ? '' : (reason || 'Issue remains unresolved.').slice(0, 500),
    updatedAt: serverTimestamp(),
  });
  const histId = generateId('hist');
  batch.set(doc(db, 'issues', issue.issueId, 'history', histId), {
    historyId: histId,
    issueId: issue.issueId,
    previousStatus: issue.status,
    newStatus,
    updatedBy: userId,
    updatedByName: userName.slice(0, 80),
    explanation: confirmed ? 'Reporter confirmed resolution.' : `Reopened by reporter: ${(reason || 'Unresolved').slice(0, 400)}`,
    timestamp: serverTimestamp(),
  });
  if (confirmed) {
    batch.update(doc(db, 'users', userId), {
      civicPoints: increment(5),
      issuesConfirmed: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `issues/${issue.issueId}`);
  }
}

export async function submitModerationReport(issueId: string, reporterId: string, reason: string) {
  const reportId = generateId('rpt');
  try {
    await setDoc(doc(db, 'reports', reportId), {
      reportId,
      issueId,
      reporterId,
      reason: reason.trim().slice(0, 500),
      status: 'Open',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'reports');
  }
}

export async function markNotificationRead(notificationId: string) {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function fetchLeaderboard(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'users'), where('civicPoints', '>=', 0), orderBy('civicPoints', 'desc'), limit(20)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        displayName: String(data.displayName || 'Citizen'),
        role: (data.role as UserRole) || 'citizen',
        city: data.city ? String(data.city) : 'Pune',
        state: data.state ? String(data.state) : undefined,
        photoURL: data.photoURL ? String(data.photoURL) : undefined,
        civicPoints: Number(data.civicPoints ?? 0),
        issuesReported: Number(data.issuesReported ?? 0),
        issuesSupported: Number(data.issuesSupported ?? 0),
        issuesConfirmed: Number(data.issuesConfirmed ?? 0),
        createdAt: toMs(data.createdAt),
        updatedAt: toMs(data.updatedAt),
      };
    });
  } catch {
    return [];
  }
}

export async function fetchAdminData(): Promise<{
  cities: CityRecord[];
  departments: DepartmentRecord[];
  officers: OfficerRecord[];
  reports: ModerationReport[];
  auditLogs: AuditLogEntry[];
}> {
  const [citiesSnap, deptsSnap, offSnap, rptSnap, logsSnap] = await Promise.all([
    getDocs(query(collection(db, 'cities'), where('active', '==', true), limit(50))).catch(() => null),
    getDocs(query(collection(db, 'departments'), where('active', '==', true), limit(50))).catch(() => null),
    getDocs(query(collection(db, 'officers'), where('verified', '==', true), limit(50))).catch(() => null),
    getDocs(query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(30))).catch(() => null),
    getDocs(query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), limit(40))).catch(() => null),
  ]);

  return {
    cities: citiesSnap
      ? citiesSnap.docs.map((d) => ({ cityId: d.id, ...(d.data() as Omit<CityRecord, 'cityId'>) }))
      : DEFAULT_CITIES,
    departments: deptsSnap
      ? deptsSnap.docs.map((d) => ({ departmentId: d.id, ...(d.data() as Omit<DepartmentRecord, 'departmentId'>) }))
      : DEFAULT_DEPARTMENTS,
    officers: offSnap
      ? offSnap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<OfficerRecord, 'uid'>) }))
      : [],
    reports: rptSnap
      ? rptSnap.docs.map((d) => {
          const data = d.data();
          return {
            reportId: d.id,
            issueId: String(data.issueId),
            reporterId: String(data.reporterId),
            reason: String(data.reason),
            status: (data.status as 'Open' | 'Reviewed' | 'Dismissed') || 'Open',
            createdAtMs: toMs(data.createdAt),
          };
        })
      : [],
    auditLogs: logsSnap
      ? logsSnap.docs.map((d) => {
          const data = d.data();
          return {
            logId: d.id,
            actorId: String(data.actorId),
            action: String(data.action),
            targetPath: data.targetPath ? String(data.targetPath) : undefined,
            summary: String(data.summary),
            timestampMs: toMs(data.timestamp),
          };
        })
      : [],
  };
}

export async function saveRankingWeights(weights: RankingWeights, actorId: string) {
  try {
    await setDoc(
      doc(db, 'settings', 'ranking'),
      {
        settingId: 'ranking',
        supportWeight: weights.supportWeight,
        severityWeight: weights.severityWeight,
        recencyWeight: weights.recencyWeight,
        impactWeight: weights.impactWeight,
        updatedBy: actorId,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    const logId = generateId('log');
    await setDoc(doc(db, 'auditLogs', logId), {
      logId,
      actorId,
      action: 'UPDATE_WEIGHTS',
      targetPath: 'settings/ranking',
      summary: `Updated ranking weights: support=${weights.supportWeight}, severity=${weights.severityWeight}, recency=${weights.recencyWeight}, impact=${weights.impactWeight}`,
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/ranking');
  }
}

export async function createCityRecord(city: Omit<CityRecord, 'cityId'>, actorId: string) {
  const cityId = cleanId(city.name.toLowerCase());
  try {
    await setDoc(doc(db, 'cities', cityId), {
      ...city,
      cityId,
      createdAt: serverTimestamp(),
    });
    const logId = generateId('log');
    await setDoc(doc(db, 'auditLogs', logId), {
      logId,
      actorId,
      action: 'ADD_CITY',
      targetPath: `cities/${cityId}`,
      summary: `Added city ${city.name}, ${city.state}`,
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `cities/${cityId}`);
  }
}

export async function createDepartmentRecord(dept: Omit<DepartmentRecord, 'departmentId'>, actorId: string) {
  const departmentId = cleanId(dept.name.toLowerCase().replace(/\s+/g, '-'));
  try {
    await setDoc(doc(db, 'departments', departmentId), {
      ...dept,
      departmentId,
      createdAt: serverTimestamp(),
    });
    const logId = generateId('log');
    await setDoc(doc(db, 'auditLogs', logId), {
      logId,
      actorId,
      action: 'ADD_DEPT',
      targetPath: `departments/${departmentId}`,
      summary: `Added department ${dept.name} (${dept.code})`,
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `departments/${departmentId}`);
  }
}

export async function upsertOfficerRecord(officer: OfficerRecord, actorId: string) {
  try {
    await setDoc(doc(db, 'officers', cleanId(officer.uid)), {
      uid: cleanId(officer.uid),
      displayName: officer.displayName.slice(0, 80),
      departmentId: cleanId(officer.departmentId),
      city: officer.city.slice(0, 80),
      badgeNumber: (officer.badgeNumber || '').slice(0, 40),
      verified: officer.verified,
      createdAt: serverTimestamp(),
    });
    const logId = generateId('log');
    await setDoc(doc(db, 'auditLogs', logId), {
      logId,
      actorId,
      action: 'VERIFY_OFFICER',
      targetPath: `officers/${officer.uid}`,
      summary: `Verified officer ${officer.displayName} in ${officer.departmentId}`,
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `officers/${officer.uid}`);
  }
}

export async function updateModerationReportStatus(reportId: string, status: 'Reviewed' | 'Dismissed') {
  try {
    await updateDoc(doc(db, 'reports', reportId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function deleteIssueAsAdmin(issueId: string, actorId: string) {
  try {
    await deleteDoc(doc(db, 'issues', issueId));
    const logId = generateId('log');
    await setDoc(doc(db, 'auditLogs', logId), {
      logId,
      actorId,
      action: 'DELETE_ISSUE',
      targetPath: `issues/${issueId}`,
      summary: `Removed issue ${issueId}`,
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `issues/${issueId}`);
  }
}

export async function deleteAllDemoIssues(actorId: string, knownDemoIds?: string[]): Promise<number> {
  let targetIds: string[] = [];

  if (knownDemoIds && knownDemoIds.length > 0) {
    targetIds = Array.from(new Set(knownDemoIds.filter(Boolean))).slice(0, 50);
  } else {
    try {
      const snap = await getDocs(
        query(collection(db, 'issues'), where('isDemo', '==', true), limit(50)),
      );
      if (snap.empty) return 0;
      targetIds = snap.docs.map((d) => d.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'issues');
    }
  }

  if (targetIds.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    targetIds.forEach((id) => batch.delete(doc(db, 'issues', id)));
    const logId = generateId('log');
    batch.set(doc(db, 'auditLogs', logId), {
      logId,
      actorId,
      action: 'DELETE_DEMO_ISSUES',
      targetPath: 'issues',
      summary: `Removed ${targetIds.length} sample issues from Firestore`,
      timestamp: serverTimestamp(),
    });
    await batch.commit();
    return targetIds.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'issues');
  }
}

export async function fetchRankingWeights(): Promise<RankingWeights | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'ranking'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      supportWeight: Number(d.supportWeight ?? 0.35),
      severityWeight: Number(d.severityWeight ?? 0.4),
      recencyWeight: Number(d.recencyWeight ?? 0.15),
      impactWeight: Number(d.impactWeight ?? 0.1),
    };
  } catch {
    return null;
  }
}

function mapFeedbackDoc(id: string, d: Record<string, unknown>): FeedbackRecord {
  return {
    feedbackId: String(d.feedbackId || id),
    userId: String(d.userId || ''),
    authorName: String(d.authorName || 'Citizen'),
    category: (d.category as FeedbackCategory) || 'general',
    rating: Number(d.rating ?? 5),
    subject: String(d.subject || ''),
    message: String(d.message || ''),
    pageContext: d.pageContext ? String(d.pageContext) : undefined,
    status: (d.status as FeedbackStatus) || 'New',
    adminReply: d.adminReply ? String(d.adminReply) : undefined,
    createdAtMs: toMs(d.createdAt),
    updatedAtMs: toMs(d.updatedAt),
  };
}

export async function submitFeedback(params: {
  user: UserProfile;
  category: FeedbackCategory;
  rating: number;
  subject: string;
  message: string;
  pageContext?: string;
}): Promise<FeedbackRecord> {
  const feedbackId = generateId('fb');
  const clampedRating = Math.min(5, Math.max(1, Math.round(params.rating)));
  const subject = params.subject.trim().slice(0, 120);
  const message = params.message.trim().slice(0, 1500);
  const authorName = (params.user.displayName || 'Citizen').trim().slice(0, 80);
  const pageContext = (params.pageContext || '').trim().slice(0, 60);

  const payload: Record<string, unknown> = {
    feedbackId,
    userId: params.user.uid,
    authorName,
    category: params.category,
    rating: clampedRating,
    subject,
    message,
    status: 'New',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (pageContext) payload.pageContext = pageContext;

  try {
    await setDoc(doc(db, 'feedback', feedbackId), payload);
    return {
      feedbackId,
      userId: params.user.uid,
      authorName,
      category: params.category,
      rating: clampedRating,
      subject,
      message,
      pageContext: pageContext || undefined,
      status: 'New',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `feedback/${feedbackId}`);
  }
}

export async function fetchMyFeedback(userId: string): Promise<FeedbackRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'feedback'), where('userId', '==', userId), limit(30)),
    );
    return snap.docs
      .map((d) => mapFeedbackDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'feedback');
  }
}

export async function fetchAllFeedback(): Promise<FeedbackRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'feedback'), orderBy('createdAt', 'desc'), limit(50)),
    );
    return snap.docs.map((d) => mapFeedbackDoc(d.id, d.data() as Record<string, unknown>));
  } catch {
    return [];
  }
}

export async function updateFeedbackStatus(
  feedbackId: string,
  status: FeedbackStatus,
  adminReply: string,
  actorId: string,
) {
  try {
    const trimmedReply = adminReply.trim().slice(0, 600);
    const updatePayload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (trimmedReply) {
      updatePayload.adminReply = trimmedReply;
    }
    await updateDoc(doc(db, 'feedback', feedbackId), updatePayload);
    const logId = generateId('log');
    await setDoc(doc(db, 'auditLogs', logId), {
      logId,
      actorId,
      action: 'REVIEW_FEEDBACK',
      targetPath: `feedback/${feedbackId}`,
      summary: `Updated feedback ${feedbackId} to ${status}`,
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `feedback/${feedbackId}`);
  }
}

export async function deleteFeedbackRecord(feedbackId: string) {
  try {
    await deleteDoc(doc(db, 'feedback', feedbackId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `feedback/${feedbackId}`);
  }
}
