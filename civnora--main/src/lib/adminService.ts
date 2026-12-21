import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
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
  AdminRoleAssignment,
  AdminSubRole,
  ALL_CATEGORIES,
  AnnouncementRecord,
  AuditLogEntry,
  CivicIssue,
  CivicPoll,
  DEFAULT_SLA_HOURS,
  DepartmentRecord,
  EmergencyAlert,
  EmergencyStatus,
  EscalationRecord,
  EscalationStatus,
  InfrastructureProject,
  IssueCategory,
  ProjectMilestone,
  ProjectStatus,
  SlaPolicy,
  UserProfile,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import { cleanId, generateId } from './firestoreService';

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  if (typeof val === 'number') return val;
  return Date.now();
}

async function writeAuditLog(actorId: string, action: string, targetPath: string, summary: string) {
  const logId = generateId('log');
  await setDoc(doc(db, 'auditLogs', logId), {
    logId,
    actorId,
    action: action.slice(0, 80),
    targetPath: targetPath.slice(0, 200),
    summary: summary.slice(0, 400),
    timestamp: serverTimestamp(),
  });
}

// ---------- CITIZENS ----------
export async function fetchCitizens(max = 100): Promise<{ citizens: UserProfile[]; totalCount: number }> {
  try {
    const [countSnap, listSnap] = await Promise.all([
      getCountFromServer(query(collection(db, 'users'), where('civicPoints', '>=', 0))).catch(() => null),
      getDocs(query(collection(db, 'users'), where('civicPoints', '>=', 0), orderBy('civicPoints', 'desc'), limit(max))),
    ]);
    const citizens: UserProfile[] = listSnap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        displayName: String(data.displayName || 'Citizen'),
        role: (data.role as UserProfile['role']) || 'citizen',
        city: data.city ? String(data.city) : undefined,
        state: data.state ? String(data.state) : undefined,
        photoURL: data.photoURL ? String(data.photoURL) : undefined,
        civicPoints: Number(data.civicPoints ?? 0),
        issuesReported: Number(data.issuesReported ?? 0),
        issuesSupported: Number(data.issuesSupported ?? 0),
        issuesConfirmed: Number(data.issuesConfirmed ?? 0),
        suspended: Boolean(data.suspended),
        createdAt: toMs(data.createdAt),
        updatedAt: toMs(data.updatedAt),
      };
    });
    return {
      citizens,
      totalCount: countSnap ? countSnap.data().count : citizens.length,
    };
  } catch (err) {
    console.warn('fetchCitizens error:', err);
    return { citizens: [], totalCount: 0 };
  }
}

