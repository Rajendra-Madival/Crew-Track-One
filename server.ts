import 'dotenv/config';
import express from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'path';
import { fileURLToPath } from 'url';
import mammoth from 'mammoth';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function isPrivateIpAddress(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  const v4Mapped = normalized.startsWith('::ffff:') ? normalized.slice(7) : normalized;
  if (net.isIPv4(v4Mapped)) {
    const parts = v4Mapped.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fe80:') || normalized.startsWith('fc') || normalized.startsWith('fd')) {
      return true;
    }
  }
  return false;
}

function normalizeUrlCandidate(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const explicitMatch = trimmed.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i);
  if (explicitMatch) {
    try {
      const parsed = new URL(explicitMatch[0]);
      if (['http:', 'https:'].includes(parsed.protocol)) {
        return parsed.toString();
      }
    } catch {
      return null;
    }
  }

  // Handle scheme-less URLs like "devpost.com/hackathons/..." or "www.unstop.com/..."
  const bareMatch = trimmed.match(
    /(?:^|[\s(])((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s<>"{}|\\^`[\])]*)?)/i,
  );
  if (bareMatch?.[1]) {
    const candidate = bareMatch[1];
    // Skip email addresses like name@domain.com
    const matchStart = trimmed.indexOf(candidate);
    if (matchStart > 0 && trimmed[matchStart - 1] === '@') {
      return null;
    }
    try {
      const parsed = new URL(`https://${candidate}`);
      if (parsed.hostname.includes('.')) {
        return parsed.toString();
      }
    } catch {
      return null;
    }
  }

  return null;
}

async function isPublicSafeUrl(urlStr: string): Promise<boolean> {
  try {
    const parsed = new URL(urlStr);
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    if (net.isIP(host)) {
      return !isPrivateIpAddress(host);
    }
    try {
      const records = await dns.lookup(host, { all: true });
      if (records.length === 0) return false;
      return records.every((rec) => !isPrivateIpAddress(rec.address));
    } catch {
      // Allow Gemini urlContext/search fallback even if local container DNS restricts direct lookup
      return true;
    }
  } catch {
    return false;
  }
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ');
}

interface ScrapedPageResult {
  text: string;
  finalUrl: string;
  httpStatus: number;
}

async function fetchSafePageText(urlStr: string): Promise<ScrapedPageResult> {
  try {
    let currentUrl = urlStr;
    let res: Response | null = null;

    // Follow up to 4 public redirects safely to prevent redirect-based SSRF
    for (let hop = 0; hop < 4; hop++) {
      if (!(await isPublicSafeUrl(currentUrl))) {
        return { text: '', finalUrl: urlStr, httpStatus: 0 };
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5500);
      res = await fetch(currentUrl, {
        signal: controller.signal,
        redirect: 'manual',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,text/plain',
        },
      });
      clearTimeout(timeout);

      if (res.status >= 300 && res.status < 400) {
        const locationHeader = res.headers.get('location');
        if (!locationHeader) break;
        currentUrl = new URL(locationHeader, currentUrl).toString();
        continue;
      }
      break;
    }

    if (!res || !res.ok) {
      return { text: '', finalUrl: currentUrl, httpStatus: res?.status ?? 0 };
    }

    const html = await res.text();
    const truncated = html.slice(0, 450_000);

    const snippets: string[] = [];

    const titleMatch = truncated.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch?.[1]) {
      snippets.push(`PAGE TITLE: ${decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim()}`);
    }

    // Preserve meta descriptions and OpenGraph tags (often hold exact dates, organizer & fees)
    const metaMatches = truncated.match(/<meta\s+[^>]*>/gi) ?? [];
    const metaLines: string[] = [];
    for (const tag of metaMatches.slice(0, 60)) {
      const nameMatch = tag.match(/(?:name|property)=["']([^"']+)["']/i);
      const contentMatch = tag.match(/content=["']([^"']+)["']/i);
      if (nameMatch?.[1] && contentMatch?.[1]) {
        const key = nameMatch[1].toLowerCase();
        if (
          key.includes('title') ||
          key.includes('description') ||
          key.includes('date') ||
          key.includes('price') ||
          key.includes('author') ||
          key.includes('site_name') ||
          key.includes('organizer')
        ) {
          metaLines.push(`${nameMatch[1]}: ${decodeHtmlEntities(contentMatch[1]).trim()}`);
        }
      }
    }
    if (metaLines.length > 0) {
      snippets.push(`META TAGS:\n${metaLines.slice(0, 16).join('\n')}`);
    }

    // Preserve JSON-LD structured Event / JobPosting data before stripping scripts
    const ldJsonMatches = [
      ...truncated.matchAll(
        /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
      ),
    ];
    if (ldJsonMatches.length > 0) {
      const ldText = ldJsonMatches
        .map((m) => m[1].trim())
        .join('\n')
        .slice(0, 5500);
      if (ldText) {
        snippets.push(`STRUCTURED JSON-LD:\n${ldText}`);
      }
    }

    // Extract organizer/deadline/fee/prize key-value clues from inline hydration JSON (e.g. __NEXT_DATA__)
    const scriptMatches = [...truncated.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
    const clueSet = new Set<string>();
    const clueRegex =
      /"(?:[^"]*(?:organizer|organisation|organization|company_name|host|event_name|deadline|end_?date|last_?date|start_?date|close|validThrough|regn|fee|price|amount|currency|is_?free|stipend|prize|mode|location|team_?size)[^"]*)"\s*:\s*(?:"[^"]{1,220}"|\d+(?:\.\d+)?|true|false)/gi;
    for (const m of scriptMatches) {
      const body = m[1];
      if (!body || body.length < 20) continue;
      let match: RegExpExecArray | null;
      clueRegex.lastIndex = 0;
      while ((match = clueRegex.exec(body)) !== null) {
        clueSet.add(match[0]);
        if (clueSet.size >= 40) break;
      }
      if (clueSet.size >= 40) break;
    }
    if (clueSet.size > 0) {
      snippets.push(`EMBEDDED DATA CLUES:\n${[...clueSet].join('\n').slice(0, 3500)}`);
    }

    const stripped = decodeHtmlEntities(
      truncated
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' '),
    )
      .replace(/\s+/g, ' ')
      .trim();

    if (stripped) {
      snippets.push(`VISIBLE PAGE TEXT:\n${stripped.slice(0, 9500)}`);
    }

    return {
      text: snippets.join('\n\n').slice(0, 16_000),
      finalUrl: currentUrl,
      httpStatus: res.status,
    };
  } catch {
    return { text: '', finalUrl: urlStr, httpStatus: 0 };
  }
}

interface PlatformListing {
  externalId: string;
  platform: 'unstop' | 'devpost';
  title: string;
  type: 'hackathon' | 'internship';
  organizer: string;
  lastDate: string;
  eventStartDate: string;
  eventEndDate: string;
  isFree: boolean;
  feeAmount: number;
  currency: 'INR' | 'USD' | 'EUR' | 'GBP' | 'SGD';
  feePerMember: boolean;
  rewardSummary: string;
  mode: 'online' | 'in-person' | 'hybrid';
  location: string;
  officialUrl: string;
  teamSizeMin: number;
  teamSizeMax: number;
  tracks: string;
  notes: string;
  registrationsCount: number;
  timeLeftLabel: string;
}

