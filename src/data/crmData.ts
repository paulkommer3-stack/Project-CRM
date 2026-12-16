import type {
  CRMContact,
  CRMRecord,
  CRMSettings,
  CRMState,
  CRMUser,
  ProjectCallOff,
  RecordType,
  RolePermissionProfile,
  RolePolicies,
  UserRole,
} from '../types/crm';

export const STORAGE_KEY = 'lattice_crm_wc_v10';
export const PREV_STORAGE_KEY = 'lattice_crm_wc_v9';
export const INACTIVITY_TIMEOUT_MS = 2 * 60 * 1000;
export const FINANCIAL_UNBLUR_TIMEOUT_MS = 5 * 60 * 1000;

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
  { id: 'u1', name: 'Nureesha', role: 'Admin', position: 'Regional Specification Manager' },
  { id: 'u2', name: 'Leanne', role: 'Manager', position: 'Commercial Sales Manager' },
  { id: 'u3', name: 'Nabeelah', role: 'Sales Rep', position: 'Senior Architectural Consultant' },
  { id: 'u4', name: 'Jeff', role: 'Sales Rep', position: 'Specification Consultant — Winelands' },
  { id: 'u5', name: 'Duane', role: 'Sales Rep', position: 'Project & Contractor Consultant' },
  { id: 'u6', name: 'Marshall', role: 'Sales Rep', position: 'Facade & Acoustic Specialist' },
  { id: 'u7', name: 'Taryn', role: 'Receptionist', position: 'Front Desk & Client Coordinator' },
];

export const DEFAULT_SUPPLIERS: string[] = [
  'Saint-Gobain Gyproc',
  'Pelican Systems',
  'Isoboard Insulation',
  'Owens Corning SA',
  'PG Building Glass',
  'Hulamin Extrusions',
];

export const DEFAULT_CONTACTS: CRMContact[] = [
  {
    id: 'c1',
    name: 'Andre Botha',
    company: 'Botha & Partners Architects',
    role: 'Principal Architect',
    email: 'andre@bothaarch.co.za',
    phone: '+27 21 424 8810',
  },
  {
    id: 'c2',
    name: 'Zainab Jacobs',
    company: 'RLB Quantity Surveyors WC',
    role: 'Associate Director (QS)',
    email: 'zainab.j@rlb-wc.co.za',
    phone: '+27 21 418 3390',
  },
  {
    id: 'c3',
    name: 'Pieter Louw',
    company: 'WBHO Construction Cape',
    role: 'Senior Contracts Manager',
    email: 'pieter.louw@wbho.co.za',
    phone: '+27 21 550 7200',
  },
  {
    id: 'c4',
    name: 'Thabo Mokoena',
    company: 'Growthpoint Properties WC',
    role: 'Development Manager',
    email: 'tmokoena@growthpoint.co.za',
    phone: '+27 21 673 8400',
  },
  {
    id: 'c5',
    name: 'Claire Hendricks',
    company: 'Atterbury Property',
    role: 'Project Executive',
    email: 'claire@atterbury.co.za',
    phone: '+27 21 914 4520',
  },
  {
    id: 'c6',
    name: 'Marius van der Merwe',
    company: 'Concor Infrastructure Cape',
    role: 'Procurement Lead',
    email: 'marius.vdm@concor.co.za',
    phone: '+27 21 930 6120',
  },
  {
    id: 'c7',
    name: 'Fatima Abrahams',
    company: 'dHK Architects Cape Town',
    role: 'Senior Specification Architect',
    email: 'fatima@dhk.co.za',
    phone: '+27 21 421 6803',
  },
];

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

function getFutureMonthDate(monthOffset: number, dayOfMonth: number): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, Math.min(27, Math.max(2, dayOfMonth)));
  return toISODate(d);
}

function getDistributedSupplier(index1Based: number, suppliers: string[]): string {
  const list = suppliers.length > 0 ? suppliers : DEFAULT_SUPPLIERS;
  const idx = (index1Based - 1 + Math.floor((index1Based - 1) / list.length)) % list.length;
  return list[idx] || DEFAULT_SUPPLIERS[0];
}

export function syncDemoRecordsWithSuppliers(
  records: CRMRecord[],
  suppliers: string[]
): CRMRecord[] {
  const list = suppliers.length > 0 ? suppliers : DEFAULT_SUPPLIERS;
  return records.map((rec) => {
    const match = /^rec_([1-9]\d?|100)$/.exec(rec.id);
    if (!match) return rec;
    const index1Based = parseInt(match[1], 10);
    const nextSupplier = getDistributedSupplier(index1Based, list);
    if (rec.supplier === nextSupplier) return rec;
    const nextNotes =
      rec.supplier && rec.notes.includes(rec.supplier)
        ? rec.notes.split(rec.supplier).join(nextSupplier)
        : rec.notes;
    return {
      ...rec,
      supplier: nextSupplier,
      notes: nextNotes,
    };
  });
}

