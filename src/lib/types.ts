export type UserRole = "Admin" | "Agent" | "Team Leader";
export type AvailabilityStatus = "Available" | "On Break" | "Do Not Disturb" | "Offline";
export type LeadStatus = "New" | "Contacted" | "Interested" | "Follow Up" | "Hot" | "Not Interested" | "Closed Won" | "Closed Lost";
export type PolicyType = "Term" | "Whole Life" | "IUL" | "Final Expense";
export type ContactType = "lead" | "client" | "recruit" | "agent";
export type AppointmentType = "Sales Call" | "Follow Up" | "Recruit Interview" | "Policy Review" | "Policy Anniversary" | "Other";
export type CampaignType = "Open Pool" | "Personal" | "Team";
export type CampaignStatus = "Active" | "Paused" | "Draft" | "Completed";
export type UserStatus = "Active" | "Inactive" | "Pending";

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  avatar?: string;
  phone?: string;
  status: UserStatus;
  availabilityStatus: AvailabilityStatus;
  themePreference: "light" | "dark";
  isSuperAdmin: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface OnboardingItem {
  key: string;
  label: string;
  completed: boolean;
  completedAt: string | null;
}

export interface UserProfile {
  userId: string;
  licensedStates: any[]; // Support both string[] and {state, licenseNumber}[]
  carriers: any[]; // Added to match MyProfile
  residentState?: string;
  commissionLevel: string;
  uplineId?: string;
  onboardingComplete: boolean;
  monthlyCallGoal: number;
  monthlyPoliciesGoal: number;
  weeklyAppointmentGoal: number;
  monthlyAppointmentGoal: number;
  monthlyPremiumGoal: number;
  onboardingItems?: any;
  npn: string;
  timezone: string;
  winSoundEnabled: boolean;
  emailNotificationsEnabled: boolean;
  smsNotificationsEnabled: boolean;
  pushNotificationsEnabled: boolean;
  organizationId: string | null;
  teamId: string | null;
  isSuperAdmin: boolean;
  billingType?: 'agency_covered' | 'self_pay';
}

export interface ContactManagementSettings {
  id: string;
  organizationId: string;
  duplicateDetectionRule: 'phone_only' | 'email_only' | 'phone_or_email' | 'phone_and_email';
  duplicateDetectionScope: 'all_agents' | 'assigned_only';
  manualAction: 'warn' | 'block' | 'allow';
  csvAction: 'flag' | 'skip' | 'import';
  requiredFieldsLead: Record<string, boolean>;
  requiredFieldsClient: Record<string, boolean>;
  requiredFieldsRecruit: Record<string, boolean>;
  assignmentMethod: 'unassigned' | 'specific' | 'round_robin' | 'weighted_distribution';
  assignmentSpecificAgentId?: string | null;
  assignmentRotation: string[];
  importOverride: boolean;
  importMethod: string;
  importSpecificAgentId?: string | null;
  importRotation: string[];
  fieldOrderLead?: string[];
  fieldOrderClient?: string[];
  fieldOrderRecruit?: string[];
  updatedAt: string;
}