export async function toggleCitizenSuspended(uid: string, suspended: boolean, actorId: string) {
  try {
    await updateDoc(doc(db, 'users', uid), {
      suspended,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actorId,
      suspended ? 'SUSPEND_CITIZEN' : 'RESTORE_CITIZEN',
      `users/${uid}`,
      `${suspended ? 'Suspended' : 'Restored'} citizen account ${uid}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// ---------- DEPARTMENTS & OFFICERS ----------
export async function updateDepartmentRecord(
  dept: DepartmentRecord,
  actorId: string,
) {
  try {
    await updateDoc(doc(db, 'departments', dept.departmentId), {
      name: dept.name.trim().slice(0, 80),
      code: dept.code.trim().toUpperCase().slice(0, 16),
      city: (dept.city || 'Pune').slice(0, 80),
      slaHours: Math.max(1, Math.min(720, Number(dept.slaHours) || 48)),
      active: Boolean(dept.active),
    });
    await writeAuditLog(
      actorId,
      'UPDATE_DEPT',
      `departments/${dept.departmentId}`,
      `Updated department ${dept.name} (active=${dept.active}, SLA=${dept.slaHours}h)`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `departments/${dept.departmentId}`);
  }
}

export async function setOfficerActiveState(uid: string, active: boolean, actorId: string) {
  try {
    await updateDoc(doc(db, 'officers', cleanId(uid)), {
      active,
      verified: active,
    });
    await writeAuditLog(
      actorId,
      active ? 'ACTIVATE_OFFICER' : 'DEACTIVATE_OFFICER',
      `officers/${uid}`,
      `${active ? 'Activated' : 'Deactivated'} officer ${uid}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `officers/${uid}`);
  }
}

export async function assignIssueToOfficer(
  issue: CivicIssue,
  officerUid: string,
  officerName: string,
  departmentId: string,
  actorId: string,
) {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'issues', issue.issueId), {
      assignedOfficer: cleanId(officerUid),
      assignedDepartment: cleanId(departmentId),
      status: issue.status === 'Submitted' || issue.status === 'Under Review' || issue.status === 'Verified'
        ? 'Assigned'
        : issue.status,
      updatedAt: serverTimestamp(),
    });
    const historyId = generateId('hist');
    batch.set(doc(db, 'issues', issue.issueId, 'history', historyId), {
      historyId,
      issueId: issue.issueId,
      previousStatus: issue.status,
      newStatus: issue.status === 'Submitted' || issue.status === 'Under Review' || issue.status === 'Verified'
        ? 'Assigned'
        : issue.status,
      updatedBy: actorId,
      updatedByName: 'Admin Command Center',
      explanation: `Assigned to ${officerName} (${departmentId}).`.slice(0, 600),
      timestamp: serverTimestamp(),
    });
    const logId = generateId('log');
    batch.set(doc(db, 'auditLogs', logId), {
      logId,
      actorId,
      action: 'ASSIGN_ISSUE',
      targetPath: `issues/${issue.issueId}`,
      summary: `Assigned "${issue.title.slice(0, 60)}" to ${officerName}`,
      timestamp: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `issues/${issue.issueId}`);
  }
}

// ---------- ADMIN RBAC ROLES ----------
export async function fetchAdminRoles(): Promise<AdminRoleAssignment[]> {
  try {
    const snap = await getDocs(query(collection(db, 'adminRoles'), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        displayName: String(data.displayName || 'Staff Member'),
        email: String(data.email || ''),
        adminRole: (data.adminRole as AdminSubRole) || 'field_officer',
        city: String(data.city || 'Pune'),
        departmentId: data.departmentId ? String(data.departmentId) : undefined,
        region: data.region ? String(data.region) : undefined,
        active: Boolean(data.active),
        grantedBy: String(data.grantedBy || ''),
        createdAtMs: toMs(data.createdAt),
        updatedAtMs: toMs(data.updatedAt),
      };
    });
  } catch {
    return [];
  }
}

