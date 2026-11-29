import {
  BLUEPRINT_LIMITS,
  LOGBOOK_CATEGORIES,
  type LogbookAttachment,
  type LogbookCategory,
  type LogbookEntry,
  type LogbookEntryInput,
  type LogbookFeatureItem,
  type LogbookStatus,
} from '../types/tracker';

export interface LogbookStats {
  totalDays: number;
  totalFeatures: number;
  totalEnhancements: number;
  totalBugsFixed: number;
  latestDate: string;
  latestDayNumber: number | null;
}

export interface GitHubCommitItem {
  sha: string;
  shortSha: string;
  date: string;
  timestamp: string;
  headline: string;
  details: string;
  authorName: string;
  htmlUrl: string;
}

export function createEmptyFeatureItem(seed?: Partial<LogbookFeatureItem>): LogbookFeatureItem {
  return {
    id:
      seed?.id ||
      `feat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    title: seed?.title ?? '',
    category: seed?.category ?? 'New Feature',
    status: seed?.status ?? 'completed',
    changes: seed?.changes ?? '',
    technologies: seed?.technologies ?? '',
    bugsFixed: seed?.bugsFixed ?? '',
    notes: seed?.notes ?? '',
  };
}

export function calculateLogbookStats(entries: LogbookEntry[]): LogbookStats {
  let totalFeatures = 0;
  let totalEnhancements = 0;
  let totalBugsFixed = 0;
  let latestDate = '';
  let latestDayNumber: number | null = null;

  for (const entry of entries) {
    if (entry.date && (!latestDate || entry.date > latestDate)) {
      latestDate = entry.date;
    }
    if (latestDayNumber === null || entry.dayNumber > latestDayNumber) {
      latestDayNumber = entry.dayNumber;
    }

    for (const feat of entry.features || []) {
      totalFeatures += 1;
      if (feat.category === 'Enhancement' || feat.category === 'UI/UX') {
        totalEnhancements += 1;
      }
      if (feat.category === 'Bug Fix' || feat.bugsFixed.trim().length > 0) {
        totalBugsFixed += 1;
      }
    }
  }

  return {
    totalDays: entries.length,
    totalFeatures,
    totalEnhancements,
    totalBugsFixed,
    latestDate,
    latestDayNumber,
  };
}

export function formatDayBadge(dayNumber: number): string {
  const safe = Math.max(1, Math.round(dayNumber || 1));
  return `DAY ${String(safe).padStart(2, '0')}`;
}

export function formatFeatureIndex(index: number): string {
  return `Feature ${String(index + 1).padStart(2, '0')}`;
}

export function formatLogbookDate(isoDate: string): string {
  if (!BLUEPRINT_LIMITS.LOG_DATE_PATTERN.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatEntryTimestamp(ts: unknown): string {
  if (!ts || typeof ts !== 'object') return '';
  const obj = ts as { seconds?: number; toDate?: () => Date };
  const date =
    typeof obj.toDate === 'function'
      ? obj.toDate()
      : typeof obj.seconds === 'number'
        ? new Date(obj.seconds * 1000)
        : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function parseBulletLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*•]\s*/, '').trim())
    .filter(Boolean);
}

export function parseTechList(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function getNextDayNumber(entries: LogbookEntry[]): number {
  if (entries.length === 0) return 1;
  return Math.max(...entries.map((e) => e.dayNumber)) + 1;
}

export function findDuplicateDayConflict(
  entries: LogbookEntry[],
  dayNumber: number,
  date: string,
  editingId?: string,
): { dayConflict?: LogbookEntry; dateConflict?: LogbookEntry } {
  const dayConflict = entries.find(
    (e) => e.id !== editingId && e.dayNumber === dayNumber,
  );
  const dateConflict = entries.find(
    (e) => e.id !== editingId && e.date === date,
  );
  return { dayConflict, dateConflict };
}

export function isSafeAttachmentUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > BLUEPRINT_LIMITS.LOG_ATT_URL_MAX) return false;
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      Boolean(parsed.hostname) &&
      trimmed.length <= BLUEPRINT_LIMITS.URL_MAX
    );
  } catch {
    return false;
  }
}

export function normalizeExternalScreenshotUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Enter an image URL.');
  }
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error('Enter a valid image URL (for example, https://...).');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only https:// and http:// image URLs are allowed.');
  }
  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    throw new Error('Enter a complete image domain URL.');
  }
  const normalized = parsed.toString();
  if (normalized.length > BLUEPRINT_LIMITS.URL_MAX) {
    throw new Error(`Image URL must be ${BLUEPRINT_LIMITS.URL_MAX} characters or fewer.`);
  }
  return normalized;
}

export async function compressImageFileToDataUrl(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type.toLowerCase())) {
    throw new Error('Only PNG, JPEG, or WebP screenshots are supported.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Please choose an image smaller than 12 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image file.'));
      el.src = objectUrl;
    });

    const maxBytes = 140_000;
    const scaleSteps = [1200, 960, 760, 580];
    const qualitySteps = [0.82, 0.68, 0.54, 0.42];
    const mimeCandidates: Array<'image/webp' | 'image/jpeg'> = ['image/webp', 'image/jpeg'];

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas image compression is unavailable in this browser.');
    }

    for (const maxDim of scaleSteps) {
      const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * ratio));
      const height = Math.max(1, Math.round(img.height * ratio));
      canvas.width = width;
      canvas.height = height;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      for (const mime of mimeCandidates) {
        for (const quality of qualitySteps) {
          const dataUrl = canvas.toDataURL(mime, quality);
          if (
            dataUrl.startsWith(`data:${mime};base64,`) &&
            dataUrl.length <= maxBytes
          ) {
            return dataUrl;
          }
        }
      }
    }

    throw new Error('Image could not be compressed below 140 KB. Try a smaller screenshot or link a URL.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function sanitizeLogbookEntryInput(raw: LogbookEntryInput): LogbookEntryInput {
  const dayNumber = Math.max(
    1,
    Math.min(BLUEPRINT_LIMITS.LOG_DAY_MAX, Math.round(Number(raw.dayNumber) || 1)),
  );
  const date = raw.date.trim();
  if (!BLUEPRINT_LIMITS.LOG_DATE_PATTERN.test(date)) {
    throw new Error('Select a valid development date (YYYY-MM-DD).');
  }
  const phase = raw.phase.trim().slice(0, BLUEPRINT_LIMITS.LOG_PHASE_MAX);
  if (!phase) {
    throw new Error('Enter a development phase.');
  }
  const title = raw.title.trim().slice(0, BLUEPRINT_LIMITS.LOG_TITLE_MAX);
  if (!title) {
    throw new Error('Enter an entry title for this development day.');
  }

  const validStatuses: LogbookStatus[] = ['completed', 'in_progress', 'planned'];
  const status: LogbookStatus = validStatuses.includes(raw.status) ? raw.status : 'completed';
  const sourceType = raw.sourceType === 'github_draft' ? 'github_draft' : 'manual';
  const sourceRef = raw.sourceRef.trim().slice(0, BLUEPRINT_LIMITS.LOG_SOURCE_REF_MAX);
  const summary = raw.summary.trim().slice(0, BLUEPRINT_LIMITS.LOG_SUMMARY_MAX);
  const notes = raw.notes.trim().slice(0, BLUEPRINT_LIMITS.LOG_NOTES_MAX);

  const features = (raw.features || [])
    .slice(0, BLUEPRINT_LIMITS.LOG_FEATURES_MAX)
    .map((f, idx) => {
      const fTitle = f.title.trim().slice(0, BLUEPRINT_LIMITS.LOG_FEAT_TITLE_MAX);
      if (!fTitle) return null;
      const category: LogbookCategory = LOGBOOK_CATEGORIES.includes(f.category)
        ? f.category
        : 'New Feature';
      const fStatus: LogbookStatus = validStatuses.includes(f.status) ? f.status : status;
      const cleanId = BLUEPRINT_LIMITS.ID_PATTERN.test(f.id)
        ? f.id.slice(0, BLUEPRINT_LIMITS.LOG_FEAT_ID_MAX)
        : `feat-${idx + 1}`;
      return {
        id: cleanId,
        title: fTitle,
        category,
        status: fStatus,
        changes: f.changes.trim().slice(0, BLUEPRINT_LIMITS.LOG_FEAT_CHANGES_MAX),
        technologies: f.technologies.trim().slice(0, BLUEPRINT_LIMITS.LOG_FEAT_TECH_MAX),
        bugsFixed: f.bugsFixed.trim().slice(0, BLUEPRINT_LIMITS.LOG_FEAT_BUGS_MAX),
        notes: f.notes.trim().slice(0, BLUEPRINT_LIMITS.LOG_FEAT_NOTES_MAX),
      };
    })
    .filter((f): f is LogbookFeatureItem => f !== null);

  if (features.length === 0) {
    throw new Error('Add at least one feature worked on for this day.');
  }

  const attachments: LogbookAttachment[] = (raw.attachments || [])
    .slice(0, BLUEPRINT_LIMITS.LOG_ATTACHMENTS_MAX)
    .map((att, idx) => {
      const cleanUrl = att.url.trim();
      if (!isSafeAttachmentUrl(cleanUrl)) return null;
      const cleanId = BLUEPRINT_LIMITS.ID_PATTERN.test(att.id)
        ? att.id.slice(0, 64)
        : `att-${idx + 1}`;
      return {
        id: cleanId,
        label: (att.label.trim() || `Screenshot ${idx + 1}`).slice(
          0,
          BLUEPRINT_LIMITS.LOG_ATT_LABEL_MAX,
        ),
        url: cleanUrl,
        kind: cleanUrl.startsWith('data:image/') ? ('upload' as const) : ('url' as const),
      };
    })
    .filter((a): a is LogbookAttachment => a !== null);

  return {
    dayNumber,
    date,
    phase,
    title,
    summary,
    status,
    sourceType,
    sourceRef,
    notes,
    features,
    attachments,
  };
}

function inferCommitCategory(headline: string): LogbookCategory {
  const lower = headline.toLowerCase();
  if (/^(fix|bug|hotfix|patch)\b|fix\b|bug\b|resolve\b|crash/.test(lower)) return 'Bug Fix';
  if (/\b(ui|ux|style|css|layout|design|responsive|spacing|theme)\b/.test(lower)) return 'UI/UX';
  if (/\b(db|database|firestore|schema|rules|migration|sql)\b/.test(lower)) return 'Database';
  if (/\b(deploy|ci|cd|build|docker|vercel|release|prod)\b/.test(lower)) return 'Deployment';
  if (/\b(api|server|backend|endpoint|auth|proxy|route)\b/.test(lower)) return 'Backend';
  if (/\b(docs|research|rfc|plan|spike|readme)\b/.test(lower)) return 'Research';
  if (/^(refactor|perf|enhance|improve|update|upgrade)\b/.test(lower)) return 'Enhancement';
  return 'New Feature';
}

export function buildDraftFromGitHubCommits(params: {
  repo: string;
  date: string;
  commits: GitHubCommitItem[];
  suggestedDayNumber: number;
}): LogbookEntryInput {
  const { repo, date, commits, suggestedDayNumber } = params;
  const bugCommits = commits.filter((c) => inferCommitCategory(c.headline) === 'Bug Fix');
  const otherCommits = commits.filter((c) => inferCommitCategory(c.headline) !== 'Bug Fix');

  const features: LogbookFeatureItem[] = [];

  if (otherCommits.length > 0) {
    const primaryCat = inferCommitCategory(otherCommits[0].headline);
    features.push(
      createEmptyFeatureItem({
        title:
          otherCommits.length === 1
            ? otherCommits[0].headline.slice(0, BLUEPRINT_LIMITS.LOG_FEAT_TITLE_MAX)
            : `${repo.split('/')[1] || repo} Commit Highlights (${otherCommits.length})`,
        category: primaryCat,
        status: 'in_progress',
        changes: otherCommits
          .map((c) => `- [${c.shortSha}] ${c.headline}${c.details ? ` — ${c.details.replace(/\s+/g, ' ')}` : ''}`)
          .join('\n')
          .slice(0, BLUEPRINT_LIMITS.LOG_FEAT_CHANGES_MAX),
        technologies: '',
        bugsFixed: '',
        notes: 'Drafted from public GitHub commit history. Review and refine before saving.',
      }),
    );
  }

  if (bugCommits.length > 0) {
    features.push(
      createEmptyFeatureItem({
        title:
          bugCommits.length === 1
            ? bugCommits[0].headline.slice(0, BLUEPRINT_LIMITS.LOG_FEAT_TITLE_MAX)
            : `Fixes & Stability (${bugCommits.length} commits)`,
        category: 'Bug Fix',
        status: 'in_progress',
        changes: bugCommits
          .map((c) => `- [${c.shortSha}] ${c.headline}`)
          .join('\n')
          .slice(0, BLUEPRINT_LIMITS.LOG_FEAT_CHANGES_MAX),
        technologies: '',
        bugsFixed: bugCommits
          .map((c) => c.headline)
          .join('; ')
          .slice(0, BLUEPRINT_LIMITS.LOG_FEAT_BUGS_MAX),
        notes: 'Inferred from commit messages — confirm affected behavior before publishing.',
      }),
    );
  }

  if (features.length === 0) {
    features.push(
      createEmptyFeatureItem({
        title: 'Repository Commit Summary',
        category: 'New Feature',
        status: 'in_progress',
      }),
    );
  }

  const firstSha = commits[commits.length - 1]?.shortSha;
  const lastSha = commits[0]?.shortSha;
  const shaRange = firstSha && lastSha && firstSha !== lastSha ? `${firstSha}..${lastSha}` : lastSha || '';

  return {
    dayNumber: suggestedDayNumber,
    date,
    phase: 'Core Features',
    title:
      commits.length === 1
        ? commits[0].headline.slice(0, BLUEPRINT_LIMITS.LOG_TITLE_MAX)
        : `Development Updates (${commits.length} commits)`,
    summary: `Editable draft imported from ${repo} on ${date}. Verify details and mark completion status before saving.`,
    status: 'in_progress',
    sourceType: 'github_draft',
    sourceRef: `${repo}${shaRange ? ` · ${shaRange}` : ''} (${commits.length} ${commits.length === 1 ? 'commit' : 'commits'})`.slice(
      0,
      BLUEPRINT_LIMITS.LOG_SOURCE_REF_MAX,
    ),
    notes: `Contributors in imported commits: ${Array.from(new Set(commits.map((c) => c.authorName))).join(', ')}.`,
    features,
    attachments: [],
  };
}
