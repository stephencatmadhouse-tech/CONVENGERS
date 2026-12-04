/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Internal roles: admin (System Administrator), manager (Project Manager),
 * engineer (Site Engineer), production (Production Coordinator),
 * staff (Authorized internal team member), viewer (internal read-only).
 * External roles (Executive & Client Portal only): owner (Project Owner),
 * executive, client (Client Representative), stakeholder.
 */
export type UserRole =
  | 'admin'
  | 'director'
  | 'manager'
  | 'construction_manager'
  | 'quality'
  | 'engineer'
  | 'production'
  | 'staff'
  | 'viewer'
  | 'owner'
  | 'executive'
  | 'client'
  | 'stakeholder'
  | 'talent'
  | 'pending';
export type UserStatus = 'active' | 'pending' | 'revoked';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status?: UserStatus;
  createdAt: string;
}

export interface UserWithCredentials extends User {
  passwordHash: string;
  salt: string;
}

export type MilestoneStatus = 
  | 'Upcoming'
  | 'In progress'
  | 'Complete'
  | 'Delayed'
  | 'Date passed · confirm';

export interface Milestone {
  id: string;
  index: number;
  dateText: string;
  label: string;
  badge?: {
    text: string;
    type: 'fixed' | 'confirmed' | 'planned' | 'provided';
  };
  status: MilestoneStatus;
  updatedAt?: string;
  updatedBy?: string;
}

export type ScopeStatus = 'Not started' | 'In progress' | 'Complete';

export interface ScopeItem {
  id: string;
  floor: 'GF' | '2F' | '3F';
  phase: 'Structural' | 'Finishing';
  name: string;
  dateText: string;
  workingDays: number;
  percentComplete: number;
  subNote?: string;
  isAdded?: boolean;
  color?: string;
  leftPct?: number;
  widthPct?: number;
  sortOrder: number;
  updatedAt?: string;
  updatedBy?: string;
}

export type ActivityStatus = 'Upcoming' | 'Ongoing' | 'Completed' | 'Delayed' | 'On Hold';
export type ActivityCategory = 'Construction' | 'Production' | 'Milestone' | 'Concrete' | 'Other';