function stripHtmlTags(raw: string): string {
  return decodeHtmlEntities(raw.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function mapPlatformCurrency(
  rawCode: unknown,
  fallback: 'INR' | 'USD' | 'EUR' | 'GBP' | 'SGD' = 'INR',
): 'INR' | 'USD' | 'EUR' | 'GBP' | 'SGD' {
  const s = String(rawCode ?? '').toUpperCase();
  if (s.includes('USD') || s.includes('DOLLAR')) return 'USD';
  if (s.includes('EUR')) return 'EUR';
  if (s.includes('GBP') || s.includes('POUND')) return 'GBP';
  if (s.includes('SGD')) return 'SGD';
  if (s.includes('INR') || s.includes('RUPEE')) return 'INR';
  return fallback;
}

function parseSubmissionPeriodDates(raw: string): {
  startDate: string;
  endDate: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { startDate: '', endDate: '' };

  // Pattern e.g. "Oct 30 - Dec 04, 2026" or "Dec 20, 2026 - Jan 10, 2027" or "Nov 15, 2026"
  const parts = trimmed.split(/\s*[-–—]\s*/);
  if (parts.length === 2) {
    const rightRaw = parts[1].trim();
    const rightYearMatch = rightRaw.match(/(\d{4})/);
    const inferredYear = rightYearMatch ? rightYearMatch[1] : String(new Date().getFullYear());
    const leftRaw = /\d{4}/.test(parts[0]) ? parts[0].trim() : `${parts[0].trim()}, ${inferredYear}`;
    const rightWithYear = /\d{4}/.test(rightRaw) ? rightRaw : `${rightRaw}, ${inferredYear}`;
    return {
      startDate: normalizeIsoDate(leftRaw),
      endDate: normalizeIsoDate(rightWithYear),
    };
  }
  const single = normalizeIsoDate(trimmed);
  return { startDate: single, endDate: single };
}

function mapUnstopListing(
  item: Record<string, any>,
  fallbackCategory: 'hackathon' | 'internship',
): PlatformListing | null {
  const title = typeof item.title === 'string' ? item.title.trim() : '';
  if (!title) return null;

  const isInternship =
    fallbackCategory === 'internship' ||
    String(item.type || '').toLowerCase().includes('intern') ||
    String(item.subtype || '').toLowerCase().includes('intern');
  const oppType: 'hackathon' | 'internship' = isInternship ? 'internship' : 'hackathon';

  const reqs = (item.regnRequirements || {}) as Record<string, any>;
  const jobDetail = (item.jobDetail || {}) as Record<string, any>;
  const prizes = Array.isArray(item.prizes) ? item.prizes : [];
  const filters = Array.isArray(item.filters) ? item.filters : [];

  const lastDate = normalizeIsoDate(reqs.end_regn_dt || item.end_date || '');
  const eventStartDate = normalizeIsoDate(item.start_date || reqs.start_regn_dt || '');
  const eventEndDate = normalizeIsoDate(item.end_date || '');

  // Fee parsing
  const paymentObj = (item.payment || {}) as Record<string, any>;
  const rawFee = parseNumericFee(paymentObj.amount ?? item.reg_fee ?? 0);
  const isPaid = Boolean(item.isPaid) || rawFee > 0;
  const currency = mapPlatformCurrency(
    paymentObj.currency ?? prizes[0]?.currencyCode ?? jobDetail.currency,
    'INR',
  );
  const feePerMember = isPaid && String(paymentObj.type || '').toLowerCase().includes('member');

  // Reward / stipend summary
  let rewardSummary = '';
  if (oppType === 'internship' && jobDetail) {
    const minSal = parseNumericFee(jobDetail.min_salary);
    const maxSal = parseNumericFee(jobDetail.max_salary);
    const cur = mapPlatformCurrency(jobDetail.currency, 'INR');
    const sym = cur === 'USD' ? '$' : cur === 'EUR' ? '€' : cur === 'GBP' ? '£' : cur === 'SGD' ? 'S$' : '₹';
    if (minSal > 0 || maxSal > 0) {
      const range =
        minSal > 0 && maxSal > minSal
          ? `${sym}${minSal.toLocaleString()}–${sym}${maxSal.toLocaleString()}`
          : `${sym}${(maxSal || minSal).toLocaleString()}`;
      const cadence = jobDetail.pay_in ? ` / ${jobDetail.pay_in}` : ' / month';
      rewardSummary = `${range}${cadence}`;
    } else if (jobDetail.paid_unpaid === 'unpaid') {
      rewardSummary = 'Unpaid / Certificate';
    }
  } else if (prizes.length > 0) {
    const totalCash = prizes.reduce((acc: number, p: any) => acc + parseNumericFee(p?.cash), 0);
    const prizeCur = mapPlatformCurrency(prizes[0]?.currencyCode ?? prizes[0]?.currency, 'INR');
    const sym =
      prizeCur === 'USD' ? '$' : prizeCur === 'EUR' ? '€' : prizeCur === 'GBP' ? '£' : prizeCur === 'SGD' ? 'S$' : '₹';
    if (totalCash > 0) {
      rewardSummary = `${sym}${totalCash.toLocaleString()} Prize Pool`;
    } else if (prizes.some((p: any) => p?.pre_placement_internship || p?.pre_placement_opportunity)) {
      rewardSummary = 'PPI / PPO Opportunities';
    } else if (prizes.some((p: any) => p?.certificate)) {
      rewardSummary = 'Certificates & Recognition';
    }
  }

  const regionStr = String(item.region || '').toLowerCase();
  const mode: 'online' | 'in-person' | 'hybrid' =
    regionStr.includes('offline') || regionStr.includes('in_person')
      ? 'in-person'
      : regionStr.includes('hybrid')
        ? 'hybrid'
        : 'online';

  const locArr = Array.isArray(jobDetail.locations) ? jobDetail.locations : [];
  const location =
    locArr.length > 0
      ? String(locArr.join(', ')).slice(0, 140)
      : mode === 'online'
        ? 'Remote'
        : String(item.city || item.state || 'Campus / On-site').slice(0, 140);

  const officialUrl =
    typeof item.seo_url === 'string' && item.seo_url.startsWith('http')
      ? item.seo_url
      : typeof item.public_url === 'string' && item.public_url
        ? `https://unstop.com/${item.public_url.replace(/^\/+/, '')}`
        : `https://unstop.com/o/${item.id}`;

  const tracks = filters
    .map((f: any) => (typeof f?.name === 'string' ? f.name.trim() : ''))
    .filter((name: string) => name && name.toLowerCase() !== 'all')
    .slice(0, 5)
    .join(', ');

  const minTeam = oppType === 'internship' ? 1 : Math.max(1, Number(reqs.min_team_size) || 1);
  const maxTeam =
    oppType === 'internship' ? 1 : Math.max(minTeam, Number(reqs.max_team_size) || 4);

  const timeLeftLabel =
    typeof reqs.remain_days === 'string' && reqs.remain_days.trim()
      ? reqs.remain_days.trim()
      : '';

  return {
    externalId: `unstop-${item.id}`,
    platform: 'unstop',
    title: title.slice(0, 160),
    type: oppType,
    organizer: String(item.organisation?.name || 'Unstop').trim().slice(0, 140),
    lastDate,
    eventStartDate,
    eventEndDate,
    isFree: !isPaid,
    feeAmount: isPaid ? rawFee : 0,
    currency,
    feePerMember,
    rewardSummary: rewardSummary.slice(0, 160),
    mode,
    location,
    officialUrl: officialUrl.slice(0, 500),
    teamSizeMin: minTeam,
    teamSizeMax: maxTeam,
    tracks: tracks.slice(0, 300),
    notes: `Imported from Unstop${timeLeftLabel ? ` (${timeLeftLabel})` : ''}.`,
    registrationsCount: Number(item.registerCount) || 0,
    timeLeftLabel,
  };
}

function mapDevpostListing(item: Record<string, any>): PlatformListing | null {
  const title = typeof item.title === 'string' ? item.title.trim() : '';
  if (!title) return null;

  const { startDate, endDate } = parseSubmissionPeriodDates(
    String(item.submission_period_dates || ''),
  );
  const prizeText = stripHtmlTags(String(item.prize_amount || '')).replace(
    /^([$₹€£])\s+/,
    '$1',
  );
  const prizeNumeric = parseNumericFee(prizeText);
  const hasOtherPrizes = Number(item.prizes_counts?.other) > 0;
  const cleanRewardSummary =
    prizeNumeric > 0
      ? `${prizeText} Prize Pool`.slice(0, 160)
      : hasOtherPrizes
        ? 'Non-cash Prizes & Swag'
        : '';
  const rawLocation = String(item.displayed_location?.location || 'Online').trim();
  const isOnline = rawLocation.toLowerCase() === 'online' || rawLocation.toLowerCase() === 'remote';
  const mode: 'online' | 'in-person' | 'hybrid' = isOnline ? 'online' : 'in-person';

  const themes = Array.isArray(item.themes)
    ? item.themes
        .map((t: any) => (typeof t?.name === 'string' ? t.name.trim() : ''))
        .filter(Boolean)
        .slice(0, 5)
        .join(', ')
    : '';

  const prizeLower = prizeText.toLowerCase();
  const currency: 'INR' | 'USD' | 'EUR' | 'GBP' | 'SGD' = prizeLower.includes('₹')
    ? 'INR'
    : prizeLower.includes('€')
      ? 'EUR'
      : prizeLower.includes('£')
        ? 'GBP'
        : 'USD';

  return {
    externalId: `devpost-${item.id}`,
    platform: 'devpost',
    title: title.slice(0, 160),
    type: 'hackathon',
    organizer: String(item.organization_name || 'Devpost').trim().slice(0, 140),
    lastDate: endDate,
    eventStartDate: startDate,
    eventEndDate: endDate,
    isFree: true,
    feeAmount: 0,
    currency,
    feePerMember: false,
    rewardSummary: cleanRewardSummary,
    mode,
    location: (isOnline ? 'Remote' : rawLocation).slice(0, 140),
    officialUrl: String(item.url || 'https://devpost.com/hackathons').slice(0, 500),
    teamSizeMin: 1,
    teamSizeMax: 4,
    tracks: themes.slice(0, 300),
    notes: `Imported from Devpost${
      item.time_left_to_submission ? ` (${item.time_left_to_submission})` : ''
    }${item.submission_period_dates ? ` · Period: ${item.submission_period_dates}` : ''}.`,
    registrationsCount: Number(item.registrations_count) || 0,
    timeLeftLabel: String(item.time_left_to_submission || '').trim(),
  };
}

async function fetchStructuredPlatformHints(urlStr: string): Promise<string> {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();

    if (host === 'unstop.com' || host.endsWith('.unstop.com')) {
      const idMatch = parsed.pathname.match(/(?:-|\/)(\d{5,})(?:\/|$)/);
      if (idMatch?.[1]) {
        const res = await fetch(`https://unstop.com/api/public/competition/${idMatch[1]}`, {
          signal: AbortSignal.timeout(4500),
          headers: {
            'User-Agent': 'Mozilla/5.0',
            Accept: 'application/json',
          },
        });
        if (res.ok) {
          const json = (await res.json()) as Record<string, any>;
          const comp = json?.data?.competition;
          if (comp) {
            return `UNSTOP STRUCTURED API DATA:\n${JSON.stringify({
              title: comp.title,
              type: comp.type,
              organisation: comp.organisation?.name || comp.organization?.name,
              paid: comp.paid,
              reg_fee: comp.reg_fee,
              payment: comp.payment,
              start_date: comp.start_date,
              end_date: comp.end_date,
              regn_start: comp.regnRequirements?.start_regn_dt,
              regn_end_deadline: comp.regnRequirements?.end_regn_dt,
              min_team_size: comp.regnRequirements?.min_team_size,
              max_team_size: comp.regnRequirements?.max_team_size,
              prizes: comp.prizes,
              region: comp.region,
              jobDetail: comp.jobDetail,
              url: comp.seo_url || urlStr,
            }).slice(0, 6000)}`;
          }
        }
      }
    }

    if (host.endsWith('.devpost.com') || host === 'devpost.com') {
      const subSlug = host.endsWith('.devpost.com')
        ? host.replace('.devpost.com', '')
        : parsed.pathname.split('/').filter(Boolean)[0] || '';
      if (subSlug && subSlug !== 'www') {
        const searchKey = subSlug.replace(/[-_]+/g, ' ');
        const res = await fetch(
          `https://devpost.com/api/hackathons?search=${encodeURIComponent(searchKey)}&per_page=6`,
          {
            signal: AbortSignal.timeout(4500),
            headers: {
              'User-Agent': 'Mozilla/5.0',
              Accept: 'application/json',
            },
          },
        );
        if (res.ok) {
          const json = (await res.json()) as Record<string, any>;
          const list = Array.isArray(json?.hackathons) ? json.hackathons : [];
          const normalizedTarget = urlStr.replace(/\/+$/, '').toLowerCase();
          const matched =
            list.find((h: any) =>
              String(h.url || '').replace(/\/+$/, '').toLowerCase() === normalizedTarget,
            ) || list[0];
          if (matched) {
            return `DEVPOST STRUCTURED API DATA:\n${JSON.stringify(matched).slice(0, 5000)}`;
          }
        }
      }
    }
  } catch {
    // Non-fatal; continue with standard HTML / Gemini extraction
  }
  return '';
}

function normalizeIsoDate(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Direct YYYY-MM-DD prefix (handles ISO timestamps like 2026-12-15T23:59:00Z)
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const month = Number(m);
    const day = Number(d);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // Human readable e.g. "Nov 30, 2026" or "15 Dec 2026"
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getUTCFullYear();
    if (year >= 2000 && year <= 2100) {
      const m = String(parsed.getUTCMonth() + 1).padStart(2, '0');
      const d = String(parsed.getUTCDate()).padStart(2, '0');
      return `${year}-${m}-${d}`;
    }
  }

  return '';
}

