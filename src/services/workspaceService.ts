import type { User } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatDayBadge, sanitizeLogbookEntryInput } from '../lib/logbookUtils';
import { sanitizeOpportunityInput, sanitizeParticipants } from '../lib/opportunityUtils';
import {
  BLUEPRINT_LIMITS,
  NOTE_CATEGORY_LABELS,
  RESOURCE_CATEGORY_LABELS,
  STATUS_LABELS,
  type ActivityTargetType,
  type ActivityType,
  type CurrencyCode,
  type LogbookEntry,
  type LogbookEntryInput,
  type NoteCategory,
  type Opportunity,
  type OpportunityInput,
  type OpportunityParticipant,
  type OpportunityStatus,
  type ResourceCategory,
  type TeamMember,
  type TeamNote,
  type TeamNoteInput,
  type TeamResource,
  type TeamResourceInput,
  type TeamWorkspace,
  type UserProfile,
} from '../types/tracker';

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`;
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'CREW-';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      return data;
    }

    const newProfile = {
      uid: user.uid,
      displayName: (user.displayName || user.email?.split('@')[0] || 'Teammate').slice(
        0,
        BLUEPRINT_LIMITS.DISPLAY_NAME_MAX,
      ),
      email: (user.email || 'member@crewtrack.app').slice(0, 160),
      photoURL: (user.photoURL || '').slice(0, 500),
      activeTeamId: '',
      teamIds: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, newProfile);
    const created = await getDoc(userRef);
    return (created.data() as UserProfile) ?? (newProfile as unknown as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function fetchUserTeams(teamIds: string[]): Promise<TeamWorkspace[]> {
  const validIds = teamIds.filter((id) => BLUEPRINT_LIMITS.ID_PATTERN.test(id));
  const results: TeamWorkspace[] = [];
  for (const teamId of validIds) {
    try {
      const snap = await getDoc(doc(db, 'teams', teamId));
      if (snap.exists()) {
        results.push(snap.data() as TeamWorkspace);
      }
    } catch {
      // Skip inaccessible or deleted teams cleanly
    }
  }
  return results;
}

export async function setActiveTeam(uid: string, teamId: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeTeamId: teamId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createTeamWorkspace(
  user: User,
  params: { name: string; currency: CurrencyCode; specialty: string },
): Promise<string> {
  const teamId = generateId('team');
  const inviteCode = generateInviteCode();
  const cleanName = params.name.trim().slice(0, BLUEPRINT_LIMITS.TEAM_NAME_MAX) || 'My Team';
  const cleanSpecialty = params.specialty.trim().slice(0, BLUEPRINT_LIMITS.SPECIALTY_MAX) || 'Full-Stack';
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Team Lead').slice(
    0,
    BLUEPRINT_LIMITS.DISPLAY_NAME_MAX,
  );

  const batch = writeBatch(db);

  batch.set(doc(db, 'teams', teamId), {
    id: teamId,
    name: cleanName,
    currency: params.currency,
    inviteCode,
    ownerId: user.uid,
    memberCount: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'teams', teamId, 'members', user.uid), {
    uid: user.uid,
    teamId,
    displayName,
    photoURL: (user.photoURL || '').slice(0, 500),
    specialty: cleanSpecialty,
    role: 'admin',
    joinedViaCode: inviteCode,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'invites', inviteCode), {
    code: inviteCode,
    teamId,
    teamName: cleanName,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', user.uid), {
    activeTeamId: teamId,
    teamIds: arrayUnion(teamId),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return teamId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `teams/${teamId}`);
  }
}

export async function joinTeamByInviteCode(
  user: User,
  params: { inviteCode: string; specialty: string },
): Promise<{ teamId: string; teamName: string }> {
  const normalizedCode = params.inviteCode.trim().toUpperCase();
  if (!BLUEPRINT_LIMITS.CODE_PATTERN.test(normalizedCode) || normalizedCode.length < 4) {
    throw new Error('Enter a valid invite code (for example, CREW-XXXXXX).');
  }

  let inviteSnap;
  try {
    inviteSnap = await getDoc(doc(db, 'invites', normalizedCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `invites/${normalizedCode}`);
  }

  if (!inviteSnap.exists()) {
    throw new Error('No team workspace found for that invite code. Double-check with your teammate.');
  }

  const invite = inviteSnap.data() as { teamId: string; teamName: string };
  const teamId = invite.teamId;

  // Check if user is already a member
  let alreadyMember = false;
  try {
    const memberSnap = await getDoc(doc(db, 'teams', teamId, 'members', user.uid));
    alreadyMember = memberSnap.exists();
  } catch {
    alreadyMember = false;
  }

  const cleanSpecialty = params.specialty.trim().slice(0, BLUEPRINT_LIMITS.SPECIALTY_MAX) || 'Member';
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Teammate').slice(
    0,
    BLUEPRINT_LIMITS.DISPLAY_NAME_MAX,
  );

  const batch = writeBatch(db);

  if (!alreadyMember) {
    batch.set(doc(db, 'teams', teamId, 'members', user.uid), {
      uid: user.uid,
      teamId,
      displayName,
      photoURL: (user.photoURL || '').slice(0, 500),
      specialty: cleanSpecialty,
      role: 'member',
      joinedViaCode: normalizedCode,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'teams', teamId), {
      memberCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'users', user.uid), {
    activeTeamId: teamId,
    teamIds: arrayUnion(teamId),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { teamId, teamName: invite.teamName };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `teams/${teamId}/members/${user.uid}`);
  }
}

export async function updateTeamSettings(
  teamId: string,
  updates: { name: string; currency: CurrencyCode },
): Promise<void> {
  const path = `teams/${teamId}`;
  try {
    await updateDoc(doc(db, 'teams', teamId), {
      name: updates.name.trim().slice(0, BLUEPRINT_LIMITS.TEAM_NAME_MAX) || 'My Team',
      currency: updates.currency,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function regenerateInviteCode(
  team: TeamWorkspace,
  user: User,
): Promise<string> {
  const newCode = generateInviteCode();
  const batch = writeBatch(db);

  batch.set(doc(db, 'invites', newCode), {
    code: newCode,
    teamId: team.id,
    teamName: team.name,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'teams', team.id), {
    inviteCode: newCode,
    updatedAt: serverTimestamp(),
  });

  if (team.inviteCode && team.inviteCode !== newCode) {
    batch.delete(doc(db, 'invites', team.inviteCode));
  }

  try {
    await batch.commit();
    return newCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `invites/${newCode}`);
  }
}

export async function updateMemberDetails(
  teamId: string,
  member: TeamMember,
  updates: { specialty?: string; role?: 'admin' | 'member'; displayName?: string },
): Promise<void> {
  const path = `teams/${teamId}/members/${member.uid}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.specialty !== undefined) {
    payload.specialty = updates.specialty.trim().slice(0, BLUEPRINT_LIMITS.SPECIALTY_MAX);
  }
  if (updates.role !== undefined) {
    payload.role = updates.role;
  }
  if (updates.displayName !== undefined) {
    payload.displayName =
      updates.displayName.trim().slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) || member.displayName;
  }
  try {
    await updateDoc(doc(db, 'teams', teamId, 'members', member.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function appendActivityToBatch(
  batch: ReturnType<typeof writeBatch>,
  teamId: string,
  params: {
    type: ActivityType;
    targetType: ActivityTargetType;
    targetId: string;
    targetTitle: string;
    detail: string;
    fallbackUid?: string;
  },
): void {
  const current = auth.currentUser;
  const uid = current?.uid || params.fallbackUid;
  if (!uid || !BLUEPRINT_LIMITS.ID_PATTERN.test(uid)) return;

  const actorName = (
    current?.displayName ||
    current?.email?.split('@')[0] ||
    'Teammate'
  ).slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);
  const activityId = generateId('act');
  const safeTitle =
    params.targetTitle.trim().slice(0, BLUEPRINT_LIMITS.ACT_TARGET_TITLE_MAX) || 'Workspace item';
  const safeDetail = params.detail.trim().slice(0, BLUEPRINT_LIMITS.ACT_DETAIL_MAX);
  const safeTargetId = BLUEPRINT_LIMITS.ID_PATTERN.test(params.targetId) ? params.targetId : '';

  batch.set(doc(db, 'teams', teamId, 'activities', activityId), {
    id: activityId,
    teamId,
    type: params.type,
    targetType: params.targetType,
    targetId: safeTargetId,
    targetTitle: safeTitle,
    detail: safeDetail,
    actorUid: uid,
    actorName,
    createdAt: serverTimestamp(),
  });
}

export async function saveOpportunity(
  teamId: string,
  userId: string,
  rawInput: OpportunityInput,
  existingOpp?: Opportunity,
  activityContext?: { detail?: string },
): Promise<string> {
  const clean = sanitizeOpportunityInput(rawInput);

  if (existingOpp) {
    const path = `teams/${teamId}/opportunities/${existingOpp.id}`;
    const batch = writeBatch(db);
    batch.update(doc(db, 'teams', teamId, 'opportunities', existingOpp.id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    const statusChanged = existingOpp.status !== clean.status;
    const prevPayMap = new Map(
      existingOpp.participants.map((p) => [p.uid, p.paymentStatus]),
    );
    const paymentChanges = clean.participants.filter((p) => {
      const prev = prevPayMap.get(p.uid);
      return prev !== undefined && prev !== p.paymentStatus;
    });
    const hasPaymentChanges = paymentChanges.length > 0;

    let actType: ActivityType = 'opportunity_updated';
    let actTargetType: ActivityTargetType = 'opportunity';
    let actDetail = 'Updated event details';

    if (statusChanged) {
      actType = 'status_changed';
      actDetail = `Status: ${STATUS_LABELS[existingOpp.status]} → ${STATUS_LABELS[clean.status]}`;
    } else if (hasPaymentChanges) {
      actType = 'payment_updated';
      actTargetType = 'payment';
      actDetail =
        paymentChanges.length === 1
          ? `${paymentChanges[0].name} marked ${paymentChanges[0].paymentStatus}`
          : `Updated payment status for ${paymentChanges.length} members`;
    }

    appendActivityToBatch(batch, teamId, {
      type: actType,
      targetType: actTargetType,
      targetId: existingOpp.id,
      targetTitle: clean.title,
      detail: activityContext?.detail || actDetail,
      fallbackUid: userId,
    });
    try {
      await batch.commit();
      return existingOpp.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const oppId = generateId('opp');
    const path = `teams/${teamId}/opportunities/${oppId}`;
    const batch = writeBatch(db);
    batch.set(doc(db, 'teams', teamId, 'opportunities', oppId), {
      id: oppId,
      teamId,
      ...clean,
      createdBy: userId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    appendActivityToBatch(batch, teamId, {
      type: 'opportunity_added',
      targetType: 'opportunity',
      targetId: oppId,
      targetTitle: clean.title,
      detail:
        activityContext?.detail ||
        `${clean.type === 'internship' ? 'Internship' : 'Hackathon'} · ${STATUS_LABELS[clean.status]}`,
      fallbackUid: userId,
    });
    try {
      await batch.commit();
      return oppId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function updateOpportunityStatus(
  teamId: string,
  opportunityId: string,
  status: OpportunityStatus,
  context?: { title?: string; prevStatus?: OpportunityStatus },
): Promise<void> {
  const path = `teams/${teamId}/opportunities/${opportunityId}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'teams', teamId, 'opportunities', opportunityId), {
    status,
    updatedAt: serverTimestamp(),
  });
  if (!context?.prevStatus || context.prevStatus !== status) {
    appendActivityToBatch(batch, teamId, {
      type: 'status_changed',
      targetType: 'opportunity',
      targetId: opportunityId,
      targetTitle: context?.title || 'Opportunity',
      detail: context?.prevStatus
        ? `Status: ${STATUS_LABELS[context.prevStatus]} → ${STATUS_LABELS[status]}`
        : `Moved to ${STATUS_LABELS[status]}`,
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOpportunityParticipants(
  teamId: string,
  opportunityId: string,
  participants: OpportunityParticipant[],
  isFree = false,
  context?: { title?: string; targetType?: ActivityTargetType; detail?: string },
): Promise<void> {
  const path = `teams/${teamId}/opportunities/${opportunityId}`;
  const cleanParticipants = sanitizeParticipants(participants, isFree);
  const batch = writeBatch(db);
  batch.update(doc(db, 'teams', teamId, 'opportunities', opportunityId), {
    participants: cleanParticipants,
    updatedAt: serverTimestamp(),
  });
  appendActivityToBatch(batch, teamId, {
    type: context?.targetType === 'payment' ? 'payment_updated' : 'opportunity_updated',
    targetType: context?.targetType ?? 'opportunity',
    targetId: opportunityId,
    targetTitle: context?.title || 'Opportunity',
    detail:
      context?.detail ||
      `Updated team roster (${cleanParticipants.length} assigned)`,
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOpportunitySplits(
  teamId: string,
  opportunityId: string,
  params: {
    isFree: boolean;
    feeAmount: number;
    feePerMember: boolean;
    participants: OpportunityParticipant[];
  },
  context?: { title?: string },
): Promise<void> {
  const path = `teams/${teamId}/opportunities/${opportunityId}`;
  const safeFee = params.isFree
    ? 0
    : Math.min(
        BLUEPRINT_LIMITS.MAX_FEE,
        Math.max(0, Number.isFinite(params.feeAmount) ? Math.round(params.feeAmount * 100) / 100 : 0),
      );
  const effectiveFree = params.isFree || safeFee <= 0;
  const cleanParticipants = sanitizeParticipants(params.participants, effectiveFree);

  const batch = writeBatch(db);
  batch.update(doc(db, 'teams', teamId, 'opportunities', opportunityId), {
    isFree: effectiveFree,
    feeAmount: safeFee,
    feePerMember: effectiveFree ? false : Boolean(params.feePerMember),
    participants: cleanParticipants,
    updatedAt: serverTimestamp(),
  });
  appendActivityToBatch(batch, teamId, {
    type: 'payment_updated',
    targetType: 'payment',
    targetId: opportunityId,
    targetTitle: context?.title || 'Opportunity',
    detail: effectiveFree
      ? 'Marked entry fee as free'
      : `Calculated splits for ${cleanParticipants.length} ${cleanParticipants.length === 1 ? 'member' : 'members'}`,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOpportunity(
  teamId: string,
  opportunityId: string,
  context?: { title?: string },
): Promise<void> {
  const path = `teams/${teamId}/opportunities/${opportunityId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'teams', teamId, 'opportunities', opportunityId));
  appendActivityToBatch(batch, teamId, {
    type: 'opportunity_deleted',
    targetType: 'opportunity',
    targetId: opportunityId,
    targetTitle: context?.title || 'Opportunity',
    detail: 'Removed from team tracker',
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_RESOURCE_CATEGORIES: ResourceCategory[] = [
  'prep',
  'template',
  'boilerplate',
  'design',
  'docs',
  'other',
];

export function normalizeResourceUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Enter a link URL.');
  }
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error('Enter a valid web link (for example, https://github.com/...).');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// links are allowed.');
  }

  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    throw new Error('Enter a complete domain URL (for example, https://notion.so/...).');
  }

  const normalized = parsed.toString();
  if (normalized.length > BLUEPRINT_LIMITS.RES_URL_MAX) {
    throw new Error(`Link URL must be ${BLUEPRINT_LIMITS.RES_URL_MAX} characters or fewer.`);
  }
  return normalized;
}

export async function saveTeamResource(
  teamId: string,
  user: User,
  rawInput: TeamResourceInput,
  existingResource?: TeamResource,
): Promise<string> {
  const title = rawInput.title.trim().slice(0, BLUEPRINT_LIMITS.RES_TITLE_MAX);
  if (!title) {
    throw new Error('Enter a resource title.');
  }
  const url = normalizeResourceUrl(rawInput.url);
  const category: ResourceCategory = VALID_RESOURCE_CATEGORIES.includes(rawInput.category)
    ? rawInput.category
    : 'other';
  const description = rawInput.description.trim().slice(0, BLUEPRINT_LIMITS.RES_DESC_MAX);
  const tags = rawInput.tags.trim().slice(0, BLUEPRINT_LIMITS.RES_TAGS_MAX);
  const pinned = Boolean(rawInput.pinned);

  if (existingResource) {
    const path = `teams/${teamId}/resources/${existingResource.id}`;
    const batch = writeBatch(db);
    batch.update(doc(db, 'teams', teamId, 'resources', existingResource.id), {
      title,
      url,
      category,
      description,
      tags,
      pinned,
      updatedAt: serverTimestamp(),
    });
    appendActivityToBatch(batch, teamId, {
      type: 'resource_updated',
      targetType: 'resource',
      targetId: existingResource.id,
      targetTitle: title,
      detail: `Updated link in ${RESOURCE_CATEGORY_LABELS[category]}`,
      fallbackUid: user.uid,
    });
    try {
      await batch.commit();
      return existingResource.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const resourceId = generateId('res');
    const path = `teams/${teamId}/resources/${resourceId}`;
    const addedByName = (
      user.displayName ||
      user.email?.split('@')[0] ||
      'Teammate'
    ).slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);

    const batch = writeBatch(db);
    batch.set(doc(db, 'teams', teamId, 'resources', resourceId), {
      id: resourceId,
      teamId,
      title,
      url,
      category,
      description,
      tags,
      pinned,
      addedByUid: user.uid,
      addedByName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    appendActivityToBatch(batch, teamId, {
      type: 'resource_added',
      targetType: 'resource',
      targetId: resourceId,
      targetTitle: title,
      detail: `Uploaded to ${RESOURCE_CATEGORY_LABELS[category]}`,
      fallbackUid: user.uid,
    });

    try {
      await batch.commit();
      return resourceId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function toggleTeamResourcePinned(
  teamId: string,
  resourceId: string,
  pinned: boolean,
  context?: { title?: string },
): Promise<void> {
  const path = `teams/${teamId}/resources/${resourceId}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'teams', teamId, 'resources', resourceId), {
    pinned,
    updatedAt: serverTimestamp(),
  });
  appendActivityToBatch(batch, teamId, {
    type: 'resource_updated',
    targetType: 'resource',
    targetId: resourceId,
    targetTitle: context?.title || 'Shared resource',
    detail: pinned ? 'Pinned resource to top' : 'Unpinned resource',
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTeamResource(
  teamId: string,
  resourceId: string,
  context?: { title?: string },
): Promise<void> {
  const path = `teams/${teamId}/resources/${resourceId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'teams', teamId, 'resources', resourceId));
  appendActivityToBatch(batch, teamId, {
    type: 'resource_deleted',
    targetType: 'resource',
    targetId: resourceId,
    targetTitle: context?.title || 'Shared resource',
    detail: 'Removed shared resource',
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_NOTE_CATEGORIES: NoteCategory[] = ['meeting', 'brainstorm', 'general'];

function formatNoteSnippet(text: string, maxLen = 110): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  if (oneLine.length <= maxLen) return oneLine;
  return `${oneLine.slice(0, maxLen - 1)}…`;
}

export async function saveTeamNote(
  teamId: string,
  user: User,
  rawInput: TeamNoteInput,
  existingNote?: TeamNote,
): Promise<string> {
  const content = rawInput.content.trim().slice(0, BLUEPRINT_LIMITS.NOTE_CONTENT_MAX);
  if (!content) {
    throw new Error('Enter a note before saving.');
  }
  const category: NoteCategory = VALID_NOTE_CATEGORIES.includes(rawInput.category)
    ? rawInput.category
    : 'general';
  const pinned = rawInput.pinned ?? existingNote?.pinned ?? false;
  const noteLabel = `${NOTE_CATEGORY_LABELS[category]} Note`;

  if (existingNote) {
    const path = `teams/${teamId}/notes/${existingNote.id}`;
    const batch = writeBatch(db);
    batch.update(doc(db, 'teams', teamId, 'notes', existingNote.id), {
      category,
      content,
      pinned,
      updatedAt: serverTimestamp(),
    });
    appendActivityToBatch(batch, teamId, {
      type: 'note_updated',
      targetType: 'note',
      targetId: existingNote.id,
      targetTitle: noteLabel,
      detail: formatNoteSnippet(content, 120),
      fallbackUid: user.uid,
    });
    try {
      await batch.commit();
      return existingNote.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const noteId = generateId('note');
    const path = `teams/${teamId}/notes/${noteId}`;
    const authorName = (
      user.displayName ||
      user.email?.split('@')[0] ||
      'Teammate'
    ).slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);

    const batch = writeBatch(db);
    batch.set(doc(db, 'teams', teamId, 'notes', noteId), {
      id: noteId,
      teamId,
      category,
      content,
      pinned,
      authorUid: user.uid,
      authorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    appendActivityToBatch(batch, teamId, {
      type: 'note_added',
      targetType: 'note',
      targetId: noteId,
      targetTitle: noteLabel,
      detail: formatNoteSnippet(content, 120),
      fallbackUid: user.uid,
    });
    try {
      await batch.commit();
      return noteId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function toggleTeamNotePinned(
  teamId: string,
  noteId: string,
  pinned: boolean,
  context?: { category?: NoteCategory; preview?: string },
): Promise<void> {
  const path = `teams/${teamId}/notes/${noteId}`;
  const noteLabel = context?.category
    ? `${NOTE_CATEGORY_LABELS[context.category]} Note`
    : 'Quick Note';
  const batch = writeBatch(db);
  batch.update(doc(db, 'teams', teamId, 'notes', noteId), {
    pinned,
    updatedAt: serverTimestamp(),
  });
  appendActivityToBatch(batch, teamId, {
    type: 'note_updated',
    targetType: 'note',
    targetId: noteId,
    targetTitle: noteLabel,
    detail: pinned
      ? `Pinned${context?.preview ? `: ${formatNoteSnippet(context.preview, 90)}` : ' note to top'}`
      : `Unpinned${context?.preview ? `: ${formatNoteSnippet(context.preview, 90)}` : ' note'}`,
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTeamNote(
  teamId: string,
  noteId: string,
  context?: { category?: NoteCategory; preview?: string },
): Promise<void> {
  const path = `teams/${teamId}/notes/${noteId}`;
  const noteLabel = context?.category
    ? `${NOTE_CATEGORY_LABELS[context.category]} Note`
    : 'Quick Note';
  const batch = writeBatch(db);
  batch.delete(doc(db, 'teams', teamId, 'notes', noteId));
  appendActivityToBatch(batch, teamId, {
    type: 'note_deleted',
    targetType: 'note',
    targetId: noteId,
    targetTitle: noteLabel,
    detail: context?.preview
      ? `Deleted "${formatNoteSnippet(context.preview, 90)}"`
      : 'Removed quick note',
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function addDaysIso(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

export async function seedSampleOpportunities(
  teamId: string,
  user: User,
  currency: CurrencyCode,
): Promise<void> {
  const memberName = user.displayName || user.email?.split('@')[0] || 'Team Lead';
  const samples: OpportunityInput[] = [
    {
      title: 'BuildWithAI National Hackathon 2026',
      type: 'hackathon',
      organizer: 'Developer Student Clubs & Cloud Partners',
      status: 'registered',
      lastDate: addDaysIso(2),
      eventStartDate: addDaysIso(12),
      eventEndDate: addDaysIso(14),
      isFree: false,
      feeAmount: currency === 'INR' ? 800 : 40,
      currency,
      feePerMember: false,
      rewardSummary: currency === 'INR' ? '₹2,50,000 Prize Pool + Cloud Credits' : '$5,000 Prize Pool',
      mode: 'hybrid',
      location: 'Bengaluru / Remote Round 1',
      officialUrl: 'https://devpost.com',
      submissionUrl: 'https://github.com',
      teamSizeMin: 2,
      teamSizeMax: 4,
      tracks: 'Applied AI, Developer Tools, FinTech',
      notes: 'Round 1 requires 3-slide architecture pitch + working prototype video before midnight.',
      participants: [
        {
          uid: user.uid,
          name: memberName,
          role: 'Team Lead',
          feeShare: currency === 'INR' ? 800 : 40,
          paymentStatus: 'paid',
        },
      ],
    },
    {
      title: 'Systems Engineering Summer Internship',
      type: 'internship',
      organizer: 'Linear Cloud Labs',
      status: 'shortlisted',
      lastDate: addDaysIso(5),
      eventStartDate: addDaysIso(45),
      eventEndDate: addDaysIso(135),
      isFree: true,
      feeAmount: 0,
      currency,
      feePerMember: false,
      rewardSummary: currency === 'INR' ? '₹45,000 / month Stipend' : '$3,200 / month Stipend',
      mode: 'online',
      location: 'Remote',
      officialUrl: 'https://careers.example.com',
      submissionUrl: '',
      teamSizeMin: 1,
      teamSizeMax: 1,
      tracks: 'TypeScript, Distributed Systems, React',
      notes: 'Take-home assignment due 48h after link opens. Prep system design notes.',
      participants: [
        {
          uid: user.uid,
          name: memberName,
          role: 'Applicant',
          feeShare: 0,
          paymentStatus: 'waived',
        },
      ],
    },
    {
      title: 'FinTech Builders Sprint',
      type: 'hackathon',
      organizer: 'OpenPay Foundation',
      status: 'researching',
      lastDate: addDaysIso(14),
      eventStartDate: addDaysIso(24),
      eventEndDate: addDaysIso(25),
      isFree: false,
      feeAmount: currency === 'INR' ? 300 : 15,
      currency,
      feePerMember: true,
      rewardSummary: currency === 'INR' ? '₹1,20,000 + Pre-placement Interviews' : '$2,500 + Fast-track Interviews',
      mode: 'in-person',
      location: 'Main Innovation Auditorium',
      officialUrl: 'https://unstop.com',
      submissionUrl: '',
      teamSizeMin: 2,
      teamSizeMax: 4,
      tracks: 'UPI Rails, Fraud Detection, Campus Commerce',
      notes: 'Carry college IDs for venue check-in. Fee includes meals and hardware kits.',
      participants: [
        {
          uid: user.uid,
          name: memberName,
          role: 'Full-Stack',
          feeShare: currency === 'INR' ? 300 : 15,
          paymentStatus: 'pending',
        },
      ],
    },
  ];

  for (const sample of samples) {
    await saveOpportunity(teamId, user.uid, sample);
  }
}

export async function saveLogbookEntry(
  teamId: string,
  user: User,
  rawInput: LogbookEntryInput,
  existingEntry?: LogbookEntry,
): Promise<string> {
  const clean = sanitizeLogbookEntryInput(rawInput);

  if (existingEntry) {
    const path = `teams/${teamId}/logbook/${existingEntry.id}`;
    const batch = writeBatch(db);
    batch.update(doc(db, 'teams', teamId, 'logbook', existingEntry.id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    appendActivityToBatch(batch, teamId, {
      type: 'logbook_updated',
      targetType: 'logbook',
      targetId: existingEntry.id,
      targetTitle: `${formatDayBadge(clean.dayNumber)} — ${clean.title}`,
      detail: `${clean.features.length} ${clean.features.length === 1 ? 'feature' : 'features'} · ${clean.phase}`,
      fallbackUid: user.uid,
    });
    try {
      await batch.commit();
      return existingEntry.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const entryId = generateId('log');
    const path = `teams/${teamId}/logbook/${entryId}`;
    const authorName = (
      user.displayName ||
      user.email?.split('@')[0] ||
      'Teammate'
    ).slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);

    const batch = writeBatch(db);
    batch.set(doc(db, 'teams', teamId, 'logbook', entryId), {
      id: entryId,
      teamId,
      ...clean,
      authorUid: user.uid,
      authorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    appendActivityToBatch(batch, teamId, {
      type: 'logbook_added',
      targetType: 'logbook',
      targetId: entryId,
      targetTitle: `${formatDayBadge(clean.dayNumber)} — ${clean.title}`,
      detail: `${clean.features.length} ${clean.features.length === 1 ? 'feature' : 'features'} · ${clean.phase}`,
      fallbackUid: user.uid,
    });
    try {
      await batch.commit();
      return entryId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function deleteLogbookEntry(
  teamId: string,
  entryId: string,
  context?: { dayNumber?: number; title?: string },
): Promise<void> {
  const path = `teams/${teamId}/logbook/${entryId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'teams', teamId, 'logbook', entryId));
  appendActivityToBatch(batch, teamId, {
    type: 'logbook_deleted',
    targetType: 'logbook',
    targetId: entryId,
    targetTitle: context?.dayNumber
      ? `${formatDayBadge(context.dayNumber)}${context.title ? ` — ${context.title}` : ''}`
      : context?.title || 'Logbook entry',
    detail: 'Removed from Development Logbook',
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

