import type {
  CRMContact,
  CRMRecord,
  CRMSettings,
  CRMState,
  CRMTask,
  CRMUser,
  EditScope,
  ProjectCallOff,
  ProjectTeamMember,
  RecordType,
  RolePermissionProfile,
  RolePolicies,
  TeamMemberAccess,
  UserRole,
  ViewScope,
} from '../types/crm';

export const STORAGE_KEY = 'lattice_crm_wc_v12';
export const PREV_STORAGE_KEY = 'lattice_crm_wc_v11';
export const INACTIVITY_TIMEOUT_MS = 2 * 60 * 1000;
export const FINANCIAL_UNBLUR_TIMEOUT_MS = 3 * 60 * 1000;

export const WC_LOCATIONS = [
  { name: 'Cape Town CBD', lat: -33.9249, lng: 18.4241 },
  { name: 'V&A Waterfront', lat: -33.9036, lng: 18.4205 },
  { name: 'Century City', lat: -33.8928, lng: 18.513 },
  { name: 'Claremont', lat: -33.9806, lng: 18.4653 },
  { name: 'Bellville', lat: -33.8943, lng: 18.6294 },
  { name: 'Durbanville', lat: -33.8324, lng: 18.6476 },
  { name: 'Stellenbosch', lat: -33.9321, lng: 18.8602 },
  { name: 'Paarl', lat: -33.7342, lng: 18.9621 },
  { name: 'Somerset West', lat: -34.0757, lng: 18.8433 },
  { name: 'Tokai', lat: -34.0592, lng: 18.4451 },
] as const;