function parseNumericFee(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw * 100) / 100);
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    const parsed = parseFloat(cleaned);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.round(parsed * 100) / 100);
    }
  }
  return 0;
}

function sanitizeExtractedResult(
  raw: Record<string, unknown>,
  detectedUrl: string | null,
  defaultCurrency: string,
) {
  const type = raw.type === 'internship' ? 'internship' : 'hackathon';
  const mode =
    raw.mode === 'in-person' || raw.mode === 'hybrid' || raw.mode === 'online'
      ? raw.mode
      : 'online';
  const currency =
    typeof raw.currency === 'string' && ['INR', 'USD', 'EUR', 'GBP', 'SGD'].includes(raw.currency)
      ? raw.currency
      : defaultCurrency;

  const lastDate = normalizeIsoDate(raw.lastDate);
  const eventStartDate = normalizeIsoDate(raw.eventStartDate);
  const eventEndDate = normalizeIsoDate(raw.eventEndDate);

  const feeAmount = parseNumericFee(raw.feeAmount);
  // If a positive fee amount was extracted, it is never free regardless of model flag drift
  const isFree = feeAmount > 0 ? false : raw.isFree === false ? false : true;
  const feePerMember = isFree ? false : Boolean(raw.feePerMember);
  const feeType: 'free' | 'team' | 'member' = isFree
    ? 'free'
    : feePerMember
      ? 'member'
      : 'team';

  const teamSizeMin =
    typeof raw.teamSizeMin === 'number' && Number.isFinite(raw.teamSizeMin)
      ? Math.max(1, Math.round(raw.teamSizeMin))
      : 1;
  const teamSizeMax =
    typeof raw.teamSizeMax === 'number' && Number.isFinite(raw.teamSizeMax)
      ? Math.max(teamSizeMin, Math.round(raw.teamSizeMax))
      : type === 'internship'
        ? 1
        : Math.max(teamSizeMin, 4);

  let officialUrl = detectedUrl ?? '';
  if (typeof raw.officialUrl === 'string' && raw.officialUrl.trim()) {
    const candidate = normalizeUrlCandidate(raw.officialUrl.trim());
    if (candidate) {
      officialUrl = candidate;
    }
  }

  return {
    title: typeof raw.title === 'string' ? raw.title.trim() : '',
    type,
    organizer: typeof raw.organizer === 'string' ? raw.organizer.trim() : '',
    lastDate,
    eventStartDate,
    eventEndDate,
    isFree,
    feeAmount: isFree ? 0 : feeAmount,
    currency,
    feePerMember,
    feeType,
    rewardSummary: typeof raw.rewardSummary === 'string' ? raw.rewardSummary.trim() : '',
    mode,
    location: typeof raw.location === 'string' ? raw.location.trim() : '',
    officialUrl,
    teamSizeMin,
    teamSizeMax,
    tracks: typeof raw.tracks === 'string' ? raw.tracks.trim() : '',
    notes: typeof raw.notes === 'string' ? raw.notes.trim() : '',
  };
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

function inferMimeType(imageDataRaw: string, providedMime: string): string {
  const normalized = providedMime.trim().toLowerCase();
  if (ALLOWED_IMAGE_MIMES.has(normalized)) {
    return normalized === 'image/jpg' ? 'image/jpeg' : normalized;
  }
  const match = imageDataRaw.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/i);
  if (match && ALLOWED_IMAGE_MIMES.has(match[1].toLowerCase())) {
    const m = match[1].toLowerCase();
    return m === 'image/jpg' ? 'image/jpeg' : m;
  }
  return 'image/png';
}

function cleanJsonResponseText(raw: string): string {
  let text = raw.trim();
  if (text.startsWith('```')) {
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return text;
}

function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : '';
  return (
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNRESET') ||
    msg.includes('aborted') ||
    msg.includes('timeout')
  );
}

