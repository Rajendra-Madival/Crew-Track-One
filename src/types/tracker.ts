export type OpportunityType = 'hackathon' | 'internship';

export type OpportunityStatus =
  | 'researching'
  | 'registered'
  | 'submitted'
  | 'shortlisted'
  | 'selected'
  | 'archived';

export type ParticipationMode = 'online' | 'in-person' | 'hybrid';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'SGD';

export type PaymentStatus = 'paid' | 'pending' | 'waived';

export interface OpportunityParticipant {
  uid: string;
  name: string;
  role: string;
  feeShare: number;
  paymentStatus: PaymentStatus;
}

export interface Opportunity {
  id: string;
  teamId: string;
  title: string;
  type: OpportunityType;
  organizer: string;
  status: OpportunityStatus;
  lastDate: string;
  eventStartDate: string;
  eventEndDate: string;
  isFree: boolean;
  feeAmount: number;
  currency: CurrencyCode;
  feePerMember: boolean;
  rewardSummary: string;
  mode: ParticipationMode;
  location: string;
  officialUrl: string;
  submissionUrl: string;
  teamSizeMin: number;
  teamSizeMax: number;
  tracks: string;
  notes: string;
  participants: OpportunityParticipant[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OpportunityInput {
  title: string;
  type: OpportunityType;
  organizer: string;
  status: OpportunityStatus;
  lastDate: string;
  eventStartDate: string;
  eventEndDate: string;
  isFree: boolean;
  feeAmount: number;
  currency: CurrencyCode;
  feePerMember: boolean;
  rewardSummary: string;
  mode: ParticipationMode;
  location: string;
  officialUrl: string;
  submissionUrl: string;
  teamSizeMin: number;
  teamSizeMax: number;
  tracks: string;
  notes: string;
  participants: OpportunityParticipant[];
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  activeTeamId: string;
  teamIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamWorkspace {
  id: string;
  name: string;
  currency: CurrencyCode;
  inviteCode: string;
  ownerId: string;
  memberCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamMember {
  uid: string;
  teamId: string;
  displayName: string;
  photoURL: string;
  specialty: string;
  role: 'admin' | 'member';
  joinedViaCode: string;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export type UrgencyLevel = 'overdue' | 'critical' | 'soon' | 'upcoming' | 'none';

export interface DeadlineInfo {
  daysLeft: number | null;
  label: string;
  formattedDate: string;
  urgency: UrgencyLevel;
}

export interface FeeSummary {
  totalTeamFee: number;
  perMemberSuggested: number;
  paidAmount: number;
  pendingAmount: number;
  waivedAmount: number;
  paidCount: number;
  pendingCount: number;
  waivedCount: number;
}

export type SidebarTab =
  | 'dashboard'
  | 'overview'
  | 'hackathons'
  | 'internships'
  | 'payments'
  | 'urgent'
  | 'resources'
  | 'logbook'
  | 'matches'
  | 'team'
  | 'changelog';

export type LogbookCategory =
  | 'New Feature'
  | 'Enhancement'
  | 'Bug Fix'
  | 'UI/UX'
  | 'Backend'
  | 'Database'
  | 'Deployment'
  | 'Research'
  | 'Technical Decision';

export const LOGBOOK_CATEGORIES: readonly LogbookCategory[] = [
  'New Feature',
  'Enhancement',
  'Bug Fix',
  'UI/UX',
  'Backend',
  'Database',
  'Deployment',
  'Research',
  'Technical Decision',
] as const;

export type LogbookStatus = 'completed' | 'in_progress' | 'planned';

export const LOGBOOK_STATUS_LABELS: Record<LogbookStatus, string> = {
  completed: 'Completed',
  in_progress: 'In Progress',
  planned: 'Planned',
};

export type LogbookSourceType = 'manual' | 'github_draft';

export interface LogbookFeatureItem {
  id: string;
  title: string;
  category: LogbookCategory;
  status: LogbookStatus;
  changes: string;
  technologies: string;
  bugsFixed: string;
  notes: string;
}

export interface LogbookAttachment {
  id: string;
  label: string;
  url: string;
  kind: 'url' | 'upload';
}

export interface LogbookEntry {
  id: string;
  teamId: string;
  dayNumber: number;
  date: string;
  phase: string;
  title: string;
  summary: string;
  status: LogbookStatus;
  sourceType: LogbookSourceType;
  sourceRef: string;
  notes: string;
  features: LogbookFeatureItem[];
  attachments: LogbookAttachment[];
  authorUid: string;
  authorName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LogbookEntryInput {
  dayNumber: number;
  date: string;
  phase: string;
  title: string;
  summary: string;
  status: LogbookStatus;
  sourceType: LogbookSourceType;
  sourceRef: string;
  notes: string;
  features: LogbookFeatureItem[];
  attachments: LogbookAttachment[];
}

export const LOGBOOK_PHASE_SUGGESTIONS = [
  'Project Initialization',
  'Foundation & Auth',
  'Core Features',
  'API & Database',
  'UI/UX Enhancements',
  'Testing & Bug Fixes',
  'Deployment & Polish',
];

export type ResourceCategory =
  | 'prep'
  | 'template'
  | 'boilerplate'
  | 'design'
  | 'docs'
  | 'other';

export interface TeamResource {
  id: string;
  teamId: string;
  title: string;
  url: string;
  category: ResourceCategory;
  description: string;
  tags: string;
  pinned: boolean;
  addedByUid: string;
  addedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamResourceInput {
  title: string;
  url: string;
  category: ResourceCategory;
  description: string;
  tags: string;
  pinned: boolean;
}

export const RESOURCE_CATEGORY_LABELS: Record<ResourceCategory, string> = {
  prep: 'Prep Guides',
  template: 'Pitch & Templates',
  boilerplate: 'Boilerplate Code',
  design: 'UI & Design Kits',
  docs: 'Docs & APIs',
  other: 'Other Links',
};

export type ActivityType =
  | 'opportunity_added'
  | 'opportunity_updated'
  | 'opportunity_deleted'
  | 'status_changed'
  | 'payment_updated'
  | 'resource_added'
  | 'resource_updated'
  | 'resource_deleted'
  | 'note_added'
  | 'note_updated'
  | 'note_deleted'
  | 'logbook_added'
  | 'logbook_updated'
  | 'logbook_deleted';

export type ActivityTargetType = 'opportunity' | 'resource' | 'payment' | 'note' | 'logbook';

export interface TeamActivity {
  id: string;
  teamId: string;
  type: ActivityType;
  targetType: ActivityTargetType;
  targetId: string;
  targetTitle: string;
  detail: string;
  actorUid: string;
  actorName: string;
  createdAt?: unknown;
}

export type NoteCategory = 'meeting' | 'brainstorm' | 'general';

export interface TeamNote {
  id: string;
  teamId: string;
  category: NoteCategory;
  content: string;
  pinned: boolean;
  authorUid: string;
  authorName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamNoteInput {
  category: NoteCategory;
  content: string;
  pinned?: boolean;
}

export const NOTE_CATEGORY_LABELS: Record<NoteCategory, string> = {
  meeting: 'Meeting',
  brainstorm: 'Brainstorm',
  general: 'General',
};

export interface AppNotification {
  id: string;
  category: 'deadline' | 'payment';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  opportunityId: string;
  targetTab?: SidebarTab;
  read: boolean;
}

export const BLUEPRINT_LIMITS = {
  TITLE_MAX: 160,
  ORGANIZER_MAX: 140,
  DATE_MAX: 32,
  REWARD_MAX: 160,
  LOCATION_MAX: 140,
  URL_MAX: 500,
  TRACKS_MAX: 300,
  NOTES_MAX: 4000,
  NOTE_CONTENT_MAX: 1500,
  PARTICIPANTS_MAX: 15,
  TEAM_NAME_MAX: 100,
  SPECIALTY_MAX: 80,
  DISPLAY_NAME_MAX: 120,
  RES_TITLE_MAX: 160,
  RES_URL_MAX: 500,
  RES_DESC_MAX: 600,
  RES_TAGS_MAX: 200,
  ACT_TARGET_TITLE_MAX: 160,
  ACT_DETAIL_MAX: 240,
  LOG_DAY_MAX: 10_000,
  LOG_PHASE_MAX: 80,
  LOG_TITLE_MAX: 160,
  LOG_SUMMARY_MAX: 600,
  LOG_SOURCE_REF_MAX: 240,
  LOG_NOTES_MAX: 2500,
  LOG_FEATURES_MAX: 20,
  LOG_FEAT_ID_MAX: 64,
  LOG_FEAT_TITLE_MAX: 160,
  LOG_FEAT_CHANGES_MAX: 1500,
  LOG_FEAT_TECH_MAX: 300,
  LOG_FEAT_BUGS_MAX: 1000,
  LOG_FEAT_NOTES_MAX: 1000,
  LOG_ATTACHMENTS_MAX: 3,
  LOG_ATT_LABEL_MAX: 120,
  LOG_ATT_URL_MAX: 200_000,
  LOG_DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  MAX_FEE: 10_000_000,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  CODE_PATTERN: /^[A-Z0-9_-]+$/,
} as const;

export const CURRENCY_META: Record<CurrencyCode, { symbol: string; label: string }> = {
  INR: { symbol: '₹', label: 'INR (₹)' },
  USD: { symbol: '$', label: 'USD ($)' },
  EUR: { symbol: '€', label: 'EUR (€)' },
  GBP: { symbol: '£', label: 'GBP (£)' },
  SGD: { symbol: 'S$', label: 'SGD (S$)' },
};

export const STATUS_LABELS: Record<OpportunityStatus, string> = {
  researching: 'Researching',
  registered: 'Registered',
  submitted: 'Submitted',
  shortlisted: 'Shortlisted',
  selected: 'Selected',
  archived: 'Archived',
};

export const ROLE_SUGGESTIONS = [
  'Team Lead',
  'Full-Stack',
  'Frontend',
  'Backend',
  'AI / ML',
  'UI / UX Design',
  'Data / Analytics',
  'Mobile Dev',
  'Hardware / IoT',
  'Applicant',
  'Pitch & Docs',
];

export const SPECIALTY_SUGGESTIONS = [
  'Full-Stack',
  'Frontend',
  'Backend',
  'AI / ML',
  'Mobile Dev',
  'UI / UX Design',
  'Data Science',
  'Cloud / DevOps',
  'Hardware / IoT',
  'Product & Pitch',
];

export const ORGANIZER_PRESETS = [
  'Devpost',
  'Unstop',
  'Devfolio',
  'Major League Hacking (MLH)',
  'HackerEarth',
  'LinkedIn',
  'Internshala',
  'Wellfound',
  'Google / Cloud',
  'Microsoft',
  'College / University Fest',
];

export const TRACK_PRESETS = [
  'AI / ML & Agents',
  'Full-Stack Web',
  'FinTech & Payments',
  'Web3 / Blockchain',
  'Cybersecurity',
  'Cloud / DevOps',
  'Mobile Apps',
  'Hardware / IoT',
  'Open Innovation',
  'Software Engineering Intern',
  'Data Science / Analytics',
];

export const LOCATION_PRESETS = [
  'Remote',
  'Bengaluru',
  'Hyderabad',
  'Mumbai',
  'Delhi NCR',
  'Chennai',
  'Pune',
  'San Francisco',
  'New York',
  'Campus / University Hall',
];

export const TEAM_SIZE_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10];
