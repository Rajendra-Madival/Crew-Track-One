import type { PageFlipDocument } from '../components/PageFlip';

export interface VersionHistoryEntry {
  id: string;
  version?: string;
  summary: string;
  author: string;
  dateLabel: string;
  category: 'Planning' | 'Core' | 'UI/UX' | 'Feature' | 'Integration';
  details: string[];
}

export const VERSION_HISTORY_ENTRIES: VersionHistoryEntry[] = [
  {
    id: 'v2.6',
    version: 'v2.6',
    summary: 'Unified ChangeLogs & Docs with clean Version History timeline',
    author: 'CrewTrack Team',
    dateLabel: 'Nov 29, 2026',
    category: 'UI/UX',
    details: [
      'Replaced cluttered release cards with a crisp vertical Version History timeline featuring major release tags and intermediate update markers.',
      'Connected the /changelog workspace view directly into App navigation, Account menu, and Command Palette.',
      'Updated the interactive Page-Flip documentation reader to cover all current CrewTrack One workflows.',
    ],
  },
  {
    id: 'ux-laws-pass',
    summary: 'Applied 5 core UX laws: ⌘K palette, Escape dismissal, sticky footers & coral CTA focus',
    author: 'CrewTrack Team',
    dateLabel: 'Nov 29, 2026',
    category: 'UI/UX',
    details: [
      'Added global ⌘K / / Command Palette for instant navigation across views, actions, and tracked events.',
      'Consolidated top-bar utilities into an Account & Team menu and collapsed secondary filters behind More Filters.',
      'Upgraded primary interactive controls to 44px+ touch targets with a focused #F25C2A focal action per screen.',
    ],
  },
  {
    id: 'v2.5',
    version: 'v2.5',
    summary: 'Launched Development Logbook with GitHub commit draft importer',
    author: 'CrewTrack Team',
    dateLabel: 'Nov 29, 2026',
    category: 'Feature',
    details: [
      'Built chronological day-by-day Development Logbook organized by development day, phase, and expandable features.',
      'Added public GitHub repository commit importer to turn real commit history into editable draft day entries.',
      'Enabled external image links and compressed local screenshot uploads with lightbox preview.',
    ],
  },
  {
    id: 'tracky-tour',
    summary: 'Added Tracky mascot guided tour & landing hero logo-flight animation',
    author: 'CrewTrack Team',
    dateLabel: 'Nov 28, 2026',
    category: 'UI/UX',
    details: [
      'Implemented smooth hero logo-flight animation from the navbar into the hero focal badge with reduced-motion support.',
      'Built Tracky, an animated 2D cat onboarding guide that moves across workspace features with Next, Back, Skip, and Finish controls.',
    ],
  },
  {
    id: 'v2.4',
    version: 'v2.4',
    summary: 'Integrated Kokonut UI Page-Flip Docs & Linear-inspired design polish',
    author: 'CrewTrack Team',
    dateLabel: 'Nov 28, 2026',
    category: 'UI/UX',
    details: [
      'Integrated the interactive <PageFlip /> documentation reader with spring physics and keyboard controls.',
      'Calibrated warm neutral #F5F5F4 canvas, #FFFFFF card surfaces, and tabular monospace dates and metrics.',
      'Introduced the real-time Team Activity Log tracking opportunity changes, quick notes, and payment settlements.',
    ],
  },
  {
    id: 'v2.3',
    version: 'v2.3',
    summary: 'AI Resume Skill Matcher, live Unstop/Devpost importer & multi-currency fee splits',
    author: 'CrewTrack Team',
    dateLabel: 'Nov 28, 2026',
    category: 'Feature',
    details: [
      'Added resume parsing and live AI Skill Match scoring to recommend relevant hackathons and internships.',
      'Built live Unstop and Devpost opportunity discovery with one-click quick import or prefilled editing.',
      'Implemented automatic multi-currency fee splitting across INR, USD, EUR, GBP, and SGD.',
    ],
  },
  {
    id: 'v2.0',
    version: 'v2.0',
    summary: 'Real-time Firebase Firestore sync & multi-team invite workspaces',
    author: 'CrewTrack Team',
    dateLabel: 'Nov 20, 2026',
    category: 'Core',
    details: [
      'Migrated shared team ledgers, members, quick notes, resources, and notifications to real-time Firestore.',
      'Added Google sign-in and multi-workspace team switching using shareable CREW invite codes.',
    ],
  },
  {
    id: 'v1.0',
    version: 'v1.0',
    summary: 'CrewTrack One initial workspace, Kanban pipeline & ledger release',
    author: 'CrewTrack Team',
    dateLabel: 'Nov 10, 2026',
    category: 'Core',
    details: [
      'Shipped the core SPA built on React, Vite, TypeScript, and Tailwind CSS.',
      'Launched Table, Cards, and Calendar deadline views alongside urgent deadline alerts.',
    ],
  },
  {
    id: 'v0.1',
    version: 'v0.1',
    summary: 'Day 1 architectural blueprint & core team ledger schema',
    author: 'CrewTrack Team',
    dateLabel: 'Nov 1, 2026',
    category: 'Planning',
    details: [
      'Defined the core squad workflow for tracking hackathons, internships, entry fees, and shared submission links.',
      'Established initial data models for teams, opportunities, fee participants, resources, and notes.',
    ],
  },
];

