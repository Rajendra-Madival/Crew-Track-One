import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { formatMoney, getDeadlineInfo } from '../lib/opportunityUtils';
import type {
  CurrencyCode,
  Opportunity,
  OpportunityInput,
  TeamMember,
} from '../types/tracker';

export interface SkillMatchedOpportunity {
  id: string;
  title: string;
  type: 'hackathon' | 'internship';
  organizer: string;
  sourcePlatform: string;
  lastDate: string;
  eventStartDate: string;
  eventEndDate: string;
  isFree: boolean;
  feeAmount: number;
  currency: CurrencyCode;
  feePerMember: boolean;
  rewardSummary: string;
  mode: 'online' | 'in-person' | 'hybrid';
  location: string;
  officialUrl: string;
  teamSizeMin: number;
  teamSizeMax: number;
  tracks: string;
  notes: string;
  matchScore: number;
  matchedSkills: string[];
  matchReason: string;
}

interface SkillMatchViewProps {
  currentMember?: TeamMember;
  existingOpportunities: Opportunity[];
  defaultCurrency: CurrencyCode;
  onSaveProfileSkills: (specialtyText: string) => Promise<void>;
  onQuickImportMatch: (match: SkillMatchedOpportunity) => Promise<void>;
  onCustomizeMatch: (draft: Partial<OpportunityInput>) => void;
}

const PRESET_SKILLS = [
  'React',
  'TypeScript',
  'Python',
  'Node.js',
  'Next.js',
  'PyTorch',
  'Docker',
  'PostgreSQL',
  'AWS',
  'Flutter',
  'Figma',
  'C++',
];

const PRESET_INTERESTS = [
  'Full-Stack',
  'AI / ML',
  'Data Science',
  'Cloud / DevOps',
  'FinTech',
  'Web3',
  'UI / UX Design',
  'Mobile Dev',
  'Cybersecurity',
  'Robotics / IoT',
  'Open Source',
  'Climate Tech',
];

const DEFAULT_FALLBACK_SKILLS = ['React', 'TypeScript', 'Python'];
const DEFAULT_FALLBACK_INTERESTS = ['Full-Stack', 'AI / ML'];

function parseSpecialtyToSkills(specialty: string | undefined): string[] {
  if (!specialty || !specialty.trim()) return [];
  const raw = specialty
    .split(/[,/|·]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.toLowerCase() !== 'member');
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of raw) {
    const key = s.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(s.slice(0, 40));
    }
  }
  return out.slice(0, 16);
}

function fitSpecialtyWithinLimit(tags: string[], maxLen = 80): string {
  let result = '';
  for (const tag of tags) {
    const clean = tag.trim();
    if (!clean) continue;
    const candidate = result ? `${result}, ${clean}` : clean;
    if (candidate.length > maxLen) {
      if (!result) return clean.slice(0, maxLen);
      break;
    }
    result = candidate;
  }
  return result;
}

function mergeUniqueTags(base: string[], incoming: string[], maxCount: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of [...base, ...incoming]) {
    const clean = item.trim().slice(0, 40);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxCount) break;
  }
  return out;
}

function normalizeUrlForMatch(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, '')
    .replace(/\/+$/, '');
}

interface StoredSkillProfile {
  skills: string[];
  interests: string[];
  resumeFileName?: string;
  resumeSummary?: string;
}

function readStoredProfile(storageKey: string | null): StoredSkillProfile | null {
  if (!storageKey || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSkillProfile>;
    if (!Array.isArray(parsed.skills) && !Array.isArray(parsed.interests)) return null;
    return {
      skills: Array.isArray(parsed.skills)
        ? parsed.skills.filter((s): s is string => typeof s === 'string').slice(0, 16)
        : [],
      interests: Array.isArray(parsed.interests)
        ? parsed.interests.filter((s): s is string => typeof s === 'string').slice(0, 8)
        : [],
      resumeFileName:
        typeof parsed.resumeFileName === 'string' ? parsed.resumeFileName : undefined,
      resumeSummary:
        typeof parsed.resumeSummary === 'string' ? parsed.resumeSummary : undefined,
    };
  } catch {
    return null;
  }
}