export async function upsertAdminRole(
  record: Omit<AdminRoleAssignment, 'createdAtMs' | 'updatedAtMs' | 'grantedBy'>,
  actorId: string,
) {
  const uid = cleanId(record.uid);
  try {
    await setDoc(doc(db, 'adminRoles', uid), {
      uid,
      displayName: record.displayName.trim().slice(0, 80),
      email: (record.email || '').trim().slice(0, 200),
      adminRole: record.adminRole,
      city: (record.city || 'Pune').trim().slice(0, 80),
      departmentId: (record.departmentId || '').slice(0, 64),
      region: (record.region || '').trim().slice(0, 80),
      active: Boolean(record.active),
      grantedBy: actorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actorId,
      'ASSIGN_RBAC_ROLE',
      `adminRoles/${uid}`,
      `Set ${record.displayName} role to ${record.adminRole} (active=${record.active})`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `adminRoles/${uid}`);
  }
}

export async function deleteAdminRole(uid: string, actorId: string) {
  const id = cleanId(uid);
  try {
    await deleteDoc(doc(db, 'adminRoles', id));
    await writeAuditLog(actorId, 'REVOKE_RBAC_ROLE', `adminRoles/${id}`, `Revoked RBAC role for ${id}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `adminRoles/${id}`);
  }
}

// ---------- SLA POLICIES & ESCALATIONS ----------
export async function fetchSlaPolicies(): Promise<Record<IssueCategory, SlaPolicy>> {
  const map = {} as Record<IssueCategory, SlaPolicy>;
  ALL_CATEGORIES.forEach((cat) => {
    map[cat] = {
      category: cat,
      resolutionHours: DEFAULT_SLA_HOURS[cat],
      warningThresholdPct: 75,
      escalateToRole: cat === 'water' || cat === 'traffic' ? 'city_admin' : 'department_admin',
      updatedAtMs: Date.now(),
    };
  });
  try {
    const snap = await getDocs(query(collection(db, 'slaPolicies'), limit(20)));
    snap.docs.forEach((d) => {
      const data = d.data();
      const cat = d.id as IssueCategory;
      if (ALL_CATEGORIES.includes(cat)) {
        map[cat] = {
          category: cat,
          resolutionHours: Number(data.resolutionHours ?? DEFAULT_SLA_HOURS[cat]),
          warningThresholdPct: Number(data.warningThresholdPct ?? 75),
          escalateToRole: (data.escalateToRole as AdminSubRole) || 'department_admin',
          updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
          updatedAtMs: toMs(data.updatedAt),
        };
      }
    });
  } catch {
    // Use defaults if unreadable
  }
  return map;
}

export async function saveSlaPolicy(policy: Omit<SlaPolicy, 'updatedAtMs' | 'updatedBy'>, actorId: string) {
  try {
    await setDoc(doc(db, 'slaPolicies', policy.category), {
      category: policy.category,
      resolutionHours: Math.max(1, Math.min(720, Number(policy.resolutionHours) || 48)),
      warningThresholdPct: Math.max(10, Math.min(95, Number(policy.warningThresholdPct) || 75)),
      escalateToRole: policy.escalateToRole,
      updatedBy: actorId,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actorId,
      'UPDATE_SLA_POLICY',
      `slaPolicies/${policy.category}`,
      `Set SLA for ${policy.category}: ${policy.resolutionHours}h, escalate to ${policy.escalateToRole}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `slaPolicies/${policy.category}`);
  }
}

export async function fetchEscalations(): Promise<EscalationRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'escalations'), orderBy('createdAt', 'desc'), limit(50)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        escalationId: String(data.escalationId || d.id),
        issueId: String(data.issueId || ''),
        issueTitle: String(data.issueTitle || ''),
        category: (data.category as IssueCategory) || 'other',
        hoursOverdue: Number(data.hoursOverdue ?? 0),
        previousOwner: data.previousOwner ? String(data.previousOwner) : undefined,
        escalatedToRole: (data.escalatedToRole as AdminSubRole) || 'city_admin',
        escalatedToName: String(data.escalatedToName || ''),
        reason: String(data.reason || ''),
        status: (data.status as EscalationStatus) || 'Open',
        createdBy: String(data.createdBy || ''),
        createdAtMs: toMs(data.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export async function createEscalation(params: {
  issue: CivicIssue;
  hoursOverdue: number;
  escalatedToRole: AdminSubRole;
  escalatedToName: string;
  reason: string;
  actorId: string;
}): Promise<EscalationRecord> {
  const escalationId = generateId('esc');
  try {
    await setDoc(doc(db, 'escalations', escalationId), {
      escalationId,
      issueId: params.issue.issueId,
      issueTitle: params.issue.title.slice(0, 160),
      category: params.issue.category,
      hoursOverdue: Math.max(0, Math.round(params.hoursOverdue)),
      previousOwner: (params.issue.assignedOfficer || 'unassigned').slice(0, 128),
      escalatedToRole: params.escalatedToRole,
      escalatedToName: params.escalatedToName.trim().slice(0, 100),
      reason: params.reason.trim().slice(0, 500),
      status: 'Open',
      createdBy: params.actorId,
      createdAt: serverTimestamp(),
    });
    await writeAuditLog(
      params.actorId,
      'ESCALATE_ISSUE',
      `escalations/${escalationId}`,
      `Escalated "${params.issue.title.slice(0, 50)}" (${Math.round(params.hoursOverdue)}h overdue) to ${params.escalatedToName}`,
    );
    return {
      escalationId,
      issueId: params.issue.issueId,
      issueTitle: params.issue.title,
      category: params.issue.category,
      hoursOverdue: Math.round(params.hoursOverdue),
      previousOwner: params.issue.assignedOfficer,
      escalatedToRole: params.escalatedToRole,
      escalatedToName: params.escalatedToName,
      reason: params.reason,
      status: 'Open',
      createdBy: params.actorId,
      createdAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `escalations/${escalationId}`);
  }
}

export async function updateEscalationStatus(
  escalationId: string,
  status: EscalationStatus,
  actorId: string,
) {
  try {
    await updateDoc(doc(db, 'escalations', escalationId), { status });
    await writeAuditLog(
      actorId,
      'UPDATE_ESCALATION',
      `escalations/${escalationId}`,
      `Updated escalation ${escalationId} to ${status}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `escalations/${escalationId}`);
  }
}

// ---------- EMERGENCIES ----------
export async function fetchEmergencies(activeOnly = false): Promise<EmergencyAlert[]> {
  try {
    const q = activeOnly
      ? query(
          collection(db, 'emergencies'),
          where('status', 'in', ['Active', 'Responding', 'Contained']),
          limit(20),
        )
      : query(collection(db, 'emergencies'), orderBy('createdAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        alertId: String(data.alertId || d.id),
        title: String(data.title || ''),
        message: String(data.message || ''),
        category: (data.category as EmergencyAlert['category']) || 'Other',
        severity: (data.severity as EmergencyAlert['severity']) || 'High',
        city: String(data.city || 'Pune'),
        area: data.area ? String(data.area) : '',
        latitude: Number(data.latitude ?? 18.5204),
        longitude: Number(data.longitude ?? 73.8567),
        radiusMeters: Number(data.radiusMeters ?? 1500),
        assignedTeam: data.assignedTeam ? String(data.assignedTeam) : '',
        status: (data.status as EmergencyStatus) || 'Active',
        broadcastCount: Number(data.broadcastCount ?? 0),
        createdBy: String(data.createdBy || ''),
        createdAtMs: toMs(data.createdAt),
        updatedAtMs: toMs(data.updatedAt),
      };
    });
  } catch {
    return [];
  }
}

export async function publishEmergencyAlert(
  params: Omit<EmergencyAlert, 'alertId' | 'createdAtMs' | 'updatedAtMs' | 'createdBy' | 'broadcastCount'>,
  notifyUids: string[],
  actorId: string,
): Promise<EmergencyAlert> {
  const alertId = generateId('emg');
  const uniqueRecipients = Array.from(new Set(notifyUids.filter(Boolean))).slice(0, 40);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'emergencies', alertId), {
      alertId,
      title: params.title.trim().slice(0, 140),
      message: params.message.trim().slice(0, 1500),
      category: params.category,
      severity: params.severity,
      city: params.city.trim().slice(0, 80),
      area: (params.area || '').trim().slice(0, 140),
      latitude: Number(params.latitude),
      longitude: Number(params.longitude),
      radiusMeters: Math.max(50, Math.min(50000, Number(params.radiusMeters) || 1500)),
      assignedTeam: (params.assignedTeam || '').trim().slice(0, 120),
      status: params.status || 'Active',
      broadcastCount: uniqueRecipients.length,
      createdBy: actorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    uniqueRecipients.forEach((uid) => {
      const nId = generateId('notif');
      batch.set(doc(db, 'notifications', nId), {
        notificationId: nId,
        userId: uid,
        senderId: actorId,
        title: `[${params.severity} Alert] ${params.title}`.slice(0, 120),
        message: params.message.slice(0, 400),
        isRead: false,
        createdAt: serverTimestamp(),
      });
    });
    const logId = generateId('log');
    batch.set(doc(db, 'auditLogs', logId), {
      logId,
      actorId,
      action: 'PUBLISH_EMERGENCY',
      targetPath: `emergencies/${alertId}`,
      summary: `Published ${params.severity} alert "${params.title.slice(0, 60)}" to ${uniqueRecipients.length} citizens`,
      timestamp: serverTimestamp(),
    });
    await batch.commit();
    return {
      ...params,
      alertId,
      broadcastCount: uniqueRecipients.length,
      createdBy: actorId,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `emergencies/${alertId}`);
  }
}

export async function updateEmergencyStatus(
  alert: EmergencyAlert,
  status: EmergencyStatus,
  assignedTeam: string,
  actorId: string,
) {
  try {
    await updateDoc(doc(db, 'emergencies', alert.alertId), {
      status,
      assignedTeam: assignedTeam.trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actorId,
      'UPDATE_EMERGENCY',
      `emergencies/${alert.alertId}`,
      `Updated emergency "${alert.title.slice(0, 50)}" to ${status}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencies/${alert.alertId}`);
  }
}

// ---------- INFRASTRUCTURE PROJECTS ----------
export async function fetchProjects(): Promise<InfrastructureProject[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'projects'), orderBy('createdAt', 'desc'), limit(40)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        projectId: String(data.projectId || d.id),
        title: String(data.title || ''),
        description: String(data.description || ''),
        departmentId: String(data.departmentId || 'public-works'),
        city: String(data.city || 'Pune'),
        budgetAllocated: Number(data.budgetAllocated ?? 0),
        budgetSpent: Number(data.budgetSpent ?? 0),
        progressPct: Number(data.progressPct ?? 0),
        status: (data.status as ProjectStatus) || 'Planned',
        latitude: Number(data.latitude ?? 18.5204),
        longitude: Number(data.longitude ?? 73.8567),
        milestones: Array.isArray(data.milestones) ? (data.milestones as ProjectMilestone[]) : [],
        evidenceUrl: data.evidenceUrl ? String(data.evidenceUrl) : undefined,
        isPublished: Boolean(data.isPublished),
        createdBy: String(data.createdBy || ''),
        createdAtMs: toMs(data.createdAt),
        updatedAtMs: toMs(data.updatedAt),
      };
    });
  } catch {
    return [];
  }
}

export async function createProject(
  params: Omit<InfrastructureProject, 'projectId' | 'createdBy' | 'createdAtMs' | 'updatedAtMs'>,
  actorId: string,
): Promise<InfrastructureProject> {
  const projectId = generateId('proj');
  try {
    const payload: Record<string, unknown> = {
      projectId,
      title: params.title.trim().slice(0, 140),
      description: params.description.trim().slice(0, 1500),
      departmentId: cleanId(params.departmentId),
      city: params.city.trim().slice(0, 80),
      budgetAllocated: Math.max(0, Number(params.budgetAllocated) || 0),
      budgetSpent: Math.max(0, Number(params.budgetSpent) || 0),
      progressPct: Math.max(0, Math.min(100, Number(params.progressPct) || 0)),
      status: params.status,
      latitude: Number(params.latitude),
      longitude: Number(params.longitude),
      milestones: params.milestones.slice(0, 15),
      isPublished: Boolean(params.isPublished),
      createdBy: actorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.evidenceUrl?.trim()) {
      payload.evidenceUrl = params.evidenceUrl.trim().slice(0, 500);
    }
    await setDoc(doc(db, 'projects', projectId), payload);
    await writeAuditLog(
      actorId,
      'CREATE_PROJECT',
      `projects/${projectId}`,
      `Created infrastructure project "${params.title.slice(0, 60)}"`,
    );
    return {
      ...params,
      projectId,
      createdBy: actorId,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `projects/${projectId}`);
  }
}

export async function updateProject(
  project: InfrastructureProject,
  actorId: string,
) {
  try {
    const payload: Record<string, unknown> = {
      title: project.title.trim().slice(0, 140),
      description: project.description.trim().slice(0, 1500),
      departmentId: cleanId(project.departmentId),
      city: project.city.trim().slice(0, 80),
      budgetAllocated: Math.max(0, Number(project.budgetAllocated) || 0),
      budgetSpent: Math.max(0, Number(project.budgetSpent) || 0),
      progressPct: Math.max(0, Math.min(100, Number(project.progressPct) || 0)),
      status: project.status,
      milestones: project.milestones.slice(0, 15),
      isPublished: Boolean(project.isPublished),
      updatedAt: serverTimestamp(),
    };
    if (project.evidenceUrl?.trim()) {
      payload.evidenceUrl = project.evidenceUrl.trim().slice(0, 500);
    }
    await updateDoc(doc(db, 'projects', project.projectId), payload);
    await writeAuditLog(
      actorId,
      'UPDATE_PROJECT',
      `projects/${project.projectId}`,
      `Updated project "${project.title.slice(0, 50)}" (${project.progressPct}%, published=${project.isPublished})`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `projects/${project.projectId}`);
  }
}

export async function deleteProject(projectId: string, actorId: string) {
  try {
    await deleteDoc(doc(db, 'projects', projectId));
    await writeAuditLog(actorId, 'DELETE_PROJECT', `projects/${projectId}`, `Deleted project ${projectId}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `projects/${projectId}`);
  }
}

// ---------- POLLS & SURVEYS ----------
export async function fetchPolls(): Promise<CivicPoll[]> {
  try {
    const snap = await getDocs(query(collection(db, 'polls'), orderBy('createdAt', 'desc'), limit(30)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        pollId: String(data.pollId || d.id),
        title: String(data.title || ''),
        question: String(data.question || ''),
        city: String(data.city || 'All Cities'),
        options: Array.isArray(data.options) ? (data.options as string[]) : [],
        voteCounts: Array.isArray(data.voteCounts) ? (data.voteCounts as number[]) : [],
        totalVotes: Number(data.totalVotes ?? 0),
        status: (data.status as 'Active' | 'Closed') || 'Active',
        closesAt: data.closesAt ? String(data.closesAt) : undefined,
        createdBy: String(data.createdBy || ''),
        createdAtMs: toMs(data.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export async function createPoll(
  params: { title: string; question: string; city: string; options: string[]; closesAt?: string },
  actorId: string,
): Promise<CivicPoll> {
  const pollId = generateId('poll');
  const cleanOptions = params.options.map((o) => o.trim()).filter(Boolean).slice(0, 6);
  const voteCounts = cleanOptions.map(() => 0);
  try {
    const payload: Record<string, unknown> = {
      pollId,
      title: params.title.trim().slice(0, 120),
      question: params.question.trim().slice(0, 400),
      city: (params.city || 'All Cities').trim().slice(0, 80),
      options: cleanOptions,
      voteCounts,
      totalVotes: 0,
      status: 'Active',
      createdBy: actorId,
      createdAt: serverTimestamp(),
    };
    if (params.closesAt) payload.closesAt = params.closesAt.slice(0, 40);
    await setDoc(doc(db, 'polls', pollId), payload);
    await writeAuditLog(actorId, 'CREATE_POLL', `polls/${pollId}`, `Created poll "${params.title.slice(0, 60)}"`);
    return {
      pollId,
      title: params.title,
      question: params.question,
      city: params.city || 'All Cities',
      options: cleanOptions,
      voteCounts,
      totalVotes: 0,
      status: 'Active',
      closesAt: params.closesAt,
      createdBy: actorId,
      createdAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `polls/${pollId}`);
  }
}

export async function setPollStatus(pollId: string, status: 'Active' | 'Closed', actorId: string) {
  try {
    await updateDoc(doc(db, 'polls', pollId), { status });
    await writeAuditLog(actorId, 'UPDATE_POLL', `polls/${pollId}`, `Set poll ${pollId} status to ${status}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `polls/${pollId}`);
  }
}

// ---------- ANNOUNCEMENTS ----------
export async function fetchAnnouncements(): Promise<AnnouncementRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(40)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        announcementId: String(data.announcementId || d.id),
        title: String(data.title || ''),
        body: String(data.body || ''),
        city: String(data.city || 'All Cities'),
        tone: (data.tone as AnnouncementRecord['tone']) || 'info',
        scheduledFor: data.scheduledFor ? String(data.scheduledFor) : undefined,
        status: (data.status as AnnouncementRecord['status']) || 'Scheduled',
        createdBy: String(data.createdBy || ''),
        createdAtMs: toMs(data.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export async function createAnnouncement(
  params: Omit<AnnouncementRecord, 'announcementId' | 'createdBy' | 'createdAtMs'>,
  actorId: string,
): Promise<AnnouncementRecord> {
  const announcementId = generateId('ann');
  try {
    const payload: Record<string, unknown> = {
      announcementId,
      title: params.title.trim().slice(0, 140),
      body: params.body.trim().slice(0, 1200),
      city: (params.city || 'All Cities').trim().slice(0, 80),
      tone: params.tone,
      status: params.status,
      createdBy: actorId,
      createdAt: serverTimestamp(),
    };
    if (params.scheduledFor) payload.scheduledFor = params.scheduledFor.slice(0, 40);
    await setDoc(doc(db, 'announcements', announcementId), payload);
    await writeAuditLog(
      actorId,
      'CREATE_ANNOUNCEMENT',
      `announcements/${announcementId}`,
      `Created announcement "${params.title.slice(0, 60)}" (${params.status})`,
    );
    return {
      ...params,
      announcementId,
      createdBy: actorId,
      createdAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `announcements/${announcementId}`);
  }
}

export async function updateAnnouncementStatus(
  announcementId: string,
  status: AnnouncementRecord['status'],
  actorId: string,
) {
  try {
    await updateDoc(doc(db, 'announcements', announcementId), { status });
    await writeAuditLog(
      actorId,
      'UPDATE_ANNOUNCEMENT',
      `announcements/${announcementId}`,
      `Updated announcement ${announcementId} to ${status}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `announcements/${announcementId}`);
  }
}

// ---------- AUDIT LOG PAGINATION ----------
export async function fetchAuditLogs(max = 80): Promise<AuditLogEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), limit(max)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        logId: d.id,
        actorId: String(data.actorId),
        action: String(data.action),
        targetPath: data.targetPath ? String(data.targetPath) : undefined,
        summary: String(data.summary),
        timestampMs: toMs(data.timestamp),
      };
    });
  } catch {
    return [];
  }
}