export const DOCUMENTATION_PAGES: PageFlipDocument[] = [
  {
    id: 'overview',
    title: 'CrewTrack One Workspace',
    subtitle: 'One shared ledger for hackathons, internships, and squad coordination',
    badge: 'Workspace Guide',
    dateAdded: 'Nov 29, 2026',
    version: 'v2.6',
    content: [
      'Create a team workspace or join an existing squad using a CREW invite code so every member sees live updates across devices.',
      'Switch seamlessly between Table, Cards, and Calendar views to monitor deadlines, application stages, and official links.',
      'Use Overview to inspect team metrics, active deadlines, pinned Quick Notes, and the real-time Team Activity Log.',
    ],
  },
  {
    id: 'discovery',
    title: 'Live Import & AI Skill Match',
    subtitle: 'Find and track relevant hackathons and internships faster',
    badge: 'Discovery & AI',
    dateAdded: 'Nov 29, 2026',
    version: 'v2.3+',
    content: [
      'Open Import in the Opportunities header to browse live Unstop and Devpost listings and add them in one click.',
      'Upload or paste your skills in AI Skill Match to rank opportunities tailored to your squad’s technical stack.',
      'Paste any event URL or poster image inside Add Opportunity to auto-fill dates, organizer details, and team size limits.',
    ],
  },
  {
    id: 'payments',
    title: 'Multi-Currency Fee Splitting',
    subtitle: 'Fair cost sharing and clear settlement status per event',
    badge: 'Payments',
    dateAdded: 'Nov 29, 2026',
    version: 'v2.3+',
    content: [
      'Log entry fees per team or per member in INR, USD, EUR, GBP, or SGD and assign participants directly on each event.',
      'CrewTrack One calculates individual shares automatically and updates totals across the Payments Monitor.',
      'Mark teammate shares as Paid in one click and settle pending balances without spreadsheets.',
    ],
  },
  {
    id: 'shortcuts',
    title: 'Command Palette, Logbook & History',
    subtitle: 'Keyboard shortcuts, engineering journal, and release notes',
    badge: 'Productivity',
    dateAdded: 'Nov 29, 2026',
    version: 'v2.6',
    content: [
      'Press ⌘K (or /) anywhere in the workspace to open the Command Palette and jump to any section, action, or event.',
      'Press Escape to close any open modal, slide-over drawer, notification panel, or dropdown immediately.',
      'Record chronological build milestones in Development Logbook or import drafts directly from a public GitHub repository.',
    ],
  },
];