function formatReadableError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // Not raw JSON
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return 'The AI extraction service is temporarily busy. Please try again in a few seconds.';
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return 'Please verify GEMINI_API_KEY in Settings > Secrets.';
  }
  return raw;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '14mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const handleExtractOpportunity = async (req: express.Request, res: express.Response) => {
    const rawUrlInput = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const rawInput = typeof req.body?.input === 'string' ? req.body.input.trim() : '';
    const imageDataRaw = typeof req.body?.imageData === 'string' ? req.body.imageData.trim() : '';
    const imageMimeRaw =
      typeof req.body?.imageMimeType === 'string' ? req.body.imageMimeType.trim().toLowerCase() : '';
    const defaultCurrency =
      typeof req.body?.defaultCurrency === 'string' &&
      ['INR', 'USD', 'EUR', 'GBP', 'SGD'].includes(req.body.defaultCurrency)
        ? req.body.defaultCurrency
        : 'INR';

    const hasExplicitUrl = rawUrlInput.length > 0;
    const hasImage = imageDataRaw.length > 20;
    const hasText = rawInput.length >= 3;

    if (!hasExplicitUrl && !hasText && !hasImage) {
      res.status(400).json({
        error: 'Please paste an event link, description, or screenshot to extract.',
      });
      return;
    }

    let detectedUrl: string | null = null;
    if (hasExplicitUrl) {
      detectedUrl = normalizeUrlCandidate(rawUrlInput);
      if (!detectedUrl || !(await isPublicSafeUrl(detectedUrl))) {
        res.status(400).json({
          error: 'Please enter a valid public http(s) hackathon or internship URL.',
        });
        return;
      }
    } else if (hasText) {
      const candidate = normalizeUrlCandidate(rawInput);
      if (candidate && (await isPublicSafeUrl(candidate))) {
        detectedUrl = candidate;
      }
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'Gemini API key is not configured on the server. Check Settings > Secrets.',
      });
      return;
    }

    try {
      const [scraped, platformHints] = detectedUrl
        ? await Promise.all([
            fetchSafePageText(detectedUrl),
            fetchStructuredPlatformHints(detectedUrl),
          ])
        : [{ text: '', finalUrl: '', httpStatus: 0 }, ''];

      let fetchedPageText = [platformHints, scraped.text]
        .filter(Boolean)
        .join('\n\n')
        .slice(0, 16_000);
      const resolvedUrl = scraped.finalUrl || detectedUrl || '';
      const todayIso = new Date().toISOString().slice(0, 10);

      let scrapeSource: 'webpage' | 'url-context' | 'web-search' | 'url-hints' | 'text-image' =
        detectedUrl
          ? fetchedPageText.length >= 250
            ? 'webpage'
            : 'url-hints'
          : 'text-image';

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      // Fallback 1: Gemini URL Context when direct HTML fetch returned empty or JS-only shell
      if (detectedUrl && fetchedPageText.length < 400 && !hasImage) {
        try {
          const urlRes = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: `Read ${resolvedUrl} and return all key facts as plain text: exact event or role title, hosting organizer/company/university, application/registration last date (deadline), event start/end dates, registration fee (explicitly state whether free, flat fee per team, or fee per person/member with exact amount & currency), prize pool or stipend, mode (online/in-person/hybrid), location, team size, tracks, and eligibility.`,
            config: {
              tools: [{ urlContext: {} }],
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              abortSignal: AbortSignal.timeout(7000),
            },
          });
          if (urlRes.text && urlRes.text.trim().length > 60) {
            scrapeSource = 'url-context';
            fetchedPageText = [fetchedPageText, `URL CONTEXT SUMMARY:\n${urlRes.text.trim()}`]
              .filter(Boolean)
              .join('\n\n')
              .slice(0, 16_000);
          }
        } catch {
          // Non-fatal fallback; continue to web search fallback
        }
      }

      // Fallback 2: Google Search grounding when site blocked direct HTML fetch & urlContext
      if (detectedUrl && fetchedPageText.length < 250 && !hasImage) {
        try {
          const searchRes = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: `Find the official details for the opportunity at this URL: ${resolvedUrl}. Summarize: exact title, organizer/company, registration or application deadline (last date), start/end dates, registration fee (free vs exact amount & whether per team or per member), prize pool or stipend, mode, location, and tracks.`,
            config: {
              tools: [{ googleSearch: {} }],
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              abortSignal: AbortSignal.timeout(6500),
            },
          });
          if (searchRes.text && searchRes.text.trim().length > 60) {
            scrapeSource = 'web-search';
            fetchedPageText = [fetchedPageText, `WEB SEARCH SUMMARY:\n${searchRes.text.trim()}`]
              .filter(Boolean)
              .join('\n\n')
              .slice(0, 16_000);
          }
        } catch {
          // Non-fatal fallback; continue with available text/URL hints
        }
      }

      const promptParts = [
        `Today's date is ${todayIso}.`,
        `Default workspace currency is ${defaultCurrency}.`,
        'Extract structured hackathon or internship opportunity details from the provided URL, webpage content, pasted text, and/or screenshot.',
        'Strict Rules:',
        '- title: Concise event or role title without platform suffixes like "| Devpost" or "| Unstop" unless part of the name.',
        '- organizer: Hosting company, university, club, or organization (if only a platform like Unstop/Devpost is known and no host is listed, use the platform or infer cleanly from the page).',
        '- lastDate: Look carefully for "Last date", "Apply by", "Registration closes", "Deadline", "Submissions due", "Closes in X days", or "X days left". Convert every date (including relative dates like "closes in 4 days" using Today\'s date above, or month-day without year like "Nov 30") into strict YYYY-MM-DD format. Return "" ONLY if no deadline clue exists anywhere.',
        '- eventStartDate and eventEndDate: Convert to strict YYYY-MM-DD if known, otherwise "".',
        '- Classify type strictly as "hackathon" or "internship".',
        '- Classify mode strictly as "online", "in-person", or "hybrid".',
        '- Fees & Fee Type (VERY IMPORTANT):',
        '  * If "Free", "Free entry", "No registration fee", "₹0", or internship with no application fee: isFree = true, feeAmount = 0, feePerMember = false.',
        '  * If fee is per squad/team (e.g. "₹500 per team", "₹600 / team", "Team fee ₹900"): isFree = false, feeAmount = 500 (numeric), feePerMember = false.',
        '  * If fee is per individual (e.g. "₹200 per person", "₹150 / member", "₹250 per head", "$10 each", "₹300 / participant"): isFree = false, feeAmount = 200 (numeric), feePerMember = true.',
        '  * If a positive registration fee amount is shown without saying "per person" or "per team": set isFree = false, feeAmount = that number, and set feePerMember = false for hackathons or true for internships.',
        '- Choose currency from INR, USD, EUR, GBP, SGD (infer INR from ₹/Rs., USD from $, EUR from €, GBP from £, SGD from S$; fallback to default currency).',
        '- For teamSizeMin and teamSizeMax, use integers >= 1 (for internships default to 1 and 1).',
        '- Capture eligibility, perks, stipend/prize breakdown, key rules, and schedule details cleanly in notes.',
      ];

      if (hasExplicitUrl && resolvedUrl) {
        promptParts.push('', `--- TARGET EVENT URL ---\n${resolvedUrl}`);
      }

      if (hasText) {
        promptParts.push('', '--- USER PASTED INPUT ---', rawInput.slice(0, 8000));
      }

      if (fetchedPageText) {
        promptParts.push('', '--- SCRAPED WEBPAGE TEXT & METADATA ---', fetchedPageText);
      } else if (detectedUrl && !hasImage) {
        promptParts.push(
          '',
          `Note: The user provided URL "${resolvedUrl}". The target website blocked automated scraping. Infer any clear event/organizer clues from the URL path without fabricating unsupported dates or fees, and note in "notes" that direct page scraping was restricted.`,
        );
      }

      if (hasImage) {
        promptParts.push(
          '',
          'Analyze the attached screenshot carefully and extract all visible hackathon or internship details (especially title, organizer, last date/deadline, registration fee amount & whether per-team or per-member, stipend/prize, location, tracks, eligibility).',
        );
      }

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (hasImage) {
        const cleanBase64 = imageDataRaw.includes(',')
          ? imageDataRaw.split(',')[1]
          : imageDataRaw;
        parts.push({
          inlineData: {
            mimeType: inferMimeType(imageDataRaw, imageMimeRaw),
            data: cleanBase64,
          },
        });
      }
      parts.push({ text: promptParts.join('\n') });

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Concise name of the hackathon or internship role.' },
          type: { type: Type.STRING, description: 'Strictly "hackathon" or "internship".' },
          organizer: { type: Type.STRING, description: 'Hosting company, college, or organization.' },
          lastDate: { type: Type.STRING, description: 'Application or registration deadline in YYYY-MM-DD or "".' },
          eventStartDate: { type: Type.STRING, description: 'Start date in YYYY-MM-DD or "".' },
          eventEndDate: { type: Type.STRING, description: 'End date in YYYY-MM-DD or "".' },
          isFree: { type: Type.BOOLEAN, description: 'False whenever any positive fee is required; true if free.' },
          feeAmount: { type: Type.NUMBER, description: 'Numeric registration or application fee (0 if free).' },
          currency: { type: Type.STRING, description: 'One of INR, USD, EUR, GBP, SGD.' },
          feePerMember: { type: Type.BOOLEAN, description: 'True if fee is per person/member/participant, false if flat total per team or free.' },
          rewardSummary: { type: Type.STRING, description: 'Prize pool or monthly stipend summary.' },
          mode: { type: Type.STRING, description: 'Strictly "online", "in-person", or "hybrid".' },
          location: { type: Type.STRING, description: 'City, campus, or "Remote".' },
          officialUrl: { type: Type.STRING, description: 'Primary registration or event URL if found, else "".' },
          teamSizeMin: { type: Type.INTEGER, description: 'Minimum team size (>= 1).' },
          teamSizeMax: { type: Type.INTEGER, description: 'Maximum team size (>= teamSizeMin).' },
          tracks: { type: Type.STRING, description: 'Comma-separated tracks, themes, or role domains.' },
          notes: { type: Type.STRING, description: 'Important eligibility criteria, rounds, and key deadlines.' },
        },
        required: [
          'title',
          'type',
          'organizer',
          'lastDate',
          'eventStartDate',
          'eventEndDate',
          'isFree',
          'feeAmount',
          'currency',
          'feePerMember',
          'rewardSummary',
          'mode',
          'location',
          'officialUrl',
          'teamSizeMin',
          'teamSizeMax',
          'tracks',
          'notes',
        ],
      };

      const systemInstruction =
        'You are a precise multimodal data extraction engine for student and engineering teams tracking hackathons and internships. Extract title, organizer, deadlines, and registration fee structures accurately without fabricating unsupported dates or URLs.';

      const attempts: Array<{
        model: string;
        thinkingLevel: ThinkingLevel;
        delayMs: number;
        timeoutMs: number;
      }> = [
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 0, timeoutMs: 8500 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 250, timeoutMs: 12000 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 750, timeoutMs: 15000 },
      ];

      let lastErr: unknown = null;
      let responseText = '';

      for (const attempt of attempts) {
        if (attempt.delayMs > 0) {
          await sleep(attempt.delayMs);
        }
        try {
          const response = await ai.models.generateContent({
            model: attempt.model,
            contents: { parts },
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema,
              thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
              abortSignal: AbortSignal.timeout(attempt.timeoutMs),
            },
          });
          responseText = cleanJsonResponseText(response.text ?? '{}');
          if (responseText) {
            lastErr = null;
            break;
          }
        } catch (err) {
          lastErr = err;
          if (!isRetryableError(err)) {
            throw err;
          }
        }
      }

      if (lastErr && !responseText) {
        throw lastErr;
      }

      const rawParsed = JSON.parse(responseText || '{}') as Record<string, unknown>;
      const normalized = sanitizeExtractedResult(
        rawParsed,
        resolvedUrl || detectedUrl,
        defaultCurrency,
      );

      const populatedFields: string[] = [];
      if (normalized.title) populatedFields.push('title');
      if (normalized.organizer) populatedFields.push('organizer');
      if (normalized.lastDate) populatedFields.push('lastDate');
      populatedFields.push('fee');
      if (normalized.rewardSummary) populatedFields.push('rewardSummary');
      if (normalized.eventStartDate || normalized.eventEndDate) populatedFields.push('dates');
      if (normalized.location) populatedFields.push('location');

      res.json({
        data: normalized,
        meta: {
          source: scrapeSource,
          resolvedUrl: resolvedUrl || normalized.officialUrl || '',
          populatedFields,
        },
      });
    } catch (error) {
      console.error('Extract opportunity error:', error);
      res.status(500).json({ error: formatReadableError(error) });
    }
  };

  app.post('/api/extract-opportunity', handleExtractOpportunity);
  app.post('/api/auto-fill-link', handleExtractOpportunity);

  app.get('/api/platforms/discover', async (req, res) => {
    const sourceRaw = typeof req.query.source === 'string' ? req.query.source.toLowerCase() : 'all';
    const source: 'all' | 'unstop' | 'devpost' =
      sourceRaw === 'unstop' || sourceRaw === 'devpost' ? sourceRaw : 'all';

    const categoryRaw =
      typeof req.query.category === 'string' ? req.query.category.toLowerCase() : 'hackathons';
    const category: 'hackathons' | 'internships' =
      categoryRaw === 'internships' ? 'internships' : 'hackathons';

    const queryText = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const pageNum = Math.max(1, Math.min(20, parseInt(String(req.query.page || '1'), 10) || 1));

    const headers = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Accept: 'application/json',
    };

    const items: PlatformListing[] = [];
    const warnings: string[] = [];

    const tasks: Array<Promise<void>> = [];

    if (source === 'all' || source === 'unstop') {
      tasks.push(
        (async () => {
          const url = new URL('https://unstop.com/api/public/opportunity/search-result');
          url.searchParams.set('opportunity', category);
          url.searchParams.set('oppstatus', 'open');
          url.searchParams.set('per_page', '12');
          url.searchParams.set('page', String(pageNum));
          if (queryText) url.searchParams.set('searchTerm', queryText);

          const resp = await fetch(url.toString(), {
            headers,
            signal: AbortSignal.timeout(6500),
          });
          if (!resp.ok) {
            throw new Error(`Unstop returned HTTP ${resp.status}`);
          }
          const json = (await resp.json()) as Record<string, any>;
          const rawList = Array.isArray(json?.data?.data) ? json.data.data : [];
          for (const rawItem of rawList) {
            const mapped = mapUnstopListing(
              rawItem,
              category === 'internships' ? 'internship' : 'hackathon',
            );
            if (mapped) items.push(mapped);
          }
        })().catch((err) => {
          warnings.push(`Unstop: ${err instanceof Error ? err.message : 'unavailable'}`);
        }),
      );
    }

    if ((source === 'all' || source === 'devpost') && category !== 'internships') {
      tasks.push(
        (async () => {
          const url = new URL('https://devpost.com/api/hackathons');
          url.searchParams.set('per_page', '12');
          url.searchParams.set('page', String(pageNum));
          url.searchParams.append('status[]', 'open');
          if (queryText) url.searchParams.set('search', queryText);

          const resp = await fetch(url.toString(), {
            headers,
            signal: AbortSignal.timeout(6500),
          });
          if (!resp.ok) {
            throw new Error(`Devpost returned HTTP ${resp.status}`);
          }
          const json = (await resp.json()) as Record<string, any>;
          const rawList = Array.isArray(json?.hackathons) ? json.hackathons : [];
          for (const rawItem of rawList) {
            const mapped = mapDevpostListing(rawItem);
            if (mapped) items.push(mapped);
          }
        })().catch((err) => {
          warnings.push(`Devpost: ${err instanceof Error ? err.message : 'unavailable'}`);
        }),
      );
    }

    await Promise.all(tasks);

    // Interleave results when showing both platforms and sort soonest deadlines first
    items.sort((a, b) => (a.lastDate || '9999-12-31').localeCompare(b.lastDate || '9999-12-31'));

    if (items.length === 0 && warnings.length > 0 && tasks.length === warnings.length) {
      res.status(502).json({
        error: `Could not reach platform listings right now (${warnings.join('; ')}).`,
        items: [],
      });
      return;
    }

    res.json({
      items,
      warnings,
      page: pageNum,
    });
  });

  app.post('/api/ai/scan-resume', async (req, res) => {
    const rawFileData = typeof req.body?.fileData === 'string' ? req.body.fileData.trim() : '';
    const rawMimeType =
      typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : '';
    const rawFileName =
      typeof req.body?.fileName === 'string' ? req.body.fileName.trim().slice(0, 140) : '';
    const rawResumeText =
      typeof req.body?.resumeText === 'string' ? req.body.resumeText.trim() : '';

    if (!rawFileData && rawResumeText.length < 20) {
      res.status(400).json({
        error:
          'Upload a resume file (PDF, DOCX, TXT, or image) or paste your resume text to scan.',
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'Gemini API key is not configured on the server. Check Settings > Secrets.',
      });
      return;
    }

    try {
      const lowerName = rawFileName.toLowerCase();
      let cleanBase64 = rawFileData;
      let detectedMime = rawMimeType;

      const dataUrlMatch = rawFileData.match(/^data:([^;]+);base64,(.+)$/is);
      if (dataUrlMatch) {
        if (!detectedMime) detectedMime = dataUrlMatch[1].trim().toLowerCase();
        cleanBase64 = dataUrlMatch[2].replace(/\s+/g, '');
      } else {
        cleanBase64 = cleanBase64.replace(/\s+/g, '');
      }

      if (!detectedMime) {
        if (lowerName.endsWith('.pdf')) detectedMime = 'application/pdf';
        else if (lowerName.endsWith('.docx')) {
          detectedMime =
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        } else if (lowerName.endsWith('.txt') || lowerName.endsWith('.md')) {
          detectedMime = 'text/plain';
        } else if (lowerName.endsWith('.png')) detectedMime = 'image/png';
        else if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
          detectedMime = 'image/jpeg';
        } else if (lowerName.endsWith('.webp')) detectedMime = 'image/webp';
      }

      const contentParts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];
      let extractedDocText = rawResumeText.slice(0, 24000);

      if (cleanBase64) {
        const buffer = Buffer.from(cleanBase64, 'base64');
        if (buffer.length > 9 * 1024 * 1024) {
          res.status(400).json({
            error:
              'Resume file is too large (max 9 MB). Please upload a smaller PDF, DOCX, or image.',
          });
          return;
        }

        if (
          detectedMime ===
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
          lowerName.endsWith('.docx')
        ) {
          const parsedDoc = await mammoth.extractRawText({ buffer });
          extractedDocText = (parsedDoc.value || '').trim().slice(0, 24000);
          if (extractedDocText.length < 15) {
            res.status(400).json({
              error:
                'Could not read text from this DOCX file. Try exporting it as a PDF or pasting the text.',
            });
            return;
          }
        } else if (
          detectedMime === 'text/plain' ||
          detectedMime === 'text/markdown' ||
          lowerName.endsWith('.txt') ||
          lowerName.endsWith('.md')
        ) {
          extractedDocText = buffer.toString('utf8').trim().slice(0, 24000);
        } else if (
          detectedMime === 'application/pdf' ||
          detectedMime === 'image/png' ||
          detectedMime === 'image/jpeg' ||
          detectedMime === 'image/jpg' ||
          detectedMime === 'image/webp'
        ) {
          const safeMime = detectedMime === 'image/jpg' ? 'image/jpeg' : detectedMime;
          contentParts.push({
            inlineData: {
              mimeType: safeMime,
              data: cleanBase64,
            },
          });
        } else {
          res.status(400).json({
            error:
              'Unsupported resume format. Please upload a PDF, DOCX, TXT, PNG, JPG, or WEBP file.',
          });
          return;
        }
      }

      const promptInstructions = [
        'Analyze this candidate resume carefully and extract their technical skills and domain interests for matching hackathons and internships.',
        'Rules:',
        '- skills: return 4 to 16 concise, normalized technical/professional skill tags actually evidenced in the resume (languages, frameworks, databases, cloud/DevOps tools, AI/ML tools, design tools). Examples: "React", "TypeScript", "Python", "Node.js", "PostgreSQL", "PyTorch", "Docker", "AWS", "Figma". Max 32 chars each, no duplicates, no fluff words.',
        '- interests: return 1 to 5 concise focus/domain/track areas strongly implied by their projects, hackathons, coursework, or summary (e.g., "Full-Stack", "AI / ML", "Data Science", "Cloud / DevOps", "FinTech", "Web3", "Mobile Dev", "UI / UX Design", "Cybersecurity", "Robotics / IoT").',
        '- summary: write 1 crisp sentence (max 140 chars) summarizing the candidate profile (e.g., "Full-stack & AI developer experienced in React, Python, and cloud APIs.").',
        '- Never invent skills not supported by the resume.',
        extractedDocText ? `\n--- RESUME TEXT ---\n${extractedDocText}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      contentParts.push({ text: promptInstructions });

      const resumeSchema = {
        type: Type.OBJECT,
        properties: {
          skills: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Technical and professional skills extracted from the resume.',
          },
          interests: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Domain or role interests inferred from projects and experience.',
          },
          summary: {
            type: Type.STRING,
            description: 'One-sentence candidate capability summary.',
          },
        },
        required: ['skills', 'interests', 'summary'],
      };

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const scanAttempts = [
        {
          model: 'gemini-4-hydrogen',
          thinkingLevel: ThinkingLevel.LOW,
          delayMs: 0,
          timeoutMs: 14000,
        },
        {
          model: 'gemini-3.1-flash-lite',
          thinkingLevel: ThinkingLevel.MINIMAL,
          delayMs: 250,
          timeoutMs: 14000,
        },
      ];

      let rawJson = '';
      let lastErr: unknown = null;
      for (const attempt of scanAttempts) {
        if (attempt.delayMs > 0) await sleep(attempt.delayMs);
        try {
          const resp = await ai.models.generateContent({
            model: attempt.model,
            contents: { parts: contentParts },
            config: {
              systemInstruction:
                'You are an accurate technical resume parser. Extract clean, concise skill tags and career domain interests strictly from the provided resume.',
              responseMimeType: 'application/json',
              responseSchema: resumeSchema,
              thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
              abortSignal: AbortSignal.timeout(attempt.timeoutMs),
            },
          });
          rawJson = cleanJsonResponseText(resp.text ?? '{}');
          if (rawJson) {
            lastErr = null;
            break;
          }
        } catch (err) {
          lastErr = err;
          if (!isRetryableError(err)) throw err;
        }
      }

      if (lastErr && !rawJson) {
        throw lastErr;
      }

      const parsed = JSON.parse(rawJson || '{}') as {
        skills?: unknown[];
        interests?: unknown[];
        summary?: unknown;
      };

      const normalizeTags = (arr: unknown, maxCount: number): string[] => {
        if (!Array.isArray(arr)) return [];
        const seen = new Set<string>();
        const out: string[] = [];
        for (const item of arr) {
          if (typeof item !== 'string') continue;
          const clean = item.trim().replace(/\s+/g, ' ').slice(0, 36);
          if (!clean) continue;
          const key = clean.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          out.push(clean);
          if (out.length >= maxCount) break;
        }
        return out;
      };

      const extractedSkills = normalizeTags(parsed.skills, 16);
      const extractedInterests = normalizeTags(parsed.interests, 6);
      const summary =
        typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 180) : '';

      if (extractedSkills.length === 0 && extractedInterests.length === 0) {
        res.status(422).json({
          error:
            'No clear skills could be detected from this resume. Try uploading a clearer PDF/image or pasting the text directly.',
        });
        return;
      }

      res.json({
        skills: extractedSkills,
        interests: extractedInterests,
        summary,
        fileName: rawFileName || 'Resume text',
      });
    } catch (error) {
      console.error('Resume scan error:', error);
      res.status(500).json({ error: formatReadableError(error) });
    }
  });

  app.post('/api/ai/skill-match', async (req, res) => {
    const rawSkills = Array.isArray(req.body?.skills) ? req.body.skills : [];
    const skills: string[] = rawSkills
      .map((s: unknown) => (typeof s === 'string' ? s.trim().slice(0, 50) : ''))
      .filter((s: string) => s.length > 0)
      .slice(0, 16);

    const rawInterests = Array.isArray(req.body?.interests) ? req.body.interests : [];
    const interests: string[] = rawInterests
      .map((s: unknown) => (typeof s === 'string' ? s.trim().slice(0, 50) : ''))
      .filter((s: string) => s.length > 0)
      .slice(0, 8);

    const combinedKeywords = [
      ...skills,
      ...interests.filter((i) => !skills.some((s) => s.toLowerCase() === i.toLowerCase())),
    ];

    const focusRaw = typeof req.body?.focus === 'string' ? req.body.focus.toLowerCase() : 'all';
    const focus: 'all' | 'hackathon' | 'internship' =
      focusRaw === 'hackathon' || focusRaw === 'internship' ? focusRaw : 'all';

    const modePrefRaw =
      typeof req.body?.modePreference === 'string' ? req.body.modePreference.toLowerCase() : 'any';
    const modePreference: 'any' | 'online' | 'in-person' =
      modePrefRaw === 'online' || modePrefRaw === 'in-person' ? modePrefRaw : 'any';

    const defaultCurrency: 'INR' | 'USD' | 'EUR' | 'GBP' | 'SGD' =
      typeof req.body?.defaultCurrency === 'string' &&
      ['INR', 'USD', 'EUR', 'GBP', 'SGD'].includes(req.body.defaultCurrency)
        ? req.body.defaultCurrency
        : 'INR';

    const extraContext =
      typeof req.body?.extraContext === 'string' ? req.body.extraContext.trim().slice(0, 240) : '';

    if (combinedKeywords.length === 0) {
      res.status(400).json({
        error:
          'Scan a resume or add at least one skill or interest (for example, React, Python, or AI / ML) to search for matches.',
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'Gemini API key is not configured on the server. Check Settings > Secrets.',
      });
      return;
    }

    try {
      const headers = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'application/json',
      };

      const topSkillQuery = combinedKeywords.slice(0, 2).join(' ');
      const feedCandidates: PlatformListing[] = [];
      const warnings: string[] = [];

      const fetchUnstop = async (category: 'hackathons' | 'internships', q?: string) => {
        const url = new URL('https://unstop.com/api/public/opportunity/search-result');
        url.searchParams.set('opportunity', category);
        url.searchParams.set('oppstatus', 'open');
        url.searchParams.set('per_page', '12');
        url.searchParams.set('page', '1');
        if (q) url.searchParams.set('searchTerm', q);

        const resp = await fetch(url.toString(), {
          headers,
          signal: AbortSignal.timeout(6000),
        });
        if (!resp.ok) throw new Error(`Unstop ${category} HTTP ${resp.status}`);
        const json = (await resp.json()) as Record<string, any>;
        const rawList = Array.isArray(json?.data?.data) ? json.data.data : [];
        for (const rawItem of rawList) {
          const mapped = mapUnstopListing(
            rawItem,
            category === 'internships' ? 'internship' : 'hackathon',
          );
          if (mapped) feedCandidates.push(mapped);
        }
      };

      const fetchDevpost = async (q?: string) => {
        const url = new URL('https://devpost.com/api/hackathons');
        url.searchParams.set('per_page', '12');
        url.searchParams.set('page', '1');
        url.searchParams.append('status[]', 'open');
        if (q) url.searchParams.set('search', q);

        const resp = await fetch(url.toString(), {
          headers,
          signal: AbortSignal.timeout(6000),
        });
        if (!resp.ok) throw new Error(`Devpost HTTP ${resp.status}`);
        const json = (await resp.json()) as Record<string, any>;
        const rawList = Array.isArray(json?.hackathons) ? json.hackathons : [];
        for (const rawItem of rawList) {
          const mapped = mapDevpostListing(rawItem);
          if (mapped) feedCandidates.push(mapped);
        }
      };

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const todayIso = new Date().toISOString().slice(0, 10);
      const focusPromptLabel =
        focus === 'hackathon'
          ? 'hackathons'
          : focus === 'internship'
            ? 'internships'
            : 'both hackathons and internships';
      const modePromptLabel =
        modePreference === 'online'
          ? 'online or remote'
          : modePreference === 'in-person'
            ? 'in-person or hybrid'
            : 'online, hybrid, or in-person';

      const searchTask = ai.models
        .generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Today is ${todayIso}. Search for currently open and upcoming ${focusPromptLabel} (${modePromptLabel}) on Devpost, Unstop, Devfolio, MLH, HackerEarth, Internshala, Wellfound, or official company career pages that strongly match these candidate skills: ${skills.join(', ') || 'General engineering'}.${interests.length > 0 ? ` Candidate target interests/domains: ${interests.join(', ')}.` : ''}${extraContext ? ` Extra preference: ${extraContext}.` : ''} For each active opportunity you find, list: exact title, type (hackathon or internship), organizer/company, registration or application deadline (YYYY-MM-DD if known), start/end dates, fee (free or amount + currency), prize/stipend, mode, location, required skills/tracks, and the direct official URL.`,
          config: {
            tools: [{ googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            abortSignal: AbortSignal.timeout(11000),
          },
        })
        .catch((err) => {
          warnings.push(`Web search: ${err instanceof Error ? err.message : 'unavailable'}`);
          return null;
        });

      const feedTasks: Array<Promise<void>> = [];
      if (focus !== 'internship') {
        feedTasks.push(
          fetchUnstop('hackathons').catch((e) => {
            warnings.push(e instanceof Error ? e.message : 'Unstop hackathons unavailable');
          }),
          fetchUnstop('hackathons', topSkillQuery).catch(() => undefined),
          fetchDevpost().catch((e) => {
            warnings.push(e instanceof Error ? e.message : 'Devpost unavailable');
          }),
          fetchDevpost(combinedKeywords[0]).catch(() => undefined),
        );
      }
      if (focus !== 'hackathon') {
        feedTasks.push(
          fetchUnstop('internships').catch((e) => {
            warnings.push(e instanceof Error ? e.message : 'Unstop internships unavailable');
          }),
          fetchUnstop('internships', topSkillQuery).catch(() => undefined),
        );
      }

      const [searchResult] = await Promise.all([searchTask, ...feedTasks]);

      // Deduplicate feed candidates by normalized URL
      const seenUrls = new Set<string>();
      const uniqueFeed: PlatformListing[] = [];
      for (const item of feedCandidates) {
        const key = item.officialUrl.toLowerCase().replace(/\/+$/, '');
        if (!key || seenUrls.has(key)) continue;
        seenUrls.add(key);
        uniqueFeed.push(item);
      }

      const groundingChunks =
        searchResult?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const groundedLinks = groundingChunks
        .map((c: any) =>
          c?.web?.uri
            ? `- ${String(c.web.title || 'Listing').trim()}: ${String(c.web.uri).trim()}`
            : '',
        )
        .filter(Boolean)
        .slice(0, 20);

      const webSummaryText = (searchResult?.text ?? '').trim().slice(0, 9000);

      if (uniqueFeed.length === 0 && !webSummaryText) {
        res.status(502).json({
          error:
            warnings.length > 0
              ? `Could not fetch live opportunities right now (${warnings.join('; ')}).`
              : 'No live opportunities could be retrieved. Please try again.',
        });
        return;
      }

      const compactCandidates = uniqueFeed.slice(0, 36).map((c) => ({
        platform: c.platform,
        title: c.title,
        type: c.type,
        organizer: c.organizer,
        lastDate: c.lastDate,
        eventStartDate: c.eventStartDate,
        eventEndDate: c.eventEndDate,
        isFree: c.isFree,
        feeAmount: c.feeAmount,
        currency: c.currency,
        feePerMember: c.feePerMember,
        rewardSummary: c.rewardSummary,
        mode: c.mode,
        location: c.location,
        officialUrl: c.officialUrl,
        teamSizeMin: c.teamSizeMin,
        teamSizeMax: c.teamSizeMax,
        tracks: c.tracks,
      }));

      const rankingPrompt = [
        `Today's date is ${todayIso}.`,
        skills.length > 0 ? `Candidate skills: ${skills.join(', ')}.` : '',
        interests.length > 0 ? `Candidate interests & target domains: ${interests.join(', ')}.` : '',
        `Requested focus: ${focus}. Mode preference: ${modePreference}. Default currency: ${defaultCurrency}.`,
        extraContext ? `Candidate note: ${extraContext}` : '',
        'Task: Analyze the live open listings and grounded web search results below, and return the best 8 to 12 currently open opportunities matched to the candidate skills and interests.',
        'Strict Rules:',
        '- Only include opportunities that genuinely match or strongly complement the candidate skills and interests.',
        '- If focus is "all", include BOTH hackathons and internships when available in the sources.',
        '- If focus is "hackathon", return ONLY type "hackathon". If "internship", return ONLY type "internship".',
        '- NEVER invent or guess URLs. Copy officialUrl strictly from the live platform listings or grounded web search results/links below.',
        '- Compute matchScore (1 to 100) honestly based on overlap between the candidate skills/interests and the event tracks/role requirements.',
        '- matchedSkills: list 1 to 5 specific matching skills/technologies/domains.',
        '- matchReason: write 1 clear, specific sentence explaining why this opportunity fits the user skills and interests.',
        '- Format dates strictly as YYYY-MM-DD (or "" if unknown).',
        '',
        compactCandidates.length > 0
          ? `--- LIVE PLATFORM FEED (${compactCandidates.length} listings) ---\n${JSON.stringify(compactCandidates)}`
          : '',
        webSummaryText ? `\n--- WEB SEARCH FINDINGS ---\n${webSummaryText}` : '',
        groundedLinks.length > 0
          ? `\n--- VERIFIED GROUNDING URLS ---\n${groundedLinks.join('\n')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n');

      const matchSchema = {
        type: Type.OBJECT,
        properties: {
          matches: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                type: { type: Type.STRING, description: '"hackathon" or "internship"' },
                organizer: { type: Type.STRING },
                sourcePlatform: { type: Type.STRING },
                lastDate: { type: Type.STRING, description: 'YYYY-MM-DD or ""' },
                eventStartDate: { type: Type.STRING, description: 'YYYY-MM-DD or ""' },
                eventEndDate: { type: Type.STRING, description: 'YYYY-MM-DD or ""' },
                isFree: { type: Type.BOOLEAN },
                feeAmount: { type: Type.NUMBER },
                currency: { type: Type.STRING },
                feePerMember: { type: Type.BOOLEAN },
                rewardSummary: { type: Type.STRING },
                mode: { type: Type.STRING, description: '"online", "in-person", or "hybrid"' },
                location: { type: Type.STRING },
                officialUrl: { type: Type.STRING },
                teamSizeMin: { type: Type.INTEGER },
                teamSizeMax: { type: Type.INTEGER },
                tracks: { type: Type.STRING },
                notes: { type: Type.STRING },
                matchScore: { type: Type.INTEGER },
                matchedSkills: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                matchReason: { type: Type.STRING },
              },
              required: [
                'title',
                'type',
                'organizer',
                'sourcePlatform',
                'lastDate',
                'eventStartDate',
                'eventEndDate',
                'isFree',
                'feeAmount',
                'currency',
                'feePerMember',
                'rewardSummary',
                'mode',
                'location',
                'officialUrl',
                'teamSizeMin',
                'teamSizeMax',
                'tracks',
                'notes',
                'matchScore',
                'matchedSkills',
                'matchReason',
              ],
            },
          },
        },
        required: ['matches'],
      };

      const rankAttempts = [
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 0, timeoutMs: 11000 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 250, timeoutMs: 12000 },
      ];

      let rankedRaw = '';
      let rankErr: unknown = null;
      for (const attempt of rankAttempts) {
        if (attempt.delayMs > 0) await sleep(attempt.delayMs);
        try {
          const rankedRes = await ai.models.generateContent({
            model: attempt.model,
            contents: rankingPrompt,
            config: {
              systemInstruction:
                'You are an intelligent career and hackathon scout. Match live open hackathons and internships to candidate skills with accurate structured fields and zero fabricated URLs.',
              responseMimeType: 'application/json',
              responseSchema: matchSchema,
              thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
              abortSignal: AbortSignal.timeout(attempt.timeoutMs),
            },
          });
          rankedRaw = cleanJsonResponseText(rankedRes.text ?? '{}');
          if (rankedRaw) {
            rankErr = null;
            break;
          }
        } catch (err) {
          rankErr = err;
          if (!isRetryableError(err)) throw err;
        }
      }

      if (rankErr && !rankedRaw) {
        throw rankErr;
      }

      const parsedJson = JSON.parse(rankedRaw || '{}') as { matches?: Array<Record<string, unknown>> };
      const rawMatches = Array.isArray(parsedJson?.matches) ? parsedJson.matches : [];

      const dedupeMatchUrls = new Set<string>();
      const sanitizedMatches = rawMatches
        .map((m, idx) => {
          const cleanOpp = sanitizeExtractedResult(m, null, defaultCurrency);
          const validUrl = normalizeUrlCandidate(String(m.officialUrl || cleanOpp.officialUrl || ''));
          if (!cleanOpp.title || !validUrl) return null;
          const urlKey = validUrl.toLowerCase().replace(/\/+$/, '');
          if (dedupeMatchUrls.has(urlKey)) return null;
          dedupeMatchUrls.add(urlKey);

          if (focus !== 'all' && cleanOpp.type !== focus) return null;
          if (modePreference === 'online' && cleanOpp.mode !== 'online') return null;
          if (modePreference === 'in-person' && cleanOpp.mode === 'online') return null;

          const scoreRaw = typeof m.matchScore === 'number' ? Math.round(m.matchScore) : 75;
          const matchScore = Math.max(40, Math.min(99, scoreRaw));
          const matchedSkills = Array.isArray(m.matchedSkills)
            ? m.matchedSkills
                .map((s) => (typeof s === 'string' ? s.trim().slice(0, 40) : ''))
                .filter(Boolean)
                .slice(0, 5)
            : [];
          const matchReason =
            typeof m.matchReason === 'string' && m.matchReason.trim()
              ? m.matchReason.trim().slice(0, 240)
              : `Aligned with ${matchedSkills.join(', ') || combinedKeywords.slice(0, 2).join(', ')}.`;
          const sourcePlatform =
            typeof m.sourcePlatform === 'string' && m.sourcePlatform.trim()
              ? m.sourcePlatform.trim().slice(0, 40)
              : validUrl.includes('devpost')
                ? 'Devpost'
                : validUrl.includes('unstop')
                  ? 'Unstop'
                  : 'Web Search';

          return {
            id: `match-${idx}-${Buffer.from(urlKey).toString('base64').slice(0, 10)}`,
            ...cleanOpp,
            officialUrl: validUrl,
            sourcePlatform,
            matchScore,
            matchedSkills,
            matchReason,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => b.matchScore - a.matchScore);

      res.json({
        matches: sanitizedMatches,
        stats: {
          scannedFeedCount: uniqueFeed.length,
          groundedLinksCount: groundedLinks.length,
        },
        warnings,
      });
    } catch (error) {
      console.error('AI skill match error:', error);
      res.status(500).json({ error: formatReadableError(error) });
    }
  });

  // Public GitHub repository commit importer for Development Logbook drafts (read-only, no auto-persistence)
  app.post('/api/github/commits', async (req, res) => {
    const rawRepoInput =
      typeof req.body?.repoUrl === 'string' ? req.body.repoUrl.trim().slice(0, 300) : '';
    const branchRaw =
      typeof req.body?.branch === 'string' ? req.body.branch.trim().slice(0, 80) : '';
    const sinceRaw = typeof req.body?.since === 'string' ? req.body.since.trim() : '';
    const untilRaw = typeof req.body?.until === 'string' ? req.body.until.trim() : '';
    const perPageRaw = Number(req.body?.perPage);
    const perPage = Number.isFinite(perPageRaw)
      ? Math.max(5, Math.min(50, Math.round(perPageRaw)))
      : 30;

    if (!rawRepoInput) {
      res.status(400).json({
        error: 'Enter a public GitHub repository URL or owner/repo (e.g. vercel/next.js).',
      });
      return;
    }

    let owner = '';
    let repo = '';

    const slugMatch = rawRepoInput.match(/^([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+?)(?:\.git)?\/?$/);
    if (slugMatch) {
      owner = slugMatch[1];
      repo = slugMatch[2];
    } else {
      try {
        const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawRepoInput)
          ? rawRepoInput
          : `https://${rawRepoInput}`;
        const parsed = new URL(withScheme);
        const host = parsed.hostname.toLowerCase();
        if (host !== 'github.com' && host !== 'www.github.com') {
          res.status(400).json({
            error: 'Only public github.com repository URLs are supported.',
          });
          return;
        }
        const segments = parsed.pathname.split('/').filter(Boolean);
        if (segments.length < 2) {
          res.status(400).json({
            error: 'Enter a full GitHub repository URL such as https://github.com/owner/repo.',
          });
          return;
        }
        owner = segments[0];
        repo = segments[1].replace(/\.git$/i, '');
      } catch {
        res.status(400).json({
          error: 'Invalid GitHub repository format. Use https://github.com/owner/repo or owner/repo.',
        });
        return;
      }
    }

    const safeSegment = /^[a-zA-Z0-9._-]+$/;
    if (
      !safeSegment.test(owner) ||
      !safeSegment.test(repo) ||
      owner === '.' ||
      owner === '..' ||
      repo === '.' ||
      repo === '..'
    ) {
      res.status(400).json({ error: 'Invalid GitHub owner or repository name.' });
      return;
    }

    if (branchRaw && (!/^[a-zA-Z0-9._/-]{1,80}$/.test(branchRaw) || branchRaw.includes('..'))) {
      res.status(400).json({ error: 'Invalid branch name.' });
      return;
    }

    const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (sinceRaw && !isoDateRegex.test(sinceRaw)) {
      res.status(400).json({ error: 'Since date must be YYYY-MM-DD.' });
      return;
    }
    if (untilRaw && !isoDateRegex.test(untilRaw)) {
      res.status(400).json({ error: 'Until date must be YYYY-MM-DD.' });
      return;
    }

    const apiParams = new URLSearchParams({ per_page: String(perPage) });
    if (branchRaw) apiParams.set('sha', branchRaw);
    if (sinceRaw) apiParams.set('since', `${sinceRaw}T00:00:00Z`);
    if (untilRaw) apiParams.set('until', `${untilRaw}T23:59:59Z`);

    const githubApiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?${apiParams.toString()}`;

    try {
      const ghRes = await fetch(githubApiUrl, {
        signal: AbortSignal.timeout(8500),
        headers: {
          'User-Agent': 'CrewTrack-One-Logbook',
          Accept: 'application/vnd.github+json',
        },
      });

      if (ghRes.status === 404) {
        res.status(404).json({
          error: `Repository "${owner}/${repo}" was not found or is private. Only public repositories can be imported.`,
        });
        return;
      }
      if (ghRes.status === 403 || ghRes.status === 429) {
        res.status(429).json({
          error: 'GitHub public API rate limit reached temporarily. Please wait a minute and retry.',
        });
        return;
      }
      if (!ghRes.ok) {
        res.status(502).json({
          error: `GitHub returned HTTP ${ghRes.status} while reading commit history.`,
        });
        return;
      }

      const rawList = (await ghRes.json()) as Array<Record<string, any>>;
      if (!Array.isArray(rawList) || rawList.length === 0) {
        res.json({
          repo: `${owner}/${repo}`,
          branch: branchRaw || 'default',
          commits: [],
        });
        return;
      }

      const commits = rawList
        .map((item) => {
          const sha = typeof item?.sha === 'string' ? item.sha : '';
          const rawMsg = typeof item?.commit?.message === 'string' ? item.commit.message.trim() : '';
          const rawDate =
            typeof item?.commit?.author?.date === 'string'
              ? item.commit.author.date
              : typeof item?.commit?.committer?.date === 'string'
                ? item.commit.committer.date
                : '';
          const isoDate = normalizeIsoDate(rawDate);
          if (!sha || !rawMsg || !isoDate) return null;

          const lines = rawMsg.split(/\r?\n/).map((l: string) => l.trim());
          const headline = (lines[0] || '').slice(0, 140);
          const details = lines.slice(1).filter(Boolean).join('\n').slice(0, 400);
          const authorName = String(
            item?.commit?.author?.name || item?.author?.login || 'Contributor',
          )
            .trim()
            .slice(0, 80);
          const htmlUrl =
            typeof item?.html_url === 'string' && item.html_url.startsWith('https://github.com/')
              ? item.html_url
              : `https://github.com/${owner}/${repo}/commit/${sha}`;

          return {
            sha,
            shortSha: sha.slice(0, 7),
            date: isoDate,
            timestamp: rawDate,
            headline,
            details,
            authorName,
            htmlUrl,
          };
        })
        .filter((c): c is NonNullable<typeof c> => c !== null);

      res.json({
        repo: `${owner}/${repo}`,
        branch: branchRaw || 'default',
        commits,
      });
    } catch (error) {
      console.error('GitHub commit import error:', error);
      res.status(502).json({
        error: 'Unable to reach GitHub right now. Check your repository URL and try again.',
      });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CrewTrack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