// ---------- SLA HELPER ----------
export function evaluateIssueSla(
  issue: CivicIssue,
  policies: Record<IssueCategory, SlaPolicy>,
): { status: 'met' | 'on_track' | 'approaching' | 'overdue'; hoursElapsed: number; deadlineHours: number; hoursRemaining: number } {
  const policy = policies[issue.category];
  const deadlineHours = policy?.resolutionHours ?? DEFAULT_SLA_HOURS[issue.category] ?? 48;
  const warningPct = policy?.warningThresholdPct ?? 75;
  const endMs =
    issue.status === 'Resolved' || issue.status === 'Closed'
      ? issue.resolvedAtMs || issue.updatedAtMs
      : Date.now();
  const hoursElapsed = Math.max(0, (endMs - issue.createdAtMs) / 3_600_000);
  const hoursRemaining = deadlineHours - hoursElapsed;

  if (issue.status === 'Resolved' || issue.status === 'Closed' || issue.status === 'Rejected') {
    return { status: 'met', hoursElapsed, deadlineHours, hoursRemaining };
  }
  if (hoursElapsed > deadlineHours) {
    return { status: 'overdue', hoursElapsed, deadlineHours, hoursRemaining };
  }
  if (hoursElapsed >= deadlineHours * (warningPct / 100)) {
    return { status: 'approaching', hoursElapsed, deadlineHours, hoursRemaining };
  }
  return { status: 'on_track', hoursElapsed, deadlineHours, hoursRemaining };
}