export function generateHundredDemoRecords(
  suppliers: string[] = DEFAULT_SUPPLIERS,
  users: CRMUser[] = DEFAULT_USERS
): CRMRecord[] {
  const clients = [
    'WBHO Construction',
    'Growthpoint Properties WC',
    'Atterbury Property',
    'V&A Waterfront Developments',
    'Balwin Properties',
    'Rabie Property Group',
    'Concor Infrastructure',
    'Abland Property Developers',
  ];
  const scopes = [
    'Commercial Office Tower - Acoustic & Facade Package',
    'Data Centre Technical Raised Floor & Fire Partitioning',
    'Private Hospital Wing - Cleanroom & Acoustic Baffles',
    'Luxury Coastal Aparthotel - Marine Anodised Louvres',
    'University Student Residence - Partition & Insulation Supply',
    'Mixed-Use Retail & Podium Ceiling Grid',
    'Boutique Wine Estate Tasting & Hospitality Pavilion',
    'Corporate HQ Atrium Timber-Look Aluminium Fins',
    'Medical & Oncology Suite Acoustic Wall Panelling',
    'Logistics & Cold-Chain Distribution Hub Cladding',
  ];
  const activeUsers = users.length > 0 ? users : DEFAULT_USERS;
  const nonReceptionists = activeUsers.filter((u) => u.role !== 'Receptionist');
  const consultants = nonReceptionists.length > 0 ? nonReceptionists : activeUsers;
  const supplierList = suppliers.length > 0 ? suppliers : DEFAULT_SUPPLIERS;
  const records: CRMRecord[] = [];

  for (let i = 1; i <= 100; i++) {
    const isProject = i <= 54;
    const loc = WC_LOCATIONS[(i * 3) % WC_LOCATIONS.length];
    const client = clients[(i * 5) % clients.length];
    const scope = scopes[(i * 7) % scopes.length];
    const supplier = getDistributedSupplier(i, supplierList);
    // Evenly distribute across all consultants
    const user = consultants[(i - 1) % consultants.length];
    const value = 850000 + ((i * 470000) % 4700000);

    let stage = 'Spec';
    let archived = false;
    let probability = 30;
    let callOffsEnabled = false;
    let callOffs: ProjectCallOff[] = [];
    let targetDate = getFutureMonthDate(i % 6, (i % 20) + 5);
    let notes = `Specification package for ${supplier} systems at ${loc.name}.`;

    if (isProject) {
      // 54 projects: ensure every consultant has WIP (on-time, overdue, partial call-off, scheduled-only call-off), Supplied, and Completed
      const projectPattern = Math.floor((i - 1) / consultants.length) % 9;

      if (projectPattern === 8) {
        // Completed (Archived) across FY2025, FY2026, FY2027
        stage = 'Completed';
        archived = true;
        probability = 100;
        const histYear = i % 3 === 0 ? 2026 : i % 3 === 1 ? 2025 : 2024;
        targetDate = `${histYear}-${String(((i * 3) % 10) + 2).padStart(2, '0')}-14`;
        notes = `Completed & handed over ${supplier} contract at ${loc.name}.`;
      } else if (projectPattern === 6 || projectPattern === 7) {
        // Recently Supplied across FY2026 & FY2027
        stage = 'Supplied';
        archived = false;
        probability = 100;
        targetDate = addDaysFromToday(-((i % 25) + 3));
        if (projectPattern === 7) {
          callOffsEnabled = true;
          const tranche1 = Math.round(value * 0.55);
          const tranche2 = value - tranche1;
          callOffs = [
            {
              id: `co_${i}_1`,
              ref: `CO-${2000 + i}-01`,
              date: addDaysFromToday(-35),
              value: tranche1,
              delNoteNr: `DN-${4000 + i}A`,
            },
            {
              id: `co_${i}_2`,
              ref: `CO-${2000 + i}-02`,
              date: targetDate,
              value: tranche2,
              delNoteNr: `DN-${4000 + i}B`,
            },
          ];
        }
        notes = `Delivered on site (${supplier}) — ready for practical hand-over report.`;
      } else if (projectPattern === 4 || projectPattern === 5) {
        // Overdue WIP Projects (past targetDate) - guarantees every consultant has Overdue WIP!
        stage = 'WIP';
        archived = false;
        probability = 100;
        const overdueDays = 6 + ((i * 4) % 32);
        targetDate = addDaysFromToday(-overdueDays);
        if (projectPattern === 4) {
          // Overdue scheduled call-off (tranche 1 delivered w/ Del Note, tranche 2 overdue without Del Note)
          callOffsEnabled = true;
          const t1 = Math.round(value * 0.4);
          const t2 = Math.round(value * 0.35);
          callOffs = [
            {
              id: `co_${i}_1`,
              ref: `CO-${2000 + i}-01`,
              date: addDaysFromToday(-(overdueDays + 18)),
              value: t1,
              delNoteNr: `DN-${4100 + i}`,
            },
            {
              id: `co_${i}_2`,
              ref: `CO-${2000 + i}-02`,
              date: targetDate,
              value: t2,
              delNoteNr: '',
            },
          ];
        }
        notes = `Urgent call-off follow-up required: scheduled supply date passed (${overdueDays}d overdue).`;
      } else if (projectPattern === 1 || projectPattern === 2) {
        // Partial Call-Off WIP (Tranche 1 delivered with Del Note -> Secured Revenue; Tranche 2 scheduled in next 6 months -> Balance)
        stage = 'WIP';
        archived = false;
        probability = 100;
        const monthSlot = (i % 5) + 1; // months +1..+5
        const schedDate = getFutureMonthDate(monthSlot, 8 + (i % 15));
        callOffsEnabled = true;
        const firstTranche = Math.round(value * 0.45);
        const secondTranche = Math.round(value * 0.35);
        callOffs = [
          {
            id: `co_${i}_1`,
            ref: `CO-${2000 + i}-01`,
            date: addDaysFromToday(-12),
            value: firstTranche,
            delNoteNr: `DN-${4000 + i}`,
          },
          {
            id: `co_${i}_2`,
            ref: `CO-${2000 + i}-02`,
            date: schedDate,
            value: secondTranche,
            delNoteNr: '',
          },
        ];
        targetDate = schedDate; // Synced to next undelivered call-off
        notes = `Phased call-off contract: Tranche 1 delivered via Del Note; Tranche 2 scheduled.`;
      } else if (projectPattern === 3) {
        // Scheduled-Only Call-Off WIP (No Del Note yet — ready to test Del Note deduction!)
        stage = 'WIP';
        archived = false;
        probability = 100;
        const monthSlot = i % 6; // months +0..+5
        const schedDate = getFutureMonthDate(monthSlot, 12 + (i % 12));
        callOffsEnabled = true;
        callOffs = [
          {
            id: `co_${i}_1`,
            ref: `CO-${2000 + i}-01`,
            date: schedDate,
            value: Math.round(value * 0.5),
            delNoteNr: '',
          },
        ];
        targetDate = schedDate;
        notes = `Call-off schedule active; awaiting Del Note entry upon site delivery.`;
      } else {
        // Standard WIP on schedule across upcoming 6 months
        stage = 'WIP';
        archived = false;
        probability = 100;
        const monthSlot = i % 6;
        targetDate = getFutureMonthDate(monthSlot, 10 + (i % 16));
      }
    } else {
      // 46 Leads (i = 55..100): ensure every consultant has Spec, Tender, Negotiating, and Lost (Archived),
      // plus full coverage across all 6 upcoming forecast months AND FY2025/FY2026/FY2027/FY2028
      const leadBlock = Math.floor((i - 55) / consultants.length);
      if (leadBlock === 6) {
        // i = 91..96: Lost (Archived) across all 6 consultants
        stage = 'Lost';
        archived = true;
        probability = 0;
        const histYear = i % 2 === 0 ? 2026 : 2025;
        targetDate = `${histYear}-${String(((i * 2) % 10) + 2).padStart(2, '0')}-18`;
        notes = `Tender closed/lost on commercial pricing review.`;
      } else if (leadBlock === 4 || leadBlock === 5) {
        stage = 'Negotiating';
        archived = false;
        probability = 75;
        targetDate = getFutureMonthDate(i % 6, 7 + (i % 18));
      } else if (leadBlock === 2 || leadBlock === 3) {
        stage = 'Tender';
        archived = false;
        probability = 50;
        targetDate = getFutureMonthDate(i % 6, 11 + (i % 14));
      } else if (leadBlock === 1) {
        // Historical FY2026 / FY2025 active pipeline item for multi-FY filter testing
        stage = 'Spec';
        archived = false;
        probability = 30;
        targetDate = i % 2 === 0 ? '2025-11-15' : '2024-10-20';
      } else if (leadBlock === 7) {
        // Extra active leads distributed across Spec / Tender / Negotiating
        const extraStages: Array<[string, number]> = [
          ['Spec', 30],
          ['Tender', 50],
          ['Negotiating', 75],
        ];
        const [st, prob] = extraStages[i % extraStages.length];
        stage = st;
        archived = false;
        probability = prob;
        targetDate = getFutureMonthDate(i % 6, 9 + (i % 16));
      } else {
        stage = 'Spec';
        archived = false;
        probability = 30;
        targetDate = getFutureMonthDate(i % 6, 6 + (i % 19));
      }
    }

    const jitterLat = ((i % 9) - 4) * 0.0032;
    const jitterLng = (((i * 3) % 9) - 4) * 0.0035;

    records.push({
      id: `rec_${i}`,
      ref: isProject ? `PRJ-${2000 + i}` : `LD-${1000 + i}`,
      type: isProject ? 'project' : 'lead',
      name: `${loc.name} - ${scope}`,
      client,
      stage,
      supplier,
      rep: user.name,
      location: loc.name,
      lat: Number((loc.lat + jitterLat).toFixed(5)),
      lng: Number((loc.lng + jitterLng).toFixed(5)),
      value,
      probability,
      targetDate,
      callOffsEnabled,
      callOffs,
      archived,
      notes,
    });
  }
  return records;
}