export const ROLE_FRAMEWORK_MATRIX: Array<{
  role: UserRole;
  tier: string;
  summary: string;
}> = [
  {
    role: 'Admin',
    tier: 'Advanced Assistant',
    summary:
      'Full viewing, creating, editing, archiving, deleting, user editing, Map API & Settings access across all FYs.',
  },
  {
    role: 'Manager',
    tier: 'Advanced Assistant',
    summary:
      'Views all leads & projects (last 3 FYs); edits own deals only; assigns tasks to all users; cannot delete records; no Settings access.',
  },
  {
    role: 'Sales Rep',
    tier: 'Basic Assistant',
    summary:
      'Views & edits own leads/projects only; basic Dashboard; reports on own deals; manages own tasks, contacts & map pins; cannot delete records.',
  },
  {
    role: 'Receptionist',
    tier: 'No Assistant',
    summary:
      'Views Leads, Projects, Map & Contacts with values permanently blurred; creates/assigns tasks & views own tasks; no Dashboard, Reports, Archive or Settings.',
  },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, RolePermissionProfile> = {
  Admin: {
    viewDashboard: true,
    viewLeads: true,
    viewProjects: true,
    viewTasks: true,
    viewMap: true,
    viewContacts: true,
    viewReports: true,
    viewArchive: true,
    viewSettings: true,
    assistantLevel: 'advanced',
    recordViewScope: 'all',
    taskViewScope: 'all',
    viewArchivedInReports: true,
    canSeeFinancials: true,
    createRecords: true,
    editScope: 'all',
    editCallOffs: true,
    reassignConsultant: true,
    convertLeadToProject: true,
    archiveAndCompleteRecords: true,
    editMapPins: true,
    createAndEditTasks: true,
    assignTasksToTeam: true,
    deleteTasks: true,
    manageContacts: true,
    deleteContacts: true,
    manageSettingsAndUsers: true,
    printReports: true,
    printAllConsultantsReports: true,
    printProjectPdfs: true,
    downloadPrintableHtml: true,
    exportCsv: true,
    exportJsonBackup: true,
  },
  Manager: {
    viewDashboard: true,
    viewLeads: true,
    viewProjects: true,
    viewTasks: true,
    viewMap: true,
    viewContacts: true,
    viewReports: true,
    viewArchive: true,
    viewSettings: false,
    assistantLevel: 'advanced',
    recordViewScope: 'all',
    taskViewScope: 'all',
    viewArchivedInReports: false,
    canSeeFinancials: true,
    createRecords: true,
    editScope: 'own',
    editCallOffs: true,
    reassignConsultant: false,
    convertLeadToProject: true,
    archiveAndCompleteRecords: false,
    editMapPins: true,
    createAndEditTasks: true,
    assignTasksToTeam: true,
    deleteTasks: false,
    manageContacts: true,
    deleteContacts: false,
    manageSettingsAndUsers: false,
    printReports: true,
    printAllConsultantsReports: true,
    printProjectPdfs: true,
    downloadPrintableHtml: true,
    exportCsv: true,
    exportJsonBackup: false,
  },
  'Sales Rep': {
    viewDashboard: true,
    viewLeads: true,
    viewProjects: true,
    viewTasks: true,
    viewMap: true,
    viewContacts: true,
    viewReports: true,
    viewArchive: true,
    viewSettings: false,
    assistantLevel: 'basic',
    recordViewScope: 'own',
    taskViewScope: 'own',
    viewArchivedInReports: false,
    canSeeFinancials: true,
    createRecords: true,
    editScope: 'own',
    editCallOffs: true,
    reassignConsultant: false,
    convertLeadToProject: true,
    archiveAndCompleteRecords: false,
    editMapPins: true,
    createAndEditTasks: true,
    assignTasksToTeam: false,
    deleteTasks: false,
    manageContacts: true,
    deleteContacts: false,
    manageSettingsAndUsers: false,
    printReports: true,
    printAllConsultantsReports: false,
    printProjectPdfs: true,
    downloadPrintableHtml: true,
    exportCsv: true,
    exportJsonBackup: false,
  },
  Receptionist: {
    viewDashboard: false,
    viewLeads: true,
    viewProjects: true,
    viewTasks: true,
    viewMap: true,
    viewContacts: true,
    viewReports: false,
    viewArchive: false,
    viewSettings: false,
    assistantLevel: 'none',
    recordViewScope: 'all',
    taskViewScope: 'own',
    viewArchivedInReports: false,
    canSeeFinancials: false,
    createRecords: false,
    editScope: 'none',
    editCallOffs: false,
    reassignConsultant: false,
    convertLeadToProject: false,
    archiveAndCompleteRecords: false,
    editMapPins: false,
    createAndEditTasks: true,
    assignTasksToTeam: true,
    deleteTasks: false,
    manageContacts: false,
    deleteContacts: false,
    manageSettingsAndUsers: false,
    printReports: false,
    printAllConsultantsReports: false,
    printProjectPdfs: false,
    downloadPrintableHtml: false,
    exportCsv: false,
    exportJsonBackup: false,
  },
};

export function cloneDefaultRolePermissions(): Record<UserRole, RolePermissionProfile> {
  return {
    Admin: { ...DEFAULT_ROLE_PERMISSIONS.Admin },
    Manager: { ...DEFAULT_ROLE_PERMISSIONS.Manager },
    'Sales Rep': { ...DEFAULT_ROLE_PERMISSIONS['Sales Rep'] },
    Receptionist: { ...DEFAULT_ROLE_PERMISSIONS.Receptionist },
  };
}

export const DEFAULT_ROLE_POLICIES: RolePolicies = {
  requirePasscodeForAdmin: true,
  permissions: cloneDefaultRolePermissions(),
};

export function mergeRolePolicies(raw?: Partial<RolePolicies>): RolePolicies {
  const rawPerms = (raw && raw.permissions) || ({} as Partial<Record<UserRole, Partial<RolePermissionProfile>>>);
  return {
    requirePasscodeForAdmin:
      raw?.requirePasscodeForAdmin === undefined ? true : Boolean(raw.requirePasscodeForAdmin),
    permissions: {
      Admin: {
        ...DEFAULT_ROLE_PERMISSIONS.Admin,
        ...(rawPerms.Admin || {}),
        // Always prevent Admin self-lockout from Settings & User Management
        viewSettings: true,
        manageSettingsAndUsers: true,
      },
      Manager: {
        ...DEFAULT_ROLE_PERMISSIONS.Manager,
        ...(rawPerms.Manager || {}),
        viewSettings: false,
        manageSettingsAndUsers: false,
      },
      'Sales Rep': {
        ...DEFAULT_ROLE_PERMISSIONS['Sales Rep'],
        ...(rawPerms['Sales Rep'] || {}),
        viewSettings: false,
        manageSettingsAndUsers: false,
      },
      Receptionist: {
        ...DEFAULT_ROLE_PERMISSIONS.Receptionist,
        ...(rawPerms.Receptionist || {}),
        viewSettings: false,
        manageSettingsAndUsers: false,
      },
    },
  };
}

export function getRolePermissions(settings: CRMSettings, role: UserRole): RolePermissionProfile {
  return (
    settings?.rolePolicies?.permissions?.[role] ||
    DEFAULT_ROLE_PERMISSIONS[role] ||
    DEFAULT_ROLE_PERMISSIONS['Sales Rep']
  );
}

export const DEFAULT_USERS: CRMUser[] = [
  { id: 'u_admin', name: 'Administrator', role: 'Admin', position: 'System Administrator' },
];

export const DEFAULT_SUPPLIERS: string[] = [];

const DEMO_RECORD_ID_RE = /^rec_([1-9]\d?|100)$/;
const DEMO_CONTACT_ID_RE = /^c[1-7]$/;
const DEMO_TASK_ID_RE = /^t([1-9]|1[0-3])$/;
const DEMO_NOTIFICATION_ID_RE = /^n[12]$/;
const LEGACY_DEMO_USER_KEYS = new Set([
  'u1:nureesha',
  'u2:leanne',
  'u3:nabeelah',
  'u4:jeff',
  'u5:duane',
  'u6:marshall',
  'u7:taryn',
]);
const LEGACY_DEMO_SUPPLIERS = new Set([
  'Saint-Gobain Gyproc',
  'Pelican Systems',
  'Isoboard Insulation',
  'Owens Corning SA',
  'PG Building Glass',
  'Hulamin Extrusions',
]);

function isOnlyLegacyDemoUsers(users: CRMUser[]): boolean {
  if (!Array.isArray(users) || users.length === 0) return false;
  return users.every((u) =>
    LEGACY_DEMO_USER_KEYS.has(`${String(u.id || '').trim()}:${String(u.name || '').trim().toLowerCase()}`)
  );
}

function isOnlyLegacyDemoSuppliers(suppliers: string[]): boolean {
  if (!Array.isArray(suppliers) || suppliers.length === 0) return false;
  return suppliers.every((s) => LEGACY_DEMO_SUPPLIERS.has(String(s || '').trim()));
}

export function createDefaultState(customSettings?: CRMSettings): CRMState {
  const activeSuppliers =
    Array.isArray(customSettings?.suppliers) ? [...customSettings.suppliers] : [...DEFAULT_SUPPLIERS];
  const activeUsers =
    customSettings?.users?.length ? [...customSettings.users] : [...DEFAULT_USERS];
  return {
    currentUserId: null,
    darkMode: false,
    privacyBlur: true,
    reportOrientation: 'portrait',
    projects: [],
    contacts: [],
    tasks: [],
    notifications: [],
    settings: customSettings
      ? {
          ...customSettings,
          workspaceName: customSettings.workspaceName || 'Contract CRM',
          workspaceSubtitle:
            customSettings.workspaceSubtitle || 'Commercial Specification & Contract Pipeline',
          setupCompleted: Boolean(customSettings.setupCompleted),
          suppliers: activeSuppliers,
          users: activeUsers,
          rolePolicies: mergeRolePolicies(customSettings.rolePolicies),
        }
      : {
          workspaceName: 'Contract CRM',
          workspaceSubtitle: 'Commercial Specification & Contract Pipeline',
          setupCompleted: false,
          suppliers: [...DEFAULT_SUPPLIERS],
          users: [...DEFAULT_USERS],
          adminPasscode: '2026',
          customLogo: '',
          mapProvider: 'osm',
          mapApiKey: '',
          mapStyle: 'streets-v12',
          mapCustomUrl: '',
          rolePolicies: mergeRolePolicies(DEFAULT_ROLE_POLICIES),
        },
  };
}

export function formatStageDisplay(stage?: string): string {
  const s = String(stage || '').trim();
  if (s === 'Lead • Spec' || s === 'Spec') return 'Spec';
  if (s === 'Lead • Tender' || s === 'Tender') return 'Tender';
  if (s === 'Lead • Negotiating' || s === 'Negotiating' || s === 'Negotiation') return 'Negotiating';
  if (s === 'Lead • Lost' || s === 'Lost') return 'Lost';
  if (s === 'Project • Won' || s === 'Won' || s === 'WIP' || s === 'Project • WIP') return 'WIP';
  if (s === 'Project • Supplied' || s === 'Supplied' || s === 'Recently Supplied') return 'Supplied';
  if (s === 'Project • Completed' || s === 'Completed') return 'Completed';
  return s || 'Spec';
}

export function getStageLabel(stage?: string): string {
  const norm = formatStageDisplay(stage);
  if (norm === 'Negotiating') return 'Negotiation';
  if (norm === 'Supplied') return 'Supplied';
  if (norm === 'Completed') return 'Completed';
  return norm;
}

export function getStageProbability(stage?: string): number {
  const norm = formatStageDisplay(stage);
  if (norm === 'Spec') return 30;
  if (norm === 'Tender') return 50;
  if (norm === 'Negotiating') return 75;
  if (norm === 'Lost') return 0;
  if (norm === 'WIP' || norm === 'Supplied' || norm === 'Completed') return 100;
  return 30;
}

function normalizeLoadedState(parsed: Partial<CRMState>, stripDemoIds: boolean): CRMState {
  const def = createDefaultState();
  const merged: CRMState = {
    ...def,
    ...parsed,
    privacyBlur: true,
    settings: {
      ...def.settings,
      ...(parsed.settings || {}),
      workspaceName: String(parsed.settings?.workspaceName || '').trim() || 'Contract CRM',
      workspaceSubtitle:
        String(parsed.settings?.workspaceSubtitle || '').trim() ||
        'Commercial Specification & Contract Pipeline',
      rolePolicies: mergeRolePolicies(parsed.settings?.rolePolicies),
    },
  };
  if (!Array.isArray(merged.settings.users) || !merged.settings.users.length) {
    merged.settings.users = [...DEFAULT_USERS];
  }
  if (!Array.isArray(merged.settings.suppliers)) {
    merged.settings.suppliers = [...DEFAULT_SUPPLIERS];
  }

  const rawContacts = Array.isArray(merged.contacts) ? merged.contacts : [];
  const filteredContacts = stripDemoIds
    ? rawContacts.filter((c) => c && !DEMO_CONTACT_ID_RE.test(String(c.id || '')))
    : rawContacts;
  const remainingContactIds = new Set(filteredContacts.map((c) => c.id));
  merged.contacts = filteredContacts.map((c) => ({
    ...c,
    salesReps: Array.isArray(c.salesReps) ? c.salesReps : [],
  }));

  const rawProjects = Array.isArray(merged.projects) ? merged.projects : [];
  const filteredProjects = stripDemoIds
    ? rawProjects.filter((r) => r && !DEMO_RECORD_ID_RE.test(String(r.id || '')))
    : rawProjects;
  merged.projects = filteredProjects.map((r) => {
    const st = formatStageDisplay(r.stage);
    const contactIds = Array.isArray(r.contactIds)
      ? stripDemoIds
        ? r.contactIds.filter((cid) => remainingContactIds.has(cid))
        : r.contactIds
      : [];
    const teamMembers =
      r.type === 'project' ? normalizeProjectTeamMembers(r.teamMembers, r.rep) : [];
    if (st === 'Lost' || (r.type === 'project' && st === 'Completed')) {
      return { ...r, contactIds, teamMembers, archived: true };
    }
    return { ...r, contactIds, teamMembers };
  });

  const rawTasks = Array.isArray(merged.tasks) ? merged.tasks : [];
  const filteredTasks = stripDemoIds
    ? rawTasks.filter((t) => t && !DEMO_TASK_ID_RE.test(String(t.id || '')))
    : rawTasks;
  merged.tasks = filteredTasks.map((t) => {
    const list = getTaskAssignees(t);
    return {
      ...t,
      assignee: list.join(', '),
      assignees: list,
    };
  });

  const rawNotifications = Array.isArray(merged.notifications) ? merged.notifications : [];
  merged.notifications = stripDemoIds
    ? rawNotifications.filter((n) => n && !DEMO_NOTIFICATION_ID_RE.test(String(n.id || '')))
    : rawNotifications;

  const hasUserRecords =
    merged.projects.length > 0 || merged.contacts.length > 0 || merged.tasks.length > 0;

  if (stripDemoIds && !hasUserRecords) {
    if (isOnlyLegacyDemoUsers(merged.settings.users)) {
      merged.settings.users = [...DEFAULT_USERS];
      merged.currentUserId = null;
    }
    if (isOnlyLegacyDemoSuppliers(merged.settings.suppliers)) {
      merged.settings.suppliers = [...DEFAULT_SUPPLIERS];
    }
  }

  if (typeof parsed.settings?.setupCompleted === 'boolean') {
    merged.settings.setupCompleted = parsed.settings.setupCompleted;
  } else {
    merged.settings.setupCompleted =
      hasUserRecords ||
      !isOnlyLegacyDemoUsers(merged.settings.users) &&
        (merged.settings.users.length > 1 ||
          merged.settings.users[0]?.id !== 'u_admin' ||
          merged.settings.suppliers.length > 0 ||
          Boolean(merged.settings.customLogo));
  }

  return merged;
}

export function loadCRMState(): CRMState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CRMState>;
      return normalizeLoadedState(parsed, false);
    }

    // Migrate from v11 / v10 / v9 while stripping all legacy demo content
    const prevRaw =
      localStorage.getItem(PREV_STORAGE_KEY) ||
      localStorage.getItem('lattice_crm_wc_v10') ||
      localStorage.getItem('lattice_crm_wc_v9');
    if (prevRaw) {
      const prev = JSON.parse(prevRaw) as Partial<CRMState>;
      const migrated = normalizeLoadedState(prev, true);
      saveCRMState(migrated);
      return migrated;
    }
  } catch (e) {
    console.warn('Resetting corrupted state:', e);
  }
  return createDefaultState();
}