export interface Activity {
  id: string;
  title: string;
  description: string;
  category: ActivityCategory;
  status: ActivityStatus;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  owner: string;
  notes: string;
  sourceRef?: string;
  isManual?: boolean;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export type PrepStatus = 'Not started' | 'Ongoing' | 'Ready' | 'Completed';
export type PourState = 'Not poured' | 'Scheduled' | 'Ongoing' | 'Completed';
export type CureStatus = 'Not started' | 'Ongoing' | 'Completed';
export type InspStatus = 'Pending' | 'For inspection' | 'Approved' | 'Rejected';
export type PourMilestoneStatus = 
  | 'Not Yet Started'
  | 'Preparation Ongoing'
  | 'Ready for Pouring'
  | 'Scheduled for Pouring'
  | 'Pouring Ongoing'
  | 'Pouring Completed'
  | 'Curing Ongoing'
  | 'Completed / Approved'
  | 'Delayed';

export interface ConcretePour {
  id: string;
  floor: 'GF' | '2F' | '3F';
  component: string;
  activity: string;
  targetPour: string; // YYYY-MM-DD
  actualPour: string; // YYYY-MM-DD
  targetCompletion: string; // YYYY-MM-DD
  actualCompletion: string; // YYYY-MM-DD
  prepStatus: PrepStatus;
  pourStatus: PourState;
  cureStatus: CureStatus;
  inspStatus: InspStatus;
  milestoneStatus: PourMilestoneStatus;
  remarks: string;
  sourceRef?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type EpisodeProductionStatus = 
  | 'Planned'
  | 'For Confirmation'
  | 'Scheduled'
  | 'Completed'
  | 'Rescheduled';

export type EpisodeScopeStatus = 'Not started' | 'On-track' | 'Delayed' | 'Completed';

export interface Episode {
  id: string;
  number: number;
  episodeLabel?: string;
  title: string;
  topic: string;
  scopeOfWork: string;
  shootStart: string; // YYYY-MM-DD
  shootEnd: string; // YYYY-MM-DD
  releaseDate: string; // YYYY-MM-DD
  location: string;
  director: string;
  status: EpisodeProductionStatus;
  scopeStatus: EpisodeScopeStatus;
  remarks: string;
  characters: string[]; // character IDs
  updatedAt?: string;
  updatedBy?: string;
}

export interface Character {
  id: string;
  name: string;
  createdAt: string;
  /** Actor / actress playing the character (optional). */
  actor?: string;
  /** Sign-in email of the actor / actress — lets them confirm their own availability (optional, lowercase). */
  talentEmail?: string;
  updatedAt?: string;
  updatedBy?: string;
}

/** Talent availability response — one per character per schedule (or a blocked date range). */
export interface AvailabilityResponse {
  id: string; // `${characterId}__${targetId}`
  characterId: string;
  targetType: 'episode' | 'event' | 'dates';
  targetId: string;
  status: 'Available' | 'Unavailable' | 'Adjustment requested';
  note?: string;
  /** Requested alternative dates (adjustment) or the unavailable period (dates). */
  start?: string;
  end?: string;
  by: string;
  byEmail: string;
  at: string;
  history?: { at: string; status: string; note?: string; start?: string; end?: string; by: string }[];
}

export type Priority = 'Low' | 'Medium' | 'High' | 'Critical';
export type Commitment = 'Confirmed' | 'Tentative' | 'Target';

export interface ScheduleRevision {
  at: string; // ISO timestamp
  by: string;
  fromStart?: string; // YYYY-MM-DD
  fromFinish?: string;
  toStart?: string;
  toFinish?: string;
}

/**
 * Activity control metadata. One document per activity (keyed by its stable
 * register key, e.g. `sc|<scopeId>`, `p|<pourId>`, `e|<episodeId>|s`).
 * Older documents keyed by the legacy `c|floor|phase|name|date` format are
 * still read and merged, so no existing assignment is lost.
 */
export interface ActivityOverride {
  key: string;
  owner?: string;
  remarks?: string;
  onHold?: boolean;
  updatedAt?: string;
  updatedBy?: string;
  // --- Command Center extensions (all optional, backward compatible) ---
  supporting?: string;
  priority?: Priority;
  commitment?: Commitment;
  dependsOn?: string[]; // register activity IDs (e.g. "SC-sc_gf_s_3")
  actualStart?: string; // YYYY-MM-DD
  actualFinish?: string; // YYYY-MM-DD
  baselineStart?: string; // YYYY-MM-DD — original planned start, preserved on revisions
  baselineFinish?: string; // YYYY-MM-DD
  revisionCount?: number;
  lastRevisedAt?: string;
  revisions?: ScheduleRevision[];
  progress?: number; // manual activities only
  concern?: string;
  correctiveAction?: string;
  resolutionDate?: string; // YYYY-MM-DD
  department?: string;
  /** Construction category for client-facing grouping (e.g. "Structural Works"). */
  category?: string;
}

export type IssueType = 'Issue' | 'Risk' | 'Decision';
export type IssueSeverity = 'Low' | 'Medium' | 'High' | 'Critical';
export type IssueStatus = 'Open' | 'In Progress' | 'Resolved' | 'Closed';

export interface ProjectIssue {
  id: string; // ISS-YYYYMMDD-xxxx
  type: IssueType;
  title: string;
  description: string;
  severity: IssueSeverity;
  status: IssueStatus;
  linkedActivityId?: string;
  owner: string;
  supporting?: string;
  raisedDate: string; // YYYY-MM-DD
  dueDate?: string; // resolution deadline
  correctiveAction?: string;
  resolution?: string;
  decisionRequired?: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  localOnly?: boolean;
}

export interface WorkstreamSnapshot {
  key: string;
  label: string;
  actual: number;
  planned: number;
  weight: number;
}

/** Daily point-in-time record of measured progress, used for trends. */
export interface ProgressSnapshot {
  id: string; // YYYY-MM-DD
  date: string;
  actualPct: number;
  plannedPct: number;
  workstreams: WorkstreamSnapshot[];
  counts: { completed: number; ongoing: number; delayed: number; upcoming: number; onHold: number };
  milestonesComplete: number;
  milestonesTotal: number;
  episodesCompleted: number;
  episodesTotal: number;
  capturedAt: string;
  capturedBy: string;
  localOnly?: boolean;
}

export type ReportType = 'weekly' | 'monthly';
/** Publishing lifecycle: draft → review → approved (frozen) → published (on portal) → archived. */
export type ReportStatus = 'draft' | 'review' | 'approved' | 'published' | 'archived';

export interface ReportNarrative {
  executiveSummary?: string;
  construction?: string;
  production?: string;
  issues?: string;
  correctiveActions?: string;
  nextPeriod?: string;
  recommendations?: string;
}

export interface ProjectReport {
  id: string; // W-2026-11-09 or M-2026-11
  type: ReportType;
  periodStart: string;
  periodEnd: string;
  title: string;
  status: ReportStatus;
  narrative: ReportNarrative;
  /** Frozen computed content (set when approved). Drafts recompute live. */
  frozen?: any;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  approvedAt?: string;
  approvedBy?: string;
  publishedAt?: string;
  publishedBy?: string;
  archivedAt?: string;
  archivedBy?: string;
  /** Earlier approved versions, kept when a manager revises an approved report (append-only). */
  versions?: ReportVersion[];
  localOnly?: boolean;
}

/** An approved report version superseded by a revision. Never edited or removed. */
export interface ReportVersion {
  version: number;
  status: ReportStatus;
  narrative: ReportNarrative;
  frozen: any;
  approvedAt?: string;
  approvedBy?: string;
  publishedAt?: string;
  publishedBy?: string;
  revisedAt: string;
  revisedBy: string;
  reason: string;
}

export interface SystemSettings {
  version: number;
  updatedAt: string;
  theme: 'auto' | 'dark' | 'light';
  paper: 'a4' | 'a3' | 'letter' | 'tabloid';
}

export interface AuditLog {
  id: string;
  userId: string;
  userEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details?: string;
  timestamp: string;
}

export interface FullDashboardData {
  user: User | null;
  settings: SystemSettings;
  milestones: Milestone[];
  scopes: ScopeItem[];
  activities: Activity[];
  pours: ConcretePour[];
  episodes: Episode[];
  characters: Character[];
  overrides: Record<string, ActivityOverride>;
  auditLogs: AuditLog[];
}

export interface Collaborator {
  clientId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  userColor: string;
  focusedCellId?: string | null;
  lastActive: number;
  device?: 'mobile' | 'desktop';
}

export interface RemoteFocus {
  clientId: string;
  userId: string;
  userName: string;
  userColor: string;
  cellId: string;
}

export interface CellEditEvent {
  entityType: 'milestone' | 'scope' | 'pour' | 'episode' | 'activity' | 'override';
  entityId: string;
  field: string;
  value: any;
  clientId: string;
  userName: string;
}


// ===================== Operations modules =====================

export type ProcurementStatus = 'Required' | 'For Canvass' | 'Ordered' | 'Partially Delivered' | 'Delivered' | 'Delayed' | 'Cancelled';

export interface ProcurementItem {
  id: string;
  material: string;
  description?: string;
  quantity?: number;
  unit?: string;
  linkedActivityId?: string;
  supplier?: string;
  supplierContact?: string;
  poNumber?: string;
  requiredDate?: string; // YYYY-MM-DD — needed on site
  orderDate?: string;
  expectedDelivery?: string;
  actualDelivery?: string;
  status: ProcurementStatus;
  remarks?: string;
  archived?: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  localOnly?: boolean;
}

export interface ManpowerPlan {
  id: string;
  trade: string; // e.g. Masons, Steelmen, Electricians
  team?: string; // contractor / crew name
  headcount?: number;
  start: string;
  end: string;
  linkedActivityId?: string;
  notes?: string;
  archived?: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  localOnly?: boolean;
}



export type DocumentCategory =
  | 'Site report'
  | 'Weekly report'
  | 'Monthly report'
  | 'Meeting minutes'
  | 'Construction document'
  | 'Drawing / plan'
  | 'Procurement record'
  | 'Internal approval'
  | 'Site photo'
  | 'Other attachment';

export interface ProjectDocument {
  id: string;
  title: string;
  category: DocumentCategory;
  date: string;
  url?: string; // download URL (Firebase Storage or external link)
  storagePath?: string;
  fileName?: string;
  contentType?: string;
  size?: number;
  linkedActivityId?: string;
  notes?: string;
  archived?: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  localOnly?: boolean;
}

// ===================== Publishing (internal → external) =====================

export type PublishStatus = 'draft' | 'review' | 'approved' | 'published' | 'archived';
export type PublicationKind = 'snapshot' | 'photo' | 'document' | 'consideration' | 'update';

export interface PublicationEvent {
  at: string;
  by: string;
  from?: PublishStatus;
  to: PublishStatus;
  note?: string;
}

/** Internal record of something prepared for the external portal. */
export interface Publication {
  id: string;
  kind: PublicationKind;
  title: string;
  status: PublishStatus;
  /** Client-facing content, frozen when the record is created / edited in draft. */
  payload: any;
  sourceId?: string; // e.g. document id or issue id it was prepared from
  periodStart?: string;
  periodEnd?: string;
  history: PublicationEvent[];
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  localOnly?: boolean;
}

// ===================== Calendar events & notifications =====================

/** Manually added calendar entries (inspections, site visits, deliveries, handover, meetings). */
export type CalendarEventType = 'Inspection' | 'Site visit' | 'Delivery' | 'Handover / turnover' | 'Meeting' | 'Other';

export interface CalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD (Asia/Manila)
  endDate?: string;
  time?: string; // HH:MM
  type: CalendarEventType;
  title: string;
  notes?: string;
  owner?: string;
  linkedActivityId?: string;
  done: boolean;
  doneAt?: string;
  doneBy?: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  localOnly?: boolean;
  // ---- Production Calendar (optional; older calendar entries do not have them) ----
  category?: ProdCategory;
  subcategory?: string;
  description?: string;
  /** End time HH:MM (`time` is the start time). */
  endTime?: string;
  location?: string;
  personnel?: string[];
  department?: string;
  phase?: string;
  status?: EventStatus;
  photos?: { fileId: string; caption?: string }[];
  attachments?: { fileId?: string; title: string; url?: string }[];
  /** "stakeholder": may be published to the client portal; "internal": never leaves the internal app. */
  visibility?: 'internal' | 'stakeholder';
  /** Production team proposals wait for an administrator. */
  approval?: 'proposed' | 'approved';
  proposedBy?: string;
  proposedById?: string;
  published?: boolean;
  publishedAt?: string;
  publishedBy?: string;
  /** Schedule modification record: previous / updated date, editor and time. */
  history?: EventChange[];
  // ---- Production & Content Calendar (optional, backward compatible) ----
  /** Episode this activity belongs to (existing episode record ID). */
  episodeId?: string;
  /** Educational / content topic. */
  topic?: string;
  /** Characters taking part (existing character record IDs). */
  characters?: string[];
  director?: string;
  coordinator?: string;
  /** Call time HH:MM. */
  callTime?: string;
  /** Estimated duration, e.g. "4 hours". */
  duration?: string;
  /** Production notes shared with the signed-in production team, talent and stakeholders. */
  productionNotes?: string;
  /** Coordination requirements, one per line. */
  coordination?: string;
}

/**
 * Calendar categories. Production & Content Calendar: shoot, talent, meeting, rehearsal, deadline,
 * announcement. Older entries keep their values (construction, content, photo, milestone) — construction
 * and milestone entries stay in the internal Project Calendar but never appear on the production calendar.
 */
export type ProdCategory =
  | 'shoot'
  | 'talent'
  | 'meeting'
  | 'rehearsal'
  | 'deadline'
  | 'announcement'
  | 'construction'
  | 'content'
  | 'photo'
  | 'milestone';
export type EventStatus = 'Scheduled' | 'Confirmed' | 'Ongoing' | 'Completed' | 'Rescheduled' | 'Postponed' | 'Cancelled';
export interface EventChange {
  at: string;
  by: string;
  action: string;
  from?: { date?: string; endDate?: string; time?: string; endTime?: string; status?: string };
  to?: { date?: string; endDate?: string; time?: string; endTime?: string; status?: string };
  note?: string;
}

export type NotificationType =
  | 'overdue'
  | 'due'
  | 'unassigned'
  | 'blocked'
  | 'changed'
  | 'verification'
  | 'turnover'
  | 'document'
  | 'dailyReport'
  | 'dcrApproval'
  | 'dcrUpdate'
  | 'dcrReview'
  | 'announcement'
  | 'production';

export interface NotificationPrefs {
  /** Notification types this user has switched off. */
  off: Partial<Record<NotificationType, boolean>>;
  /** Lead time (days) for "due soon" notifications. */
  leadDays: number;
}

/** Per-user notification state (read keys + preferences). */
export interface UserNotificationState {
  readKeys: string[];
  prefs: NotificationPrefs;
  updatedAt?: string;
  localOnly?: boolean;
}

// ===================== Daily site reports (mobile site reporting) =====================
export interface SiteReport {
  /** Deterministic: one report per person, date and activity (re-submitting the same day updates it, never duplicates). */
  id: string;
  date: string; // YYYY-MM-DD (Asia/Manila)
  project: string;
  activityId: string;
  activityName: string;
  progressBefore: number;
  progressAfter: number;
  /** True when the accomplishment % was applied to the activity in the Master Project Tracker. */
  progressApplied: boolean;
  remarks: string;
  manpower: { trade: string; headcount: number }[];
  deliveries: { material: string; quantity: string; supplier?: string }[];
  photoDocIds: string[];
  submittedBy: string;
  submittedById: string;
  submittedAt: string;
  localOnly?: boolean;
}

// ===================== Google Drive file metadata (binaries live in Google Drive) =====================
export type DriveFolderKey = 'photos' | 'daily' | 'weekly' | 'monthly' | 'site' | 'supporting';
export interface DriveFile {
  id: string; // unique app file ID (also stored on the Drive file as appProperties.bbFileId)
  driveFileId?: string;
  projectId: string;
  projectName?: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  kind: 'photo' | 'document' | 'illustration';
  reportingDate: string;
  category?: string | null;
  photoType?: string | null;
  activityId?: string | null;
  reportId?: string | null;
  description?: string;
  folderKey: DriveFolderKey;
  folderId?: string;
  uploadedBy: string;
  uploadedById: string;
  uploadedAt: string;
  updatedAt?: string;
  uploadStatus: 'uploading' | 'uploaded' | 'failed';
  publicationStatus: 'internal' | 'published';
  publishedAt?: string;
  publishedBy?: string;
  error?: string;
  localOnly?: boolean;
}

// ===================== Daily Construction Report =====================
export type DailyReportStatus = 'draft' | 'uploading' | 'pending' | 'submitted' | 'under_review' | 'approved' | 'returned';
export interface DailyReportActivity {
  activityId: string;
  category: string;
  name: string;
  workDescription: string;
  accomplishment: string;
  /** Reported accomplishment %. NOT applied to the Master Project Tracker until a manager approves and applies it. */
  progress: number | null;
  progressApplied?: boolean;
  workStatus: 'Not started' | 'In progress' | 'Completed' | 'On hold' | 'Delayed';
  remarks: string;
}
export interface DailyReportPhoto {
  fileId: string;
  driveFileId?: string;
  fileName: string;
  fileSize?: number;
  photoType: string;
  activityId?: string;
  description: string;
  uploadStatus: 'pending' | 'uploading' | 'uploaded' | 'failed';
  error?: string;
}
export interface DailyReport {
  id: string;
  reference: string;
  projectId: string;
  projectName: string;
  date: string;
  weather: string;
  siteLocation: string;
  preparedBy: string;
  preparedById: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
  submittedAt?: string;
  status: DailyReportStatus;
  activities: DailyReportActivity[];
  manpower: { skilled: number; general: number; subcontractor: number; other: number };
  materials: { description: string; quantity: string; unit: string; deliveryDate: string; supplier: string; remarks: string }[];
  equipment: { description: string; quantity: string; status: string; remarks: string }[];
  site: { observations: string; issues: string; delays: string; safety: string; corrective: string; recommendations: string };
  photos: DailyReportPhoto[];
  /** Manpower attendance by role (e.g. 1 Foreman, 1 Warehouseman, 12 Workers). When present it is the source of the
   *  manpower figures; `manpower` then holds the total under `other` for older readers. */
  manpowerRoles?: { role: string; count: number }[];
  /** B-rolls / videos captured today (descriptions). */
  bRolls?: string[];
  /** Next day work plan (one item per line). */
  nextDayPlan?: string[];
  /** Overall status of the project on the reporting date. */
  overallStatus?: DailyOverallStatus;
  review?: { reviewedBy?: string; reviewedById?: string; reviewedAt?: string; remarks?: string };
  history: { at: string; by: string; to: DailyReportStatus; note?: string }[];
  localOnly?: boolean;
}

export interface DailyOverallStatus {
  value: 'Ahead of schedule' | 'On schedule' | 'Delayed';
  /** "Gantt chart" when taken from the schedule (planned vs actual), "Site assessment" when the preparer chose it. */
  basis: 'Gantt chart' | 'Site assessment';
  actualPct?: number;
  plannedPct?: number;
  asOf?: string;
}

// ---------------------------------------------------------------------------
// PRODUCTION ALIGNMENT — production details for an existing episode.
// One document per episode in `episodeProduction`, keyed by the episode ID.
// Titles, dates, director and cast stay on the episode record itself.
// ---------------------------------------------------------------------------
export type ProdClass = 'time' | 'flexible';
export type CastAvailability = 'Available' | 'Pending' | 'Unavailable';
export type TeamRole = 'coordinator' | 'camera' | 'site' | 'technical' | 'other';
export type ChecklistKey =
  | 'script'
  | 'talkingPoints'
  | 'milestone'
  | 'cast'
  | 'director'
  | 'siteAccess'
  | 'camera'
  | 'shot'
  | 'footage'
  | 'docs';

export interface ProdChange {
  at: string;
  by: string;
  action: string;
  from?: string;
  to?: string;
  note?: string;
}

export interface EpisodeProduction {
  id: string; // = episode ID
  classification?: ProdClass;
  category?: string;
  objective?: string;
  description?: string;
  duration?: string;
  directorConfirmed?: boolean;
  team?: Partial<Record<TeamRole, { name: string; confirmed?: boolean }>>;
  cast?: Record<string, { role?: string; availability?: CastAvailability; at?: string }>;
  /** Call time HH:MM on the shoot day. */
  callTime?: string;
  /** Production notes shared with the signed-in team, talent and stakeholders. */
  productionNotes?: string;
  checklist?: Partial<Record<ChecklistKey, boolean>>;
  /** Alternative shoot date proposed by the production team (not confirmed). */
  proposed?: { start: string; end?: string; by: string; at: string; note?: string };
  /** Confirmed shoot date — only directors / authorized managers set this. */
  approval?: { start: string; end?: string; by: string; at: string };
  actualStart?: string;
  actualEnd?: string;
  /** Construction dates the episode was last reviewed against (change detection). */
  alignedTo?: Record<string, { start?: string; finish?: string }>;
  reviewedAt?: string;
  reviewedBy?: string;
  history?: ProdChange[];
  /** CONFIG document only: reminder days before a shoot (e.g. [7, 3, 1, 0]). */
  reminderDays?: number[];
  /** Educational content details (defaults come from the meeting notes until edited). */
  edu?: EduData;
  /** Script / content approvals — directors and managers only. */
  eduApproval?: {
    script?: { by: string; at: string };
    content?: { status: 'Approved' | 'Revisions Requested'; by: string; at: string; note?: string };
  };
  /**
   * Client visibility of the episode's educational library entry — directors and managers only.
   *   internal (default): never shown to stakeholders
   *   stakeholder: approved for stakeholders — listed in the portal library (title, category, description, status)
   *   published: released — also shows the video / learning material link
   */
  eduVisibility?: EduVisibility;
  updatedAt?: string;
  updatedBy?: string;
}

export type EduVisibility = 'internal' | 'stakeholder' | 'published';
export type EduLibraryStatus = 'Upcoming' | 'In Progress' | 'Published';
export const EDU_LIBRARY_CATEGORIES = [
  'Building Construction Fundamentals',
  'Materials and Specifications',
  'Construction Quality',
  'Interior Fit-Out',
  'Building Maintenance',
  'Homeowner Tips',
  'Construction Best Practices',
] as const;

/** Educational library entry for the client portal (set by the content / production team). */
export interface EduLibrary {
  category?: string;
  /** Short description for clients (falls back to the educational objective). */
  summary?: string;
  /** Thumbnail / featured image link. */
  thumbnail?: string;
  /** Video or learning material link. */
  video?: string;
  /** Publication date (YYYY-MM-DD). */
  publishedOn?: string;
  /** Content status set by the team; when not set it follows production progress (never "Published"). */
  status?: EduLibraryStatus;
}

export type EduTopicStatus = 'Confirmed' | 'Proposed' | 'For Clarification' | 'For Confirmation' | 'Pending';
export type EduCheckKey = 'techVerified' | 'eduFootage' | 'filmSegment' | 'editing' | 'finalReview' | 'published';
export interface EduClarification {
  id: string;
  text: string;
  status: 'Open' | 'Answered';
  assignedTo?: string;
  answer?: string;
  answeredBy?: string;
  answeredAt?: string;
}
export interface EduData {
  title?: string;
  topic?: string;
  description?: string;
  objective?: string;
  topicStatus?: EduTopicStatus;
  points?: string[];
  clarifications?: EduClarification[];
  references?: string[];
  techPerson?: string;
  siteCondition?: string;
  dependencyNote?: string;
  targetCompletion?: string;
  notes?: string;
  attachments?: { fileId: string; title: string }[];
  checklist?: Partial<Record<EduCheckKey, boolean>>;
  library?: EduLibrary;
}