export function createDefaultState(customSettings?: CRMSettings): CRMState {
  const activeSuppliers =
    customSettings?.suppliers?.length ? [...customSettings.suppliers] : [...DEFAULT_SUPPLIERS];
  const activeUsers =
    customSettings?.users?.length ? [...customSettings.users] : [...DEFAULT_USERS];
  return {
    currentUserId: null,
    darkMode: false,
    privacyBlur: true,
    reportOrientation: 'portrait',
    projects: generateHundredDemoRecords(activeSuppliers, activeUsers),
    contacts: [...DEFAULT_CONTACTS],
    tasks: [
      {
        id: 't1',
        text: 'Approve Q1 regional acoustic tender pricing matrix & discount thresholds',
        dueDate: addDaysFromToday(2),
        assignee: 'Nureesha',
        priority: 'High',
        source: 'Manual',
        done: false,
      },
      {
        id: 't2',
        text: '[PRJ-2025] Chase overdue Gyproc call-off tranche #2 delivery schedule',
        dueDate: addDaysFromToday(-3),
        assignee: 'Nureesha',
        priority: 'Urgent',
        source: 'Assistant',
        done: false,
      },
      {
        id: 't3',
        text: 'Issue hand-over warranty pack for Somerset West Hospital Wing',
        dueDate: addDaysFromToday(4),
        assignee: 'Leanne',
        priority: 'Normal',
        source: 'Manual',
        done: false,
      },
      {
        id: 't4',
        text: '[PRJ-2026] Escalate overdue call-off delivery note with WBHO Contracts',
        dueDate: addDaysFromToday(-2),
        assignee: 'Leanne',
        priority: 'High',
        source: 'Assistant',
        done: false,
      },
      {
        id: 't5',
        text: 'Follow up with RLB QS on V&A Waterfront Aparthotel tender addendum',
        dueDate: addDaysFromToday(1),
        assignee: 'Nabeelah',
        priority: 'High',
        source: 'Manual',
        done: false,
      },
      {
        id: 't6',
        text: '[PRJ-2027] Confirm overdue Pelican ceiling grid call-off release',
        dueDate: addDaysFromToday(-4),
        assignee: 'Nabeelah',
        priority: 'Urgent',
        source: 'Assistant',
        done: false,
      },
      {
        id: 't7',
        text: 'Submit Stellenbosch Winelands Pavilion acoustic baffle samples to dHK',
        dueDate: addDaysFromToday(3),
        assignee: 'Jeff',
        priority: 'Normal',
        source: 'Manual',
        done: false,
      },
      {
        id: 't8',
        text: '[PRJ-2028] Resolve overdue Isoboard insulation delivery schedule',
        dueDate: addDaysFromToday(-1),
        assignee: 'Jeff',
        priority: 'High',
        source: 'Assistant',
        done: false,
      },
      {
        id: 't9',
        text: 'Verify Bellville logistics cladding call-off quantities with Concor',
        dueDate: addDaysFromToday(5),
        assignee: 'Duane',
        priority: 'Normal',
        source: 'Manual',
        done: false,
      },
      {
        id: 't10',
        text: 'Review Claremont facade louvre shop drawings with Hulamin engineering',
        dueDate: addDaysFromToday(-5),
        assignee: 'Marshall',
        priority: 'Urgent',
        source: 'Assistant',
        done: false,
      },
      {
        id: 't11',
        text: 'Log incoming Cape Town CBD tender enquiry & assign specification rep',
        dueDate: addDaysFromToday(1),
        assignee: 'Taryn',
        priority: 'Normal',
        source: 'Manual',
        done: false,
      },
      {
        id: 't12',
        text: 'Confirm Century City Tower Phase 1 delivery note sign-off',
        dueDate: addDaysFromToday(-7),
        assignee: 'Nureesha',
        priority: 'Normal',
        source: 'Manual',
        done: true,
      },
      {
        id: 't13',
        text: 'Send Atterbury Property updated specification schedule',
        dueDate: addDaysFromToday(-6),
        assignee: 'Nabeelah',
        priority: 'High',
        source: 'Assistant',
        done: true,
      },
    ],
    notifications: [
      {
        id: 'n1',
        title: 'Overdue Call-Off Schedule Check',
        message: 'Review active WIP projects with past supply target dates in the Projects tab.',
        read: false,
        date: toISODate(new Date()),
      },
      {
        id: 'n2',
        title: '6-Month Forecast Updated',
        message: 'Weighted leads and secured project balances synced across FY2027.',
        read: true,
        date: addDaysFromToday(-1),
      },
    ],
    settings: customSettings
      ? {
          ...customSettings,
          suppliers: activeSuppliers,
          users: activeUsers,
          rolePolicies: mergeRolePolicies(customSettings.rolePolicies),
        }
      : {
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

export function loadCRMState(): CRMState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CRMState>;
      const def = createDefaultState();
      const merged: CRMState = {
        ...def,
        ...parsed,
        privacyBlur: true,
        settings: {
          ...def.settings,
          ...(parsed.settings || {}),
          rolePolicies: mergeRolePolicies(parsed.settings?.rolePolicies),
        },
      };
      if (!Array.isArray(merged.settings.users) || !merged.settings.users.length) {
        merged.settings.users = [...DEFAULT_USERS];
      }
      if (!Array.isArray(merged.settings.suppliers) || !merged.settings.suppliers.length) {
        merged.settings.suppliers = [...DEFAULT_SUPPLIERS];
      }
      if (!Array.isArray(merged.projects) || !merged.projects.length) {
        merged.projects = generateHundredDemoRecords(
          merged.settings.suppliers,
          merged.settings.users
        );
      } else {
        const hasUnrepresentedSupplier = merged.settings.suppliers.some(
          (sup) => !merged.projects.some((r) => r.supplier === sup)
        );
        if (hasUnrepresentedSupplier) {
          merged.projects = syncDemoRecordsWithSuppliers(
            merged.projects,
            merged.settings.suppliers
          );
        }
      }
      merged.projects = merged.projects.map((r) => {
        const st = formatStageDisplay(r.stage);
        if (st === 'Lost' || (r.type === 'project' && st === 'Completed')) {
          return { ...r, archived: true };
        }
        return r;
      });
      return merged;
    }

    // First run on v10: seed refreshed v10 demo records while preserving user UI/map preferences from v9
    const prevRaw = localStorage.getItem(PREV_STORAGE_KEY);
    if (prevRaw) {
      const prev = JSON.parse(prevRaw) as Partial<CRMState>;
      const prevSuppliers =
        Array.isArray(prev.settings?.suppliers) && prev.settings.suppliers.length
          ? prev.settings.suppliers
          : [...DEFAULT_SUPPLIERS];
      const def = createDefaultState();
      const upgraded: CRMState = {
        ...def,
        darkMode: typeof prev.darkMode === 'boolean' ? prev.darkMode : def.darkMode,
        privacyBlur: true,
        reportOrientation: prev.reportOrientation || def.reportOrientation,
        projects: generateHundredDemoRecords(prevSuppliers, def.settings.users),
        settings: {
          ...def.settings,
          suppliers: prevSuppliers,
          customLogo: prev.settings?.customLogo ?? def.settings.customLogo,
          mapProvider: prev.settings?.mapProvider ?? def.settings.mapProvider,
          mapApiKey: prev.settings?.mapApiKey ?? def.settings.mapApiKey,
          mapStyle: prev.settings?.mapStyle ?? def.settings.mapStyle,
          mapCustomUrl: prev.settings?.mapCustomUrl ?? def.settings.mapCustomUrl,
          adminPasscode: prev.settings?.adminPasscode || def.settings.adminPasscode,
          rolePolicies: mergeRolePolicies(prev.settings?.rolePolicies),
        },
      };
      saveCRMState(upgraded);
      return upgraded;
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

export function escapeHTML(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