export function saveCRMState(state: CRMState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Unable to persist state:', e);
  }
}

export interface BackupSummary {
  recordsCount: number;
  contactsCount: number;
  tasksCount: number;
  notificationsCount: number;
  suppliersCount: number;
  usersCount: number;
  demoItemsRemovedCount: number;
}

export function parseBackupState(
  rawJson: string,
  currentState: CRMState,
  activeUser?: CRMUser | null
):
  | { ok: true; state: CRMState; summary: BackupSummary }
  | { ok: false; error: string } {
  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Selected file is not valid JSON.' };
  }

  if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
    return { ok: false, error: 'This file is not a valid Contract CRM backup.' };
  }

  const parsed = parsedRaw as Partial<CRMState>;
  const hasCoreSection =
    Array.isArray(parsed.projects) ||
    Array.isArray(parsed.contacts) ||
    Array.isArray(parsed.tasks) ||
    (parsed.settings && typeof parsed.settings === 'object' && !Array.isArray(parsed.settings));

  if (!hasCoreSection) {
    return { ok: false, error: 'Backup file is missing CRM records, contacts, tasks, or settings.' };
  }

  const rawRecordsCount = Array.isArray(parsed.projects) ? parsed.projects.length : 0;
  const rawContactsCount = Array.isArray(parsed.contacts) ? parsed.contacts.length : 0;
  const rawTasksCount = Array.isArray(parsed.tasks) ? parsed.tasks.length : 0;
  const rawNotifsCount = Array.isArray(parsed.notifications) ? parsed.notifications.length : 0;

  // Strip any legacy demo records, contacts, tasks, notifications, and uncustomized demo users/suppliers on import
  const normalized = normalizeLoadedState(parsed, true);

  const demoItemsRemovedCount =
    Math.max(0, rawRecordsCount - normalized.projects.length) +
    Math.max(0, rawContactsCount - normalized.contacts.length) +
    Math.max(0, rawTasksCount - normalized.tasks.length) +
    Math.max(0, rawNotifsCount - normalized.notifications.length);

  const nextUsers = [...normalized.settings.users];
  if (activeUser && !nextUsers.some((u) => u.id === activeUser.id)) {
    nextUsers.unshift({ ...activeUser });
  }

  const nextState: CRMState = {
    ...normalized,
    currentUserId: currentState.currentUserId,
    darkMode: typeof parsed.darkMode === 'boolean' ? parsed.darkMode : currentState.darkMode,
    privacyBlur: currentState.privacyBlur,
    reportOrientation:
      parsed.reportOrientation === 'landscape' || parsed.reportOrientation === 'portrait'
        ? parsed.reportOrientation
        : currentState.reportOrientation,
    settings: {
      ...normalized.settings,
      users: nextUsers,
      setupCompleted: true,
      // Never overwrite or erase the active Administrator passcode from an exported backup
      adminPasscode: currentState.settings.adminPasscode || '2026',
    },
  };

  return {
    ok: true,
    state: nextState,
    summary: {
      recordsCount: nextState.projects.length,
      contactsCount: nextState.contacts.length,
      tasksCount: nextState.tasks.length,
      notificationsCount: nextState.notifications.length,
      suppliersCount: nextState.settings.suppliers.length,
      usersCount: nextState.settings.users.length,
      demoItemsRemovedCount,
    },
  };
}