export interface Lead {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  state: string;
  status: LeadStatus;
  leadSource: string;
  leadScore: number;
  age?: number;
  dateOfBirth?: string;
  bestTimeToCall?: string;
  spouseInfo?: string;
  notes?: string;
  assignedAgentId: string;
  userId: string;
  lastContactedAt?: string;
  attemptCount?: number;
  lastDisposition?: string;
  customFields?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface Client {
  id: string;
  /** Stable stored primary identity, retained after current-book removal. Read-only. */
  primaryPolicyId?: string | null;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  state: string;
  policyType: PolicyType;
  carrier: string;
  policyNumber?: string;
  faceAmount: string;
  premiumAmount: string;
  /** Legacy storage — retired from default UI (replaced by soldDate) but still mapped for compat. */
  issueDate: string;
  effectiveDate?: string;
  /** Business-effective sale date (YYYY-MM-DD). Never derived from effectiveDate/issueDate. */
  soldDate?: string;
  /** Next known scheduled premium draft date (YYYY-MM-DD). */
  draftDate?: string;
  /** Canonical draft cadence: monthly | quarterly | semi_annual | annual. Schedule metadata only. */
  paymentFrequency?: string;
  beneficiaryName?: string;
  beneficiaryRelationship?: string;
  beneficiaryPhone?: string;
  notes?: string;
  assignedAgentId: string;
  userId: string;
  customFields?: Record<string, unknown>;
  /** Person fields preserved from the source lead (20261021200000); editable. Undefined when unknown. */
  dateOfBirth?: string;
  age?: number;
  bestTimeToCall?: string;
  /** Stored JSON as-is: text is editable, a structured value is shown read-only and never sent back. */
  spouseInfo?: unknown;
  /** Read-only history of the source lead at conversion; undefined for manual, historical or unreadable rows. */
  leadConversion?: LeadConversionHistory;
  createdAt: string;
  updatedAt: string;
}

/** clients.lead_conversion (version 1), written only by the conversion function and never by the browser. */
export interface LeadConversionHistory {
  version: 1;
  leadId: string;
  convertedAt: string | null;
  convertedBy: string | null;
  leadStatus: string | null;
  leadSource: string | null;
  leadCreatedAt: string | null;
  leadLastContactedAt: string | null;
  /** The lead's notes, kept only when a conversion note replaced them. */
  leadNotes: string | null;
  /**
   * Notes text an older app version sent at conversion that differed from the lead notes: either the agent's note or
   * that tab's older copy of the lead notes, so it could not become the client's Notes. Kept verbatim, read-only.
   */
  legacyConversionNotes: string | null;
  /** True when lead custom data that could not live on the client was set aside in history. */
  hasPreservedCustomFields: boolean;
}

export interface Recruit {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  state: string;
  status: string;
  notes?: string;
  // Recruits have just one owner column, assigned_agent_id.
  assignedAgentId: string;
  customFields?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ContactNote {
  id: string;
  contactId: string;
  contactType: ContactType;
  note: string;
  pinned: boolean;
  agentId: string;
  agentName: string;
  createdAt: string;
}

export interface ContactActivity {
  id: string;
  contactId: string;
  contactType: ContactType;
  type: string;
  description: string;
  agentId: string;
  agentName: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface Appointment {
  id: string;
  contactId: string;
  contactType: ContactType;
  contactName: string;
  contactPhone: string;
  agentId: string;
  date: string;
  time: string;
  endTime?: string;
  type: AppointmentType;
  status: "Scheduled" | "Completed" | "Cancelled" | "No Show";
  notes?: string;
  reminderSent: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Campaign {
  id: string;
  name: string;
  type: CampaignType;
  status: CampaignStatus;
  description?: string;
  assignedAgentIds: string[];
  createdBy: string;
  scriptId?: string;
  voicemailDropId?: string;
  dialMode: string;
  totalLeads: number;
  availableLeads: number;
  claimedLeads: number;
  calledLeads: number;
  createdAt: string;
  updatedAt: string;
}

export interface Call {
  id: string;
  contactId: string;
  contactType: ContactType;
  contactName: string;
  agentId: string;
  agentName: string;
  campaignId?: string;
  direction: "outbound" | "inbound";
  duration: number;
  recordingUrl?: string;
  disposition?: string;
  notes?: string;
  outcome?: string;
  createdAt: string;
}

export interface Notification {
  id: string;
  type: "win" | "missed_call" | "lead_claimed" | "appointment_reminder" | "anniversary" | "system" | "inbound_sms" | "inbound_email";
  text: string;
  time: string;
  read: boolean;
  actionLabel?: string;
  actionUrl?: string;
}

export interface DashboardStats {
  totalCallsToday: number;
  callsTrend: string;
  policiesSoldThisMonth: number;
  policiesTrend: string;
  appointmentsThisWeek: number;
  appointmentsTrend: string;
  activeCampaigns: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  avatar: string;
  calls: number;
  policies: number;
  appointments: number;
  talkTime: string;
  conversionRate: string;
  goalProgress: number;
  rankChange?: number;
}

export interface WinFeedItem {
  id: string;
  agentName: string;
  agentAvatar: string;
  contactName: string;
  contactState: string;
  policyType: PolicyType;
  time: string;
}

export type CampaignAction = 'none' | 'remove_from_queue' | 'remove_from_campaign';

export interface Disposition {
  affinityClass?: "unreviewed" | "excluded" | "duration" | "confirmed";
  id: string;
  name: string;
  color: string; // hex color
  isLocked: boolean;
  requireNotes: boolean;
  minNoteChars: number;
  callbackScheduler: boolean;
  appointmentScheduler: boolean;
  automationTrigger: boolean;
  automationId?: string;
  automationName?: string;
  campaignAction: CampaignAction;
  dncAutoAdd: boolean;
  countsAsContacted: boolean;
  pipelineStageId?: string | null;
  order: number;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PipelineStage {
  id: string;
  name: string;
  color: string;
  isDefault: boolean;
  convertToClient: boolean;
  order: number;
  pipelineType: "lead" | "recruit";
}

export interface CustomField {
  id: string;
  name: string;
  type: "Text" | "Number" | "Date" | "Dropdown" | "Email" | "Phone";
  appliesTo: ("Leads" | "Clients" | "Recruits")[];
  required: boolean;
  active: boolean;
  defaultValue?: string;
  dropdownOptions?: string[];
  usageCount: number;
  /** Profile id of the creator. NULL on system templates and agency-wide fields. */
  createdBy?: string | null;
  /** `custom_fields.created_at`. Used to pick a deterministic logical representative. */
  createdAt?: string | null;
  /** Derived from ownership columns. See AGENT_RULES.md §5. */
  scope?: "system" | "agency" | "personal";
}

export interface LeadSource {
  id: string;
  name: string;
  color: string;
  active: boolean;
  usageCount: number;
  order: number;
}

export interface DialerDailyStats {
  id: string;
  agent_id: string;
  stat_date: string;
  calls_made: number;
  calls_connected: number;
  total_talk_seconds: number;
  policies_sold: number;
  session_started_at: string | null;
  session_duration_seconds: number;
  last_updated_at: string;
}