export const SkillMatchView: React.FC<SkillMatchViewProps> = ({
  currentMember,
  existingOpportunities,
  defaultCurrency,
  onSaveProfileSkills,
  onQuickImportMatch,
  onCustomizeMatch,
}) => {
  const storageKey = currentMember
    ? `crewtrack_skill_profile_${currentMember.teamId}_${currentMember.uid}`
    : null;

  const initialProfile = useMemo(() => {
    const stored = readStoredProfile(storageKey);
    if (stored && (stored.skills.length > 0 || stored.interests.length > 0)) {
      return {
        skills: stored.skills,
        interests: stored.interests,
        resumeFileName: stored.resumeFileName || '',
        resumeSummary: stored.resumeSummary || '',
        usingFallbackDefaults: false,
      };
    }

    const fromSpecialty = parseSpecialtyToSkills(currentMember?.specialty);
    if (fromSpecialty.length > 0) {
      const interestMatches = fromSpecialty.filter((s) =>
        PRESET_INTERESTS.some((p) => p.toLowerCase() === s.toLowerCase()),
      );
      const skillMatches = fromSpecialty.filter(
        (s) => !PRESET_INTERESTS.some((p) => p.toLowerCase() === s.toLowerCase()),
      );
      return {
        skills: skillMatches.length > 0 ? skillMatches : fromSpecialty,
        interests: interestMatches.length > 0 ? interestMatches : DEFAULT_FALLBACK_INTERESTS,
        resumeFileName: '',
        resumeSummary: '',
        usingFallbackDefaults: false,
      };
    }

    return {
      skills: DEFAULT_FALLBACK_SKILLS,
      interests: DEFAULT_FALLBACK_INTERESTS,
      resumeFileName: '',
      resumeSummary: '',
      usingFallbackDefaults: true,
    };
  }, [storageKey, currentMember?.specialty]);

  const [skills, setSkills] = useState<string[]>(initialProfile.skills);
  const [interests, setInterests] = useState<string[]>(initialProfile.interests);
  const [skillInput, setSkillInput] = useState('');
  const [interestInput, setInterestInput] = useState('');
  const [focus, setFocus] = useState<'all' | 'hackathon' | 'internship'>('all');
  const [modePreference, setModePreference] = useState<'any' | 'online' | 'in-person'>('any');
  const [extraContext, setExtraContext] = useState('');

  // Resume scanner states
  const [scanningResume, setScanningResume] = useState(false);
  const [resumeDragOver, setResumeDragOver] = useState(false);
  const [showPasteResume, setShowPasteResume] = useState(false);
  const [resumePasteText, setResumePasteText] = useState('');
  const [resumeMeta, setResumeMeta] = useState<{
    fileName: string;
    summary: string;
    addedCount?: number;
  } | null>(() =>
    initialProfile.resumeFileName
      ? {
          fileName: initialProfile.resumeFileName,
          summary: initialProfile.resumeSummary || '',
        }
      : null,
  );

  const [matches, setMatches] = useState<SkillMatchedOpportunity[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [scanMeta, setScanMeta] = useState<{
    scannedFeedCount: number;
    groundedLinksCount: number;
  } | null>(null);

  const [savingSkills, setSavingSkills] = useState(false);
  const [skillsSavedNotice, setSkillsSavedNotice] = useState('');
  const [importingId, setImportingId] = useState<string | null>(null);
  const [justImportedIds, setJustImportedIds] = useState<Set<string>>(new Set());

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hasAutoSearchedRef = useRef(false);
  const userEditedSkillsRef = useRef(false);
  const usingDefaultsRef = useRef(initialProfile.usingFallbackDefaults);

  // Persist skills & interests locally so full resume-extracted list survives reloads
  useEffect(() => {
    if (!storageKey || typeof window === 'undefined') return;
    try {
      const payload: StoredSkillProfile = {
        skills,
        interests,
        resumeFileName: resumeMeta?.fileName,
        resumeSummary: resumeMeta?.summary,
      };
      window.localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [storageKey, skills, interests, resumeMeta]);

  // Sync profile specialty on initial load if member doc arrives later before user edits
  useEffect(() => {
    if (
      !userEditedSkillsRef.current &&
      !resumeMeta?.fileName &&
      currentMember?.specialty &&
      !readStoredProfile(storageKey)
    ) {
      const parsed = parseSpecialtyToSkills(currentMember.specialty);
      if (parsed.length > 0) {
        const interestMatches = parsed.filter((s) =>
          PRESET_INTERESTS.some((p) => p.toLowerCase() === s.toLowerCase()),
        );
        const skillMatches = parsed.filter(
          (s) => !PRESET_INTERESTS.some((p) => p.toLowerCase() === s.toLowerCase()),
        );
        setSkills(skillMatches.length > 0 ? skillMatches : parsed);
        if (interestMatches.length > 0) {
          setInterests(interestMatches);
        }
        usingDefaultsRef.current = false;
      }
    }
  }, [currentMember?.specialty, resumeMeta?.fileName, storageKey]);

  const existingUrls = useMemo(() => {
    const set = new Set<string>();
    for (const o of existingOpportunities) {
      if (o.officialUrl) set.add(normalizeUrlForMatch(o.officialUrl));
    }
    return set;
  }, [existingOpportunities]);

  const runSkillSearch = useCallback(
    async (opts?: {
      skillsList?: string[];
      interestsList?: string[];
      focusVal?: 'all' | 'hackathon' | 'internship';
      modeVal?: 'any' | 'online' | 'in-person';
    }) => {
      const targetSkills = opts?.skillsList ?? skills;
      const targetInterests = opts?.interestsList ?? interests;
      const targetFocus = opts?.focusVal ?? focus;
      const targetMode = opts?.modeVal ?? modePreference;

      if (targetSkills.length === 0 && targetInterests.length === 0) {
        setErrorMsg(
          'Scan your resume or add at least one skill or interest above so AI can match hackathons and internships.',
        );
        return;
      }

      setLoading(true);
      setErrorMsg('');
      setWarnings([]);
      try {
        const res = await fetch('/api/ai/skill-match', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            skills: targetSkills,
            interests: targetInterests,
            focus: targetFocus,
            modePreference: targetMode,
            defaultCurrency,
            extraContext: extraContext.trim(),
          }),
        });

        const rawText = await res.text();
        let json: {
          matches?: SkillMatchedOpportunity[];
          stats?: { scannedFeedCount: number; groundedLinksCount: number };
          warnings?: string[];
          error?: string;
        } = {};
        try {
          json = JSON.parse(rawText);
        } catch {
          throw new Error(
            res.ok ? 'Invalid response from AI matcher.' : `Search failed (HTTP ${res.status}).`,
          );
        }

        if (!res.ok) {
          throw new Error(json.error || 'Unable to run AI skill search right now.');
        }

        setMatches(Array.isArray(json.matches) ? json.matches : []);
        setScanMeta(json.stats ?? null);
        setWarnings(Array.isArray(json.warnings) ? json.warnings : []);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to search skill matches.');
      } finally {
        setLoading(false);
      }
    },
    [skills, interests, focus, modePreference, defaultCurrency, extraContext],
  );

  // Automatically search on first view open
  useEffect(() => {
    if (hasAutoSearchedRef.current) return;
    hasAutoSearchedRef.current = true;
    void runSkillSearch({
      skillsList: initialProfile.skills,
      interestsList: initialProfile.interests,
    });
  }, [initialProfile.skills, initialProfile.interests, runSkillSearch]);

  const addSkill = (raw: string) => {
    const clean = raw.trim().slice(0, 40);
    if (!clean) return;
    userEditedSkillsRef.current = true;
    usingDefaultsRef.current = false;
    setSkills((prev) => {
      if (prev.some((s) => s.toLowerCase() === clean.toLowerCase())) return prev;
      return [...prev, clean].slice(0, 16);
    });
    setSkillInput('');
    setSkillsSavedNotice('');
  };

  const removeSkill = (target: string) => {
    userEditedSkillsRef.current = true;
    usingDefaultsRef.current = false;
    setSkills((prev) => prev.filter((s) => s !== target));
    setSkillsSavedNotice('');
  };

  const toggleInterest = (tag: string) => {
    const clean = tag.trim().slice(0, 40);
    if (!clean) return;
    userEditedSkillsRef.current = true;
    usingDefaultsRef.current = false;
    setInterests((prev) => {
      const exists = prev.some((i) => i.toLowerCase() === clean.toLowerCase());
      if (exists) {
        return prev.filter((i) => i.toLowerCase() !== clean.toLowerCase());
      }
      return [...prev, clean].slice(0, 8);
    });
    setSkillsSavedNotice('');
  };

  const addCustomInterest = (raw: string) => {
    const clean = raw.trim().slice(0, 40);
    if (!clean) return;
    userEditedSkillsRef.current = true;
    usingDefaultsRef.current = false;
    setInterests((prev) => {
      if (prev.some((i) => i.toLowerCase() === clean.toLowerCase())) return prev;
      return [...prev, clean].slice(0, 8);
    });
    setInterestInput('');
    setSkillsSavedNotice('');
  };

  const applyScannedResumeResult = async (data: {
    skills: string[];
    interests: string[];
    summary: string;
    fileName: string;
  }) => {
    const baseSkills = usingDefaultsRef.current && !userEditedSkillsRef.current ? [] : skills;
    const nextSkills = mergeUniqueTags(baseSkills, data.skills, 16);
    const nextInterests = mergeUniqueTags(interests, data.interests, 8);

    const addedNewCount = nextSkills.filter(
      (s) => !baseSkills.some((existing) => existing.toLowerCase() === s.toLowerCase()),
    ).length;

    userEditedSkillsRef.current = true;
    usingDefaultsRef.current = false;
    setSkills(nextSkills);
    setInterests(nextInterests);
    setResumeMeta({
      fileName: data.fileName,
      summary: data.summary,
      addedCount: addedNewCount || data.skills.length,
    });
    setShowPasteResume(false);
    setResumePasteText('');

    const compactSpecialty = fitSpecialtyWithinLimit([...nextSkills, ...nextInterests], 80);
    if (currentMember && compactSpecialty) {
      try {
        await onSaveProfileSkills(compactSpecialty);
        setSkillsSavedNotice('Resume skills synced to your roster profile');
      } catch {
        // Keep extracted skills locally even if roster sync fails silently
      }
    }

    await runSkillSearch({
      skillsList: nextSkills,
      interestsList: nextInterests,
    });
  };

  const scanResumePayload = async (payload: {
    fileData?: string;
    mimeType?: string;
    fileName?: string;
    resumeText?: string;
  }) => {
    setScanningResume(true);
    setErrorMsg('');
    setSkillsSavedNotice('');
    try {
      const res = await fetch('/api/ai/scan-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const rawText = await res.text();
      let json: {
        skills?: string[];
        interests?: string[];
        summary?: string;
        fileName?: string;
        error?: string;
      } = {};
      try {
        json = JSON.parse(rawText);
      } catch {
        throw new Error(
          res.ok ? 'Invalid response while scanning resume.' : `Resume scan failed (HTTP ${res.status}).`,
        );
      }
      if (!res.ok) {
        throw new Error(json.error || 'Could not scan this resume.');
      }

      const extractedSkills = Array.isArray(json.skills) ? json.skills : [];
      const extractedInterests = Array.isArray(json.interests) ? json.interests : [];

      await applyScannedResumeResult({
        skills: extractedSkills,
        interests: extractedInterests,
        summary: json.summary || '',
        fileName: json.fileName || payload.fileName || 'Resume',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to scan resume right now.');
    } finally {
      setScanningResume(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleResumeFile = (file: File) => {
    if (file.size > 9 * 1024 * 1024) {
      setErrorMsg('Resume file is too large (max 9 MB). Please upload a smaller PDF, DOCX, or image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setErrorMsg('Could not read the selected resume file.');
        return;
      }
      void scanResumePayload({
        fileData: result,
        mimeType: file.type,
        fileName: file.name,
      });
    };
    reader.onerror = () => {
      setErrorMsg('Failed to read the selected resume file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveSkillsToProfile = async () => {
    const compactSpecialty = fitSpecialtyWithinLimit([...skills, ...interests], 80);
    if (!currentMember || !compactSpecialty) return;
    setSavingSkills(true);
    setSkillsSavedNotice('');
    try {
      await onSaveProfileSkills(compactSpecialty);
      setSkillsSavedNotice('Saved to your roster profile');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save skills to profile.');
    } finally {
      setSavingSkills(false);
    }
  };

  const handleImportClick = async (match: SkillMatchedOpportunity) => {
    setImportingId(match.id);
    setErrorMsg('');
    try {
      await onQuickImportMatch(match);
      setJustImportedIds((prev) => new Set(prev).add(match.id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add matched opportunity.');
    } finally {
      setImportingId(null);
    }
  };

  const handleCustomizeClick = (match: SkillMatchedOpportunity) => {
    onCustomizeMatch({
      title: match.title,
      type: match.type,
      organizer: match.organizer,
      status: 'researching',
      lastDate: match.lastDate,
      eventStartDate: match.eventStartDate,
      eventEndDate: match.eventEndDate,
      isFree: match.isFree,
      feeAmount: match.feeAmount,
      currency: match.currency,
      feePerMember: match.feePerMember,
      rewardSummary: match.rewardSummary,
      mode: match.mode,
      location: match.location,
      officialUrl: match.officialUrl,
      submissionUrl: '',
      teamSizeMin: match.teamSizeMin,
      teamSizeMax: match.teamSizeMax,
      tracks: match.tracks,
      notes: [match.matchReason, match.notes].filter(Boolean).join('\n\n'),
    });
  };

  const desiredProfileSpecialty = fitSpecialtyWithinLimit([...skills, ...interests], 80);
  const isProfileDirty =
    desiredProfileSpecialty.length > 0 &&
    desiredProfileSpecialty.toLowerCase() !== (currentMember?.specialty || '').trim().toLowerCase();

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            AI Skill Match
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">
            Scan your resume to auto-extract skills, combine with your interests, and discover matching hackathons and internships.
          </p>
        </div>

        <button
          type="button"
          disabled={loading || scanningResume || (skills.length === 0 && interests.length === 0)}
          onClick={() => void runSkillSearch()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-stone-900 rounded-xl hover:bg-stone-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Searching Live...
            </>
          ) : (
            <>
              <RefreshCw className="w-4 h-4" />
              Refresh AI Search
            </>
          )}
        </button>
      </div>

      {/* Skill Profile, Resume Scanner & Interests Card */}
      <section className="bg-white border border-stone-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-stone-900">
              Skills, Resume &amp; Interests
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Upload your resume to add skills automatically, or refine your technical skills and focus interests below.
            </p>
          </div>

          {currentMember && (
            <div className="flex items-center gap-2.5 shrink-0">
              {skillsSavedNotice && (
                <span className="text-xs font-medium text-emerald-700">{skillsSavedNotice}</span>
              )}
              {isProfileDirty && (
                <button
                  type="button"
                  disabled={savingSkills}
                  onClick={() => void handleSaveSkillsToProfile()}
                  className="text-xs font-medium text-[#F25C2A] hover:underline disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {savingSkills ? 'Saving...' : 'Save to roster profile'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Resume Scanner Dropzone / Strip */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setResumeDragOver(true);
          }}
          onDragLeave={() => setResumeDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setResumeDragOver(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) handleResumeFile(dropped);
          }}
          className={`rounded-xl border border-dashed p-3.5 transition-colors ${
            resumeDragOver
              ? 'border-[#F25C2A] bg-[#F25C2A]/5'
              : 'border-stone-300 bg-stone-50/70'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleResumeFile(file);
            }}
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-stone-900 text-white flex items-center justify-center shrink-0">
                {scanningResume ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-stone-900">
                  {scanningResume
                    ? 'Scanning resume with AI & adding skills...'
                    : resumeMeta?.fileName
                      ? `Resume scanned: ${resumeMeta.fileName}${
                          resumeMeta.addedCount ? ` · ${resumeMeta.addedCount} skills added` : ''
                        }`
                      : 'Scan Resume to Auto-Add Skills'}
                </p>
                <p className="text-xs text-stone-500 mt-0.5 truncate max-w-2xl">
                  {resumeMeta?.summary
                    ? resumeMeta.summary
                    : 'Drop a PDF, DOCX, TXT, or resume screenshot here—AI extracts your skills & refreshes matches automatically.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={scanningResume}
                onClick={() => setShowPasteResume((v) => !v)}
                className="px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-100 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap min-h-[36px]"
              >
                {showPasteResume ? 'Close text' : 'Paste text'}
              </button>
              <button
                type="button"
                disabled={scanningResume}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-stone-900 bg-white border border-stone-300 rounded-xl hover:bg-stone-50 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap min-h-[36px]"
              >
                <Upload className="w-3.5 h-3.5 text-[#F25C2A]" />
                {resumeMeta ? 'Rescan Resume' : 'Upload Resume'}
              </button>
            </div>
          </div>

          {showPasteResume && (
            <div className="mt-3 pt-3 border-t border-stone-200/80 space-y-2">
              <textarea
                rows={4}
                value={resumePasteText}
                onChange={(e) => setResumePasteText(e.target.value)}
                placeholder="Paste your resume skills, projects, and experience text here..."
                aria-label="Paste resume text"
                className="w-full px-3 py-2 text-xs text-stone-900 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={scanningResume || resumePasteText.trim().length < 20}
                  onClick={() =>
                    void scanResumePayload({
                      resumeText: resumePasteText.trim(),
                      fileName: 'Pasted Resume',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-stone-900 rounded-lg hover:bg-stone-800 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#F25C2A]" />
                  Extract Skills &amp; Match
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Active Technical Skills */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-stone-800">
              Active Skills <span className="font-mono text-stone-500">({skills.length})</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {skills.map((skill) => (
              <button
                key={skill}
                type="button"
                onClick={() => removeSkill(skill)}
                title={`Remove ${skill}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-stone-900 text-white rounded-lg hover:bg-stone-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[34px]"
              >
                <span>{skill}</span>
                <X className="w-3 h-3 opacity-80" />
              </button>
            ))}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                addSkill(skillInput);
              }}
              className="inline-flex items-center gap-1.5"
            >
              <input
                type="text"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                placeholder="Add skill (e.g. Rust, FastAPI)..."
                aria-label="Add a skill"
                className="w-44 sm:w-52 px-3 py-1.5 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[36px]"
              />
              <button
                type="submit"
                disabled={!skillInput.trim()}
                className="px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-100 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px]"
              >
                Add
              </button>
            </form>
          </div>

          {/* Quick Preset Skill Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-stone-500 mr-1">Quick skills:</span>
            {PRESET_SKILLS.filter(
              (preset) => !skills.some((s) => s.toLowerCase() === preset.toLowerCase()),
            )
              .slice(0, 6)
              .map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => addSkill(preset)}
                  className="px-2.5 py-1 text-xs text-stone-600 bg-stone-50 hover:bg-stone-100 hover:text-stone-900 border border-stone-200/80 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  + {preset}
                </button>
              ))}
          </div>
        </div>

        {/* Interests & Focus Areas */}
        <div className="pt-3 border-t border-stone-100 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-stone-800">
                Your Interests &amp; Domains{' '}
                <span className="font-mono text-stone-500">({interests.length})</span>
              </span>
              <p className="text-xs text-stone-500">
                Pick tracks or industries you are interested in alongside your resume skills.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_INTERESTS.map((tag) => {
              const selected = interests.some((i) => i.toLowerCase() === tag.toLowerCase());
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleInterest(tag)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    selected
                      ? 'bg-[#F25C2A]/10 text-[#c94418] border-[#F25C2A]/35'
                      : 'bg-stone-50 text-stone-600 border-stone-200/80 hover:bg-stone-100 hover:text-stone-900'
                  }`}
                >
                  {selected ? `✓ ${tag}` : `+ ${tag}`}
                </button>
              );
            })}

            {interests
              .filter(
                (custom) => !PRESET_INTERESTS.some((p) => p.toLowerCase() === custom.toLowerCase()),
              )
              .map((custom) => (
                <button
                  key={custom}
                  type="button"
                  onClick={() => toggleInterest(custom)}
                  title={`Remove ${custom}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#F25C2A]/10 text-[#c94418] border border-[#F25C2A]/35 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>{custom}</span>
                  <X className="w-3 h-3" />
                </button>
              ))}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                addCustomInterest(interestInput);
              }}
              className="inline-flex items-center gap-1.5"
            >
              <input
                type="text"
                value={interestInput}
                onChange={(e) => setInterestInput(e.target.value)}
                placeholder="Add interest (e.g. HealthTech)..."
                aria-label="Add a custom interest"
                className="w-44 px-2.5 py-1 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[36px]"
              />
              <button
                type="submit"
                disabled={!interestInput.trim()}
                className="px-2.5 py-1 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-100 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px]"
              >
                Add
              </button>
            </form>
          </div>
        </div>

        {/* Search Scope Bar */}
        <div className="pt-3 border-t border-stone-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center p-1 bg-stone-100 rounded-xl">
              {(
                [
                  { id: 'all', label: 'All Types' },
                  { id: 'hackathon', label: 'Hackathons' },
                  { id: 'internship', label: 'Internships' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setFocus(tab.id);
                    void runSkillSearch({ focusVal: tab.id });
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    focus === tab.id
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center p-1 bg-stone-100 rounded-xl">
              {(
                [
                  { id: 'any', label: 'Any Mode' },
                  { id: 'online', label: 'Remote / Online' },
                  { id: 'in-person', label: 'In-Person / Hybrid' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setModePreference(m.id);
                    void runSkillSearch({ modeVal: m.id });
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    modePreference === m.id
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={extraContext}
            onChange={(e) => setExtraContext(e.target.value)}
            placeholder="Optional preference (e.g. paid stipend, India, summer 2027)..."
            aria-label="Additional search preference"
            className="w-full lg:w-72 px-3 py-1.5 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[36px]"
          />
        </div>

        {warnings.length > 0 && (
          <p className="text-xs text-amber-700">
            Partial feed notice: {warnings.join(' · ')}
          </p>
        )}
        {errorMsg && (
          <div className="flex items-center justify-between gap-3 text-xs text-red-600 pt-1">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => void runSkillSearch()}
              className="font-semibold underline cursor-pointer shrink-0"
            >
              Retry
            </button>
          </div>
        )}
      </section>

      {/* Matched Results List */}
      <section className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#F25C2A]" />
            <h2 className="text-sm font-semibold text-stone-900">
              Recommended for Your Skills &amp; Interests
            </h2>
          </div>

          <span className="text-xs text-stone-500 font-mono tabular-nums">
            {loading
              ? 'Scanning live listings & web search...'
              : scanMeta
                ? `${matches.length} matched · ${scanMeta.scannedFeedCount} feed items & ${scanMeta.groundedLinksCount} web sources scanned`
                : `${matches.length} results`}
          </span>
        </div>

        {loading ? (
          <div className="divide-y divide-stone-100">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="h-3.5 w-48 bg-stone-100 rounded animate-pulse" />
                  <div className="h-4 w-72 bg-stone-200 rounded animate-pulse" />
                  <div className="h-3 w-96 max-w-full bg-stone-100 rounded animate-pulse" />
                </div>
                <div className="h-9 w-36 bg-stone-100 rounded-xl animate-pulse shrink-0" />
              </div>
            ))}
          </div>
        ) : matches.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-2">
            <p className="text-sm font-semibold text-stone-900">
              No skill-matched opportunities loaded yet
            </p>
            <p className="text-xs text-stone-500 max-w-md mx-auto">
              Upload your resume, adjust your skills or interests above, and click Refresh AI Search to discover live hackathons and internships.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {matches.map((item) => {
              const deadline = getDeadlineInfo(item.lastDate);
              const isTracked =
                justImportedIds.has(item.id) ||
                existingUrls.has(normalizeUrlForMatch(item.officialUrl));
              const isBusy = importingId === item.id;

              return (
                <article
                  key={item.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-stone-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {/* Unboxed Metadata Row */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500">
                      <span className="font-mono tabular-nums font-bold text-[#F25C2A]">
                        {item.matchScore}% skill match
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-stone-700">{item.sourcePlatform}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{item.type}</span>
                      {item.lastDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-stone-700">
                            {deadline.label} ({deadline.formattedDate})
                          </span>
                        </>
                      )}
                    </div>

                    {/* Title + Official Link */}
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-stone-900 leading-snug">
                        {item.title}
                      </h3>
                      <a
                        href={item.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${item.title} official listing`}
                        className="text-stone-400 hover:text-stone-900 shrink-0"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>

                    {/* Organizer, Location, Reward, Fee */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-600">
                      <span className="font-medium text-stone-800">
                        {item.organizer || item.sourcePlatform}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{item.mode}</span>
                      {item.location && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.location}</span>
                        </>
                      )}
                      {item.rewardSummary && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-stone-800">{item.rewardSummary}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {item.isFree || item.feeAmount <= 0
                          ? 'Free entry'
                          : `${formatMoney(item.feeAmount, item.currency)} ${
                              item.feePerMember ? '/ member' : '/ team'
                            }`}
                      </span>
                    </div>

                    {/* AI Reasoning + Matched Skills */}
                    <p className="text-xs text-stone-600 leading-relaxed">
                      {item.matchReason}
                      {item.matchedSkills.length > 0 && (
                        <span className="text-stone-500">
                          {' '}
                          · Matches:{' '}
                          <span className="font-medium text-stone-800">
                            {item.matchedSkills.join(', ')}
                          </span>
                        </span>
                      )}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCustomizeClick(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[38px]"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Edit &amp; Add
                    </button>

                    <button
                      type="button"
                      disabled={isTracked || isBusy}
                      onClick={() => void handleImportClick(item)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                        isTracked
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                          : 'bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-60 cursor-pointer'
                      }`}
                    >
                      {isBusy ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Adding...
                        </>
                      ) : isTracked ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Tracked
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          Import to Tracker
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