export function formatZAR(amount: number | string | undefined): string {
  const num = Math.round(Number(amount) || 0);
  return 'R ' + num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function getTodayISODate(): string {
  return new Date().toISOString().split('T')[0];
}

export function getCurrentFinancialYear(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const fyYear = month >= 3 ? year + 1 : year;
  return `FY${fyYear}`;
}

export function getRecordFinancialYear(rec: Pick<CRMRecord, 'targetDate'>): string {
  const d = String(rec.targetDate || '').trim();
  const match = d.match(/^(\d{4})-(\d{2})-/);
  if (!match) return getCurrentFinancialYear();
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const fyYear = month >= 3 ? year + 1 : year;
  return `FY${fyYear}`;
}

export function getKnownFinancialYears(records?: CRMRecord[]): string[] {
  const set = new Set<string>(['FY2025', 'FY2026', 'FY2027', 'FY2028', getCurrentFinancialYear()]);
  (records || []).forEach((r) => {
    if (r.targetDate) set.add(getRecordFinancialYear(r));
  });
  return Array.from(set).sort().reverse();
}

export function getProjectCallOffMetrics(
  rec: Pick<CRMRecord, 'value' | 'callOffsEnabled' | 'callOffs'> & { stage?: string; type?: string }
) {
  const total = Number(rec.value) || 0;
  const enabled = Boolean(rec.callOffsEnabled);
  const list = Array.isArray(rec.callOffs) ? rec.callOffs : [];
  const hasDelNote = (c: ProjectCallOff) => Boolean(String(c.delNoteNr || '').trim());

  const delivered = enabled
    ? list.filter(hasDelNote).reduce((s, c) => s + (Number(c.value) || 0), 0)
    : 0;
  const scheduled = enabled
    ? list.filter((c) => !hasDelNote(c)).reduce((s, c) => s + (Number(c.value) || 0), 0)
    : 0;

  const balance = Math.max(0, total - delivered);
  const isPartial = enabled && delivered > 0 && balance > 0;
  const st = formatStageDisplay(rec.stage);

  // Secured revenue: for call-off projects, the sum of delivered call-offs (with Del Note).
  // For non-call-off Supplied/Completed projects, the full project value is secured revenue.
  const securedRevenue = enabled
    ? delivered
    : st === 'Supplied' || st === 'Completed'
    ? total
    : 0;

  return {
    enabled,
    list,
    supplied: delivered,
    delivered,
    scheduled,
    balance,
    isPartial,
    securedRevenue,
  };
}

export function getEarliestCallOffDate(list: ProjectCallOff[]): string {
  const undeliveredDates = (list || [])
    .filter((c) => !String(c.delNoteNr || '').trim())
    .map((c) => String(c.date || '').trim())
    .filter(Boolean)
    .sort();
  if (undeliveredDates.length > 0) return undeliveredDates[0];

  const allDates = (list || [])
    .map((c) => String(c.date || '').trim())
    .filter(Boolean)
    .sort();
  return allDates.length ? allDates[allDates.length - 1] : '';
}

export function isProjectOverdue(rec: CRMRecord): boolean {
  if (!rec || rec.archived || rec.type !== 'project') return false;
  if (formatStageDisplay(rec.stage) !== 'WIP') return false;
  const d = String(rec.targetDate || '').trim();
  return Boolean(d && d < getTodayISODate());
}

export function generateNextSystemRef(projects: CRMRecord[], type: RecordType): string {
  const prefix = type === 'project' ? 'PRJ-' : 'LD-';
  const base = type === 'project' ? 2000 : 1000;
  const maxNum = (projects || []).reduce((max, r) => {
    const m = String(r.ref || '').match(new RegExp('^' + prefix + '(\\d+)$'));
    return m ? Math.max(max, parseInt(m[1], 10)) : max;
  }, base);
  return `${prefix}${maxNum + 1}`;
}

export function getActiveTileConfig(settings: CRMSettings) {
  const provider = settings?.mapProvider || 'osm';
  const apiKey = (settings?.mapApiKey || '').trim();
  const style = settings?.mapStyle || 'streets-v12';
  const customUrl = (settings?.mapCustomUrl || '').trim();

  if (provider === 'carto_light') {
    return {
      url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
      attr: '&copy; OpenStreetMap &copy; CARTO',
      label: 'CartoDB Light',
    };
  }
  if (provider === 'carto_dark') {
    return {
      url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      attr: '&copy; OpenStreetMap &copy; CARTO',
      label: 'CartoDB Dark',
    };
  }
  if (provider === 'esri_sat') {
    return {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attr: '&copy; Esri',
      label: 'Esri Satellite',
    };
  }
  if (provider === 'mapbox' && apiKey) {
    return {
      url: `https://api.mapbox.com/styles/v1/mapbox/${style}/tiles/{z}/{x}/{y}?access_token=${encodeURIComponent(apiKey)}`,
      attr: '&copy; Mapbox &copy; OpenStreetMap',
      label: `Mapbox (${style})`,
      tileSize: 512,
      zoomOffset: -1,
    };
  }
  if (provider === 'google' && apiKey) {
    return {
      url: `https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&key=${encodeURIComponent(apiKey)}`,
      attr: '&copy; Google Maps',
      label: 'Google Maps',
    };
  }
  if (provider === 'custom' && customUrl) {
    return {
      url: customUrl.replace('{apikey}', encodeURIComponent(apiKey)),
      attr: '&copy; Custom Tile Provider',
      label: 'Custom Tile API',
    };
  }
  return {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attr: '&copy; OpenStreetMap contributors',
    label: 'OpenStreetMap',
  };
}

export function normalizeProjectTeamMembers(
  raw: unknown,
  primaryRep?: string
): ProjectTeamMember[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const primaryLower = String(primaryRep || '').trim().toLowerCase();
  const result: ProjectTeamMember[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rawName = String((item as { name?: unknown }).name || '').trim();
    if (!rawName) continue;
    const key = rawName.toLowerCase();
    if ((primaryLower && key === primaryLower) || seen.has(key)) continue;
    seen.add(key);
    const rawAccess = (item as { access?: unknown }).access;
    result.push({
      name: rawName,
      access: rawAccess === 'edit' ? 'edit' : 'view',
    });
  }
  return result;
}

export function getProjectTeamMemberAccess(
  rec: Pick<CRMRecord, 'type' | 'teamMembers'>,
  userName?: string | null
): TeamMemberAccess | null {
  if (!rec || rec.type !== 'project' || !userName) return null;
  if (!Array.isArray(rec.teamMembers) || rec.teamMembers.length === 0) return null;
  const target = userName.trim().toLowerCase();
  const match = rec.teamMembers.find(
    (tm) => String(tm?.name || '').trim().toLowerCase() === target
  );
  if (!match) return null;
  return match.access === 'edit' ? 'edit' : 'view';
}

export function canUserViewRecord(
  rec: Pick<CRMRecord, 'type' | 'rep' | 'teamMembers'>,
  userName?: string | null,
  viewScope: ViewScope = 'all'
): boolean {
  if (viewScope !== 'own') return true;
  if (!userName) return false;
  if (rec.rep === userName) return true;
  return getProjectTeamMemberAccess(rec, userName) !== null;
}

export function canUserEditRecord(
  rec: Pick<CRMRecord, 'type' | 'rep' | 'teamMembers'>,
  userName?: string | null,
  editScope: EditScope = 'none'
): boolean {
  if (editScope === 'all') return true;
  if (!userName) return false;
  if (editScope === 'own' && rec.rep === userName) return true;
  return getProjectTeamMemberAccess(rec, userName) === 'edit';
}

export function normalizeTaskAssignees(
  rawAssignees?: unknown,
  rawAssigneeStr?: unknown,
  fallback?: string
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  const pushName = (val: unknown) => {
    const clean = String(val || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };
  if (Array.isArray(rawAssignees)) {
    rawAssignees.forEach(pushName);
  }
  if (result.length === 0 && typeof rawAssigneeStr === 'string' && rawAssigneeStr.trim()) {
    rawAssigneeStr.split(',').forEach(pushName);
  }
  if (result.length === 0 && fallback) {
    pushName(fallback);
  }
  return result;
}

export function getTaskAssignees(task: Pick<CRMTask, 'assignee' | 'assignees'>): string[] {
  return normalizeTaskAssignees(task.assignees, task.assignee);
}

export function isTaskAssignedTo(
  task: Pick<CRMTask, 'assignee' | 'assignees'>,
  userName?: string | null
): boolean {
  if (!userName) return false;
  const target = userName.trim().toLowerCase();
  return getTaskAssignees(task).some((a) => a.toLowerCase() === target);
}

export function escapeHTML(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
