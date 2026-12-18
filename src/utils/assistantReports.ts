import type {
  CRMRecord,
  CRMSettings,
  CRMTask,
  CRMUser,
  ProjectCallOff,
  ReportPresetId,
  RolePermissionProfile,
  TailoredReportConfig,
  TailoredReportFocus,
  TailoredReportResult,
} from '../types/crm';
import {
  canUserViewRecord,
  escapeHTML,
  formatStageDisplay,
  formatZAR,
  getProjectCallOffMetrics,
  getRecordFinancialYear,
  getStageLabel,
  getTodayISODate,
  isProjectOverdue,
  isTaskAssignedTo,
} from '../data/crmData';

const MONTH_MAP: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sept: 9,
  sep: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

const FULL_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const GENERIC_SUPPLIER_TOKENS = new Set([
  'sa',
  'pty',
  'ltd',
  'group',
  'systems',
  'building',
  'insulation',
  'extrusions',
  'glass',
  'south',
  'africa',
]);

const QUERY_STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'all',
  'are',
  'as',
  'at',
  'audit',
  'build',
  'by',
  'call',
  'calloff',
  'calloffs',
  'call-off',
  'call-offs',
  'can',
  'completed',
  'consultant',
  'consultants',
  'create',
  'current',
  'data',
  'date',
  'dates',
  'deal',
  'deals',
  'deliver',
  'delivered',
  'deliveries',
  'delivery',
  'dispatch',
  'due',
  'export',
  'find',
  'follow',
  'followup',
  'followups',
  'follow-up',
  'follow-ups',
  'for',
  'forecast',
  'from',
  'full',
  'fy',
  'generate',
  'give',
  'in',
  'into',
  'is',
  'item',
  'items',
  'last',
  'late',
  'lead',
  'leads',
  'list',
  'lost',
  'make',
  'me',
  'month',
  'monthly',
  'my',
  'negotiating',
  'negotiation',
  'negotiations',
  'next',
  'notes',
  'of',
  'on',
  'only',
  'open',
  'or',
  'overdue',
  'overview',
  'performance',
  'pipeline',
  'please',
  'print',
  'project',
  'projects',
  'projection',
  'pull',
  'quarter',
  'recent',
  'recently',
  'record',
  'records',
  'rep',
  'report',
  'reports',
  'reps',
  'run',
  'sales',
  'schedule',
  'scheduled',
  'search',
  'see',
  'show',
  'spec',
  'specification',
  'stage',
  'stats',
  'statistics',
  'status',
  'summary',
  'supplied',
  'supplier',
  'suppliers',
  'supply',
  'tailor',
  'tailored',
  'target',
  'task',
  'tasks',
  'team',
  'tender',
  'tenders',
  'the',
  'this',
  'to',
  'want',
  'weighted',
  'wip',
  'with',
  'year',
  'archive',
  'archived',
]);

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getMonthRange(year: number, month1To12: number): {
  start: string;
  end: string;
  monthKey: string;
  label: string;
} {
  const lastDay = new Date(year, month1To12, 0).getDate();
  const monthKey = `${year}-${pad2(month1To12)}`;
  return {
    start: `${monthKey}-01`,
    end: `${monthKey}-${pad2(lastDay)}`,
    monthKey,
    label: `${FULL_MONTH_NAMES[month1To12 - 1]} ${year}`,
  };
}

export function isIsoDateInRange(isoDate: string | undefined, start?: string, end?: string): boolean {
  const d = String(isoDate || '').trim().slice(0, 10);
  if (!d) return false;
  if (start && d < start) return false;
  if (end && d > end) return false;
  return true;
}

export function getCallOffsInPeriod(
  rec: Pick<CRMRecord, 'callOffsEnabled' | 'callOffs'>,
  start?: string,
  end?: string
): ProjectCallOff[] {
  if (!rec.callOffsEnabled || !Array.isArray(rec.callOffs)) return [];
  if (!start && !end) return rec.callOffs;
  return rec.callOffs.filter(
    (c) => isIsoDateInRange(c.date, start, end) || isIsoDateInRange(c.delNoteDate, start, end)
  );
}

export function recordMatchesPeriod(
  rec: Pick<CRMRecord, 'targetDate' | 'callOffsEnabled' | 'callOffs'>,
  start?: string,
  end?: string
): boolean {
  if (!start && !end) return true;
  if (isIsoDateInRange(rec.targetDate, start, end)) return true;
  return getCallOffsInPeriod(rec, start, end).length > 0;
}

export function recordMatchesSearchTerm(rec: CRMRecord, searchTerm?: string): boolean {
  const q = String(searchTerm || '').trim().toLowerCase();
  if (!q) return true;
  const hay = `${rec.ref} ${rec.name} ${rec.client} ${rec.location} ${rec.supplier} ${rec.rep} ${rec.notes}`.toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.every((t) => hay.includes(t));
}

export function getRecordPeriodSupplyValue(
  rec: CRMRecord,
  start?: string,
  end?: string
): {
  periodValue: number;
  callOffsInPeriod: ProjectCallOff[];
} {
  if (!start && !end) {
    return {
      periodValue: Number(rec.value) || 0,
      callOffsInPeriod: rec.callOffsEnabled && Array.isArray(rec.callOffs) ? rec.callOffs : [],
    };
  }
  const matchingCallOffs = getCallOffsInPeriod(rec, start, end);
  if (rec.callOffsEnabled && matchingCallOffs.length > 0) {
    return {
      periodValue: matchingCallOffs.reduce((s, c) => s + (Number(c.value) || 0), 0),
      callOffsInPeriod: matchingCallOffs,
    };
  }
  return {
    periodValue: isIsoDateInRange(rec.targetDate, start, end) ? Number(rec.value) || 0 : 0,
    callOffsInPeriod: [],
  };
}

function normalizeTwoDigitYear(rawYear: string): number {
  const num = parseInt(rawYear, 10);
  if (rawYear.length === 4) return num;
  return 2000 + num;
}

export function isReportSearchIntent(
  query: string,
  settings: CRMSettings,
  records: CRMRecord[]
): boolean {
  const lower = query.toLowerCase().trim();
  if (!lower) return false;

  // Explicit task creation command remains task creation unless "report" is requested
  if (
    (lower.includes('auto-generate') ||
      lower.includes('create follow-up') ||
      lower.includes('generate priority follow-up')) &&
    !lower.includes('report')
  ) {
    return false;
  }

  const directKeywords = [
    'report',
    'supply',
    'supplied',
    'delivery',
    'deliveries',
    'dispatch',
    'schedule',
    'forecast',
    'weighted',
    'pipeline',
    'stats',
    'statistics',
    'audit',
    'archive',
    'wip',
    'tender',
    'spec',
    'negotiating',
    'negotiation',
    'projects',
    'leads',
    'fy20',
    'q1',
    'q2',
    'q3',
    'q4',
    'this month',
    'next month',
    'last month',
  ];

  if (directKeywords.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(lower))) {
    return true;
  }

  // Month / Year intent
  const monthNamesWithoutMay = Object.keys(MONTH_MAP).filter((m) => m !== 'may');
  const monthPattern = new RegExp(`\\b(${monthNamesWithoutMay.join('|')})\\b`, 'i');
  if (monthPattern.test(lower)) return true;
  if (/\bmay\s+20\d{2}\b|\b(?:in|for|of)\s+may\b/i.test(lower)) return true;
  if (/\b20\d{2}-\d{2}\b|\b20(2[4-9]|30)\b/.test(lower)) return true;

  // Supplier or consultant name in query
  if (findMatchedSupplier(lower, settings.suppliers)) return true;
  if (findMatchedRep(lower, settings.users)) return true;

  // Client or project location keyword present
  if (records.some((r) => r.location && lower.includes(r.location.toLowerCase()))) return true;

  return false;
}

function findMatchedSupplier(lower: string, suppliers: string[]): string | null {
  // Exact / full substring first
  for (const sup of suppliers) {
    if (lower.includes(sup.toLowerCase())) return sup;
  }
  // Distinctive token match
  for (const sup of suppliers) {
    const tokens = sup
      .toLowerCase()
      .split(/[\s\-/&]+/)
      .filter(Boolean)
      .filter((tok) => !GENERIC_SUPPLIER_TOKENS.has(tok));
    for (const tok of tokens) {
      if (tok.length < 2) continue;
      if (tok.length === 2 && !lower.includes(`${tok} `)) continue;
      const rx = new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (rx.test(lower)) return sup;
    }
  }
  return null;
}

function findMatchedRep(lower: string, users: CRMUser[]): string | null {
  for (const u of users) {
    const name = u.name.trim();
    if (!name) continue;
    const rx = new RegExp(`\\b${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (rx.test(lower)) return name;
  }
  return null;
}

export interface ReportParserContext {
  currentUser: CRMUser;
  perms: RolePermissionProfile;
  settings: CRMSettings;
  visibleAllRecords: CRMRecord[];
  visibleTasks: CRMTask[];
}

export function parseReportSearchIntent(
  rawQuery: string,
  ctx: ReportParserContext
): { config: TailoredReportConfig; scopeNotes: string[] } {
  const query = rawQuery.trim();
  const lower = query.toLowerCase();
  const scopeNotes: string[] = [];
  const isOwnOnly = !ctx.perms.printAllConsultantsReports || ctx.perms.recordViewScope === 'own';
  const canViewArchived = ctx.perms.viewArchivedInReports;

  let workingText = lower;

  // 1. Parse Date / Month / Quarter / Year / Financial Year
  let periodStart: string | undefined;
  let periodEnd: string | undefined;
  let periodLabel: string | undefined;
  let monthKey: string | undefined;
  let fyFilter = 'ALL';

  // Financial Year: FY2027, FY 2027, FY27, 2026/27
  const fyMatch =
    workingText.match(/\bfy\s*[-/]?\s*(\d{2,4})\b/i) ||
    workingText.match(/\b(20\d{2})\s*\/\s*(\d{2,4})\b/i);
  if (fyMatch) {
    if (fyMatch[2]) {
      const endYr = normalizeTwoDigitYear(fyMatch[2]);
      fyFilter = `FY${endYr}`;
    } else {
      const yr = normalizeTwoDigitYear(fyMatch[1]);
      fyFilter = `FY${yr}`;
    }
    workingText = workingText.replace(fyMatch[0], ' ');
  }

  // ISO Year-Month: 2026-10
  const isoYmMatch = workingText.match(/\b(20\d{2})-(0[1-9]|1[0-2])\b/);
  if (isoYmMatch) {
    const yr = parseInt(isoYmMatch[1], 10);
    const mo = parseInt(isoYmMatch[2], 10);
    const range = getMonthRange(yr, mo);
    periodStart = range.start;
    periodEnd = range.end;
    monthKey = range.monthKey;
    periodLabel = range.label;
    workingText = workingText.replace(isoYmMatch[0], ' ');
  }

  // Month + Year or Year + Month (e.g., "October 2026", "Oct '26", "2026 October")
  if (!periodStart) {
    const monthKeys = Object.keys(MONTH_MAP).join('|');
    const monthYearRx = new RegExp(`\\b(${monthKeys})\\s+['’]?(20\\d{2}|\\d{2})\\b`, 'i');
    const yearMonthRx = new RegExp(`\\b(20\\d{2})\\s+(${monthKeys})\\b`, 'i');
    const m1 = workingText.match(monthYearRx);
    const m2 = !m1 ? workingText.match(yearMonthRx) : null;

    if (m1) {
      const mo = MONTH_MAP[m1[1].toLowerCase()];
      const yr = normalizeTwoDigitYear(m1[2]);
      const range = getMonthRange(yr, mo);
      periodStart = range.start;
      periodEnd = range.end;
      monthKey = range.monthKey;
      periodLabel = range.label;
      workingText = workingText.replace(m1[0], ' ');
    } else if (m2) {
      const yr = parseInt(m2[1], 10);
      const mo = MONTH_MAP[m2[2].toLowerCase()];
      const range = getMonthRange(yr, mo);
      periodStart = range.start;
      periodEnd = range.end;
      monthKey = range.monthKey;
      periodLabel = range.label;
      workingText = workingText.replace(m2[0], ' ');
    }
  }

  // Quarter (Q1-Q4 + optional Year)
  if (!periodStart) {
    const qMatch = workingText.match(/\bq([1-4])(?:\s+['’]?(20\d{2}|\d{2}))?\b/i);
    if (qMatch) {
      const q = parseInt(qMatch[1], 10);
      const yr = qMatch[2] ? normalizeTwoDigitYear(qMatch[2]) : new Date().getFullYear();
      const startMonth = (q - 1) * 3 + 1;
      const endMonth = startMonth + 2;
      const endLastDay = new Date(yr, endMonth, 0).getDate();
      periodStart = `${yr}-${pad2(startMonth)}-01`;
      periodEnd = `${yr}-${pad2(endMonth)}-${pad2(endLastDay)}`;
      periodLabel = `Q${q} ${yr}`;
      workingText = workingText.replace(qMatch[0], ' ');
    }
  }

  // Relative months
  if (!periodStart) {
    const now = new Date();
    if (/\bthis month\b|\bcurrent month\b/i.test(workingText)) {
      const range = getMonthRange(now.getFullYear(), now.getMonth() + 1);
      periodStart = range.start;
      periodEnd = range.end;
      monthKey = range.monthKey;
      periodLabel = range.label;
      workingText = workingText.replace(/\b(?:this|current) month\b/i, ' ');
    } else if (/\bnext month\b/i.test(workingText)) {
      const d = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      const range = getMonthRange(d.getFullYear(), d.getMonth() + 1);
      periodStart = range.start;
      periodEnd = range.end;
      monthKey = range.monthKey;
      periodLabel = range.label;
      workingText = workingText.replace(/\bnext month\b/i, ' ');
    } else if (/\blast month\b/i.test(workingText)) {
      const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const range = getMonthRange(d.getFullYear(), d.getMonth() + 1);
      periodStart = range.start;
      periodEnd = range.end;
      monthKey = range.monthKey;
      periodLabel = range.label;
      workingText = workingText.replace(/\blast month\b/i, ' ');
    }
  }

  // Month name without explicit year (avoid matching English verb "may" unless clearly a month)
  if (!periodStart) {
    const monthNamesWithoutMay = Object.keys(MONTH_MAP).filter((m) => m !== 'may');
    const singleMonthRx = new RegExp(`\\b(${monthNamesWithoutMay.join('|')})\\b`, 'i');
    const mayContextRx = /\b(?:in|for|of)\s+(may)\b|^(may)\b/i;
    const mSingle = workingText.match(singleMonthRx) || workingText.match(mayContextRx);
    if (mSingle) {
      const monthWord = (mSingle[1] || mSingle[2]).toLowerCase();
      const mo = MONTH_MAP[monthWord];
      const now = new Date();
      const curYear = now.getFullYear();
      const curMonthKey = `${curYear}-${pad2(mo)}`;
      const nextMonthKey = `${curYear + 1}-${pad2(mo)}`;
      const hasCurYearRecords = ctx.visibleAllRecords.some(
        (r) =>
          String(r.targetDate || '').startsWith(curMonthKey) ||
          (r.callOffsEnabled &&
            (r.callOffs || []).some(
              (c) =>
                String(c.date || '').startsWith(curMonthKey) ||
                String(c.delNoteDate || '').startsWith(curMonthKey)
            ))
      );
      const hasNextYearRecords = ctx.visibleAllRecords.some(
        (r) =>
          String(r.targetDate || '').startsWith(nextMonthKey) ||
          (r.callOffsEnabled &&
            (r.callOffs || []).some(
              (c) =>
                String(c.date || '').startsWith(nextMonthKey) ||
                String(c.delNoteDate || '').startsWith(nextMonthKey)
            ))
      );
      const chosenYear =
        mo >= now.getMonth() + 1 || hasCurYearRecords || !hasNextYearRecords ? curYear : curYear + 1;
      const range = getMonthRange(chosenYear, mo);
      periodStart = range.start;
      periodEnd = range.end;
      monthKey = range.monthKey;
      periodLabel = range.label;
      workingText = workingText.replace(mSingle[0], ' ');
    }
  }

  // Standalone Year (e.g., "2026 Supply report")
  if (!periodStart && fyFilter === 'ALL') {
    const yrMatch = workingText.match(/\b(202[4-9]|2030)\b/);
    if (yrMatch) {
      const yr = parseInt(yrMatch[1], 10);
      periodStart = `${yr}-01-01`;
      periodEnd = `${yr}-12-31`;
      periodLabel = String(yr);
      workingText = workingText.replace(yrMatch[0], ' ');
    }
  }

  // 2. Match Supplier & Sales Rep
  const matchedSupplier = findMatchedSupplier(lower, ctx.settings.suppliers);
  if (matchedSupplier) {
    matchedSupplier
      .toLowerCase()
      .split(/[\s\-/&]+/)
      .filter(Boolean)
      .forEach((tok) => {
        workingText = workingText.replace(
          new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'),
          ' '
        );
      });
  }

  const matchedRep = findMatchedRep(lower, ctx.settings.users);
  let repFilter = isOwnOnly ? ctx.currentUser.name : 'ALL';
  if (matchedRep) {
    workingText = workingText.replace(
      new RegExp(`\\b${matchedRep.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'),
      ' '
    );
    if (isOwnOnly && matchedRep.toLowerCase() !== ctx.currentUser.name.toLowerCase()) {
      scopeNotes.push(
        `Your role restricts reports to ${ctx.currentUser.name}'s own records instead of ${matchedRep}.`
      );
    } else {
      repFilter = matchedRep;
    }
  }

  // 3. Determine Focus, Preset, Stage Filter, and Scope Checkboxes
  let focus: TailoredReportFocus = 'pipeline';
  let preset: ReportPresetId = 'schedule';
  let incLeads = true;
  let incProjects = true;
  let incSupplied = true;
  let incArchivedAdmin = false;
  let stageFilter = 'ALL';
  let taskStatusFilter: 'ALL' | 'OPEN' | 'OVERDUE' | 'DONE' = 'ALL';
  let groupBy: 'NONE' | 'stage' | 'rep' | 'supplier' | 'fy' = 'NONE';

  const asksOverdue = /\boverdue\b|\bpast[- ]due\b|\blate\b/i.test(lower);
  const asksTasks = /\btasks?\b|\bfollow[- ]?ups?\b/i.test(lower);
  const asksForecast = /\bforecast\b|\bprojection\b|\b6[- ]?month\b|\b6m\b/i.test(lower);
  const asksWeighted = /\bweighted\b/i.test(lower);
  const asksRepStats =
    /\brep\s*stats\b|\bconsultant\s*stats\b|\bperformance\b|\bwin\s*rate\b|\bcommission\b/i.test(
      lower
    );
  const asksArchive = /\barchive\b|\barchived\b|\baudit\b|\blost\b/i.test(lower);
  const asksSupply =
    /\bsupply\b|\bsupplied\b|\bdelivery\b|\bdeliveries\b|\bcall[- ]?offs?\b|\bdispatch\b/i.test(
      lower
    );
  const asksProjectsOnly = /\bprojects?\b|\bwip\b/i.test(lower) && !/\bleads?\b|\bpipeline\b/i.test(lower);
  const asksLeadsOnly =
    (/\bleads?\b/i.test(lower) || /\bspec\b|\btender\b|\bnegotiat/i.test(lower)) &&
    !asksSupply &&
    !asksProjectsOnly;
  const asksPipelineStats = /\bpipeline\s*stats\b|\bstage\s*stats\b|\bstage\s*distribution\b/i.test(
    lower
  );

  // Explicit stage intent
  if (/\bspec\b|\bspecification\b/i.test(lower)) stageFilter = 'Spec';
  else if (/\btender\b|\btenders\b/i.test(lower)) stageFilter = 'Tender';
  else if (/\bnegotiat/i.test(lower)) stageFilter = 'Negotiating';
  else if (/\bwip\b/i.test(lower) && !asksOverdue) stageFilter = 'WIP';
  else if (/\bsupplied\b/i.test(lower) && !/\bsupply\b/i.test(lower)) stageFilter = 'Supplied';
  else if (/\bcompleted\b/i.test(lower)) stageFilter = 'Completed';
  else if (/\blost\b/i.test(lower)) {
    if (canViewArchived) {
      stageFilter = 'Lost';
      incArchivedAdmin = true;
    } else {
      scopeNotes.push('Lost / archived deals are hidden for your role.');
    }
  }

  if (asksTasks && !asksOverdue) {
    focus = 'tasks';
    preset = 'tasks';
    if (/\bcompleted\b|\bdone\b/i.test(lower)) taskStatusFilter = 'DONE';
    else if (/\bopen\b|\bpending\b/i.test(lower)) taskStatusFilter = 'OPEN';
  } else if (asksTasks && asksOverdue) {
    focus = 'tasks';
    preset = 'tasks';
    taskStatusFilter = 'OVERDUE';
  } else if (asksOverdue && !asksSupply) {
    focus = 'overdue';
    preset = 'overdue';
    incLeads = false;
    incProjects = true;
    incSupplied = false;
  } else if (asksArchive) {
    if (canViewArchived) {
      focus = 'archive';
      preset = 'admin_audit';
      incArchivedAdmin = true;
      incLeads = false;
      incProjects = false;
      incSupplied = true;
    } else {
      focus = 'pipeline';
      preset = 'schedule';
      scopeNotes.push('Archive audit is only available to Admin roles; showing active pipeline instead.');
    }
  } else if (asksWeighted) {
    focus = 'weighted_leads';
    preset = 'weighted_forecast';
    incLeads = true;
    incProjects = false;
    incSupplied = false;
  } else if (asksForecast && !periodStart) {
    focus = 'forecast';
    preset = 'forecast_6m';
  } else if (asksPipelineStats) {
    focus = 'pipeline';
    preset = 'pipeline_stats';
  } else if (asksRepStats) {
    focus = 'rep_stats';
    preset = 'rep_stats';
  } else if (asksSupply) {
    focus = 'supply';
    preset = 'schedule';
    incLeads = false;
    incProjects = true;
    incSupplied = true;
    if (stageFilter === 'Completed' && canViewArchived) {
      incArchivedAdmin = true;
    }
  } else if (asksProjectsOnly) {
    focus = 'project_stats';
    preset = periodStart ? 'schedule' : 'project_stats';
    incLeads = false;
    incProjects = true;
    incSupplied = true;
  } else if (asksLeadsOnly) {
    focus = 'pipeline';
    preset = 'schedule';
    incLeads = true;
    incProjects = false;
    incSupplied = false;
  } else if (asksForecast && periodStart) {
    focus = 'pipeline';
    preset = 'schedule';
    incLeads = true;
    incProjects = true;
    incSupplied = false;
  }

  // Grouping cues (e.g., "grouped by supplier", "by consultant")
  if (/\bby supplier\b|\bgroup(?:ed)? by supplier\b/i.test(lower)) groupBy = 'supplier';
  else if (/\bby (?:rep|consultant)\b|\bgroup(?:ed)? by (?:rep|consultant)\b/i.test(lower) && !isOwnOnly)
    groupBy = 'rep';
  else if (/\bby stage\b|\bgroup(?:ed)? by stage\b/i.test(lower)) groupBy = 'stage';
  else if (/\bby (?:fy|financial year)\b/i.test(lower)) groupBy = 'fy';

  // 4. Residual search keywords (e.g., location, client, project ref/name)
  const residualTokens = workingText
    .replace(/[^a-z0-9\s-]/gi, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !QUERY_STOP_WORDS.has(t));
  const searchTerm = residualTokens.length > 0 ? residualTokens.join(' ') : undefined;

  // 5. Build clean Title & Subtitle
  const titleParts: string[] = [];
  if (periodLabel) titleParts.push(periodLabel);
  else if (fyFilter !== 'ALL') titleParts.push(fyFilter);

  if (matchedSupplier) titleParts.push(matchedSupplier);

  if (focus === 'supply') titleParts.push('Supply Report');
  else if (focus === 'overdue') titleParts.push('Overdue WIP Report');
  else if (focus === 'tasks') titleParts.push(taskStatusFilter === 'OVERDUE' ? 'Overdue Tasks Report' : 'Tasks Report');
  else if (focus === 'forecast') titleParts.push('6-Month Forecast');
  else if (focus === 'weighted_leads') titleParts.push('Weighted Leads Report');
  else if (focus === 'rep_stats') titleParts.push('Sales Rep Performance');
  else if (focus === 'project_stats') titleParts.push('Project Delivery Report');
  else if (focus === 'archive') titleParts.push('Archive Governance Audit');
  else if (stageFilter !== 'ALL') titleParts.push(`${getStageLabel(stageFilter)} Report`);
  else titleParts.push('Pipeline & Delivery Report');

  if (repFilter !== 'ALL' && !isOwnOnly) {
    titleParts.push(`— ${repFilter}`);
  }

  const subtitleParts: string[] = ['Assistant Tailored Report'];
  if (periodLabel) subtitleParts.push(`Period: ${periodLabel}`);
  if (fyFilter !== 'ALL') subtitleParts.push(`FY: ${fyFilter}`);
  if (stageFilter !== 'ALL') subtitleParts.push(`Stage: ${getStageLabel(stageFilter)}`);
  else if (focus === 'supply') subtitleParts.push('Scope: WIP Call-Offs, Supplied & Scheduled Deliveries');
  if (matchedSupplier) subtitleParts.push(`Supplier: ${matchedSupplier}`);
  if (repFilter !== 'ALL') subtitleParts.push(`Consultant: ${repFilter}`);
  if (searchTerm) subtitleParts.push(`Match: "${searchTerm}"`);

  return {
    config: {
      id: 'tr_' + Date.now(),
      query,
      preset,
      focus,
      title: titleParts.join(' '),
      subtitle: subtitleParts.join(' · '),
      periodStart,
      periodEnd,
      periodLabel,
      monthKey,
      incLeads,
      incProjects,
      incSupplied,
      incArchivedAdmin,
      stageFilter,
      repFilter,
      supplierFilter: matchedSupplier || 'ALL',
      fyFilter,
      taskStatusFilter,
      groupBy,
      searchTerm,
    },
    scopeNotes,
  };
}

export function filterRecordsForConfig(
  records: CRMRecord[],
  config: TailoredReportConfig,
  perms: RolePermissionProfile,
  currentUser: CRMUser
): CRMRecord[] {
  const isOwnOnly = !perms.printAllConsultantsReports || perms.recordViewScope === 'own';
  const canViewArchived = perms.viewArchivedInReports;
  const effectiveRep = isOwnOnly ? currentUser.name : config.repFilter;

  return records.filter((r) => {
    if (effectiveRep !== 'ALL' && !canUserViewRecord(r, effectiveRep, 'own')) return false;
    if (config.supplierFilter !== 'ALL' && r.supplier !== config.supplierFilter) return false;
    if (config.fyFilter !== 'ALL' && getRecordFinancialYear(r) !== config.fyFilter) return false;
    if (!recordMatchesPeriod(r, config.periodStart, config.periodEnd)) return false;
    if (!recordMatchesSearchTerm(r, config.searchTerm)) return false;

    const st = formatStageDisplay(r.stage);
    if (config.preset === 'admin_audit' && canViewArchived) {
      if (!r.archived && st !== 'Lost' && st !== 'Completed') return false;
      if (config.stageFilter !== 'ALL' && st !== config.stageFilter) return false;
      return true;
    }

    if (config.preset === 'overdue') {
      return isProjectOverdue(r);
    }

    if (!canViewArchived || !config.incArchivedAdmin) {
      if (st === 'Lost') return false;
      if (r.archived && st !== 'Completed') return false;
    }

    if (r.type === 'lead' && !config.incLeads) return false;
    if (r.type === 'project' && st === 'WIP' && !config.incProjects) return false;
    if (
      r.type === 'project' &&
      (st === 'Supplied' || st === 'Completed') &&
      !config.incSupplied
    ) {
      return false;
    }
    if (config.stageFilter !== 'ALL' && st !== config.stageFilter) return false;
    return true;
  });
}

export function evaluateTailoredReport(
  config: TailoredReportConfig,
  scopeNotes: string[],
  ctx: ReportParserContext
): TailoredReportResult {
  const today = getTodayISODate();
  const isOwnOnly = !ctx.perms.printAllConsultantsReports || ctx.perms.recordViewScope === 'own';
  const effectiveRep = isOwnOnly ? ctx.currentUser.name : config.repFilter;

  const appliedFilters: string[] = [];
  if (config.periodLabel) appliedFilters.push(`Period: ${config.periodLabel}`);
  if (config.fyFilter !== 'ALL') appliedFilters.push(`FY: ${config.fyFilter}`);
  if (config.focus === 'supply') appliedFilters.push('Scope: Supply & Call-Offs');
  else if (config.stageFilter !== 'ALL')
    appliedFilters.push(`Stage: ${getStageLabel(config.stageFilter)}`);
  if (config.supplierFilter !== 'ALL') appliedFilters.push(`Supplier: ${config.supplierFilter}`);
  if (effectiveRep !== 'ALL') appliedFilters.push(`Consultant: ${effectiveRep}`);
  if (config.searchTerm) appliedFilters.push(`Filter: "${config.searchTerm}"`);

  if (config.preset === 'tasks') {
    const matchedTasks = ctx.visibleTasks.filter((t) => {
      if (effectiveRep !== 'ALL' && !isTaskAssignedTo(t, effectiveRep)) return false;
      if (config.periodStart || config.periodEnd) {
        if (!isIsoDateInRange(t.dueDate, config.periodStart, config.periodEnd)) return false;
      }
      if (config.searchTerm) {
        const q = config.searchTerm.toLowerCase();
        if (!`${t.text} ${t.assignee} ${t.source}`.toLowerCase().includes(q)) return false;
      }
      const isOver = !t.done && Boolean(t.dueDate && t.dueDate < today);
      if (config.taskStatusFilter === 'OPEN' && t.done) return false;
      if (config.taskStatusFilter === 'OVERDUE' && !isOver) return false;
      if (config.taskStatusFilter === 'DONE' && !t.done) return false;
      return true;
    });

    const overdueCount = matchedTasks.filter(
      (t) => !t.done && Boolean(t.dueDate && t.dueDate < today)
    ).length;

    return {
      config,
      scopeNotes,
      appliedFilters,
      recordCount: matchedTasks.length,
      callOffCountInPeriod: 0,
      primaryMetricLabel: 'Matching Tasks',
      primaryMetricValue: matchedTasks.length,
      secondaryMetricLabel: 'Overdue Tasks',
      secondaryMetricValue: overdueCount,
      items: [],
      matchedTasksCount: matchedTasks.length,
      matchedTaskPreview: matchedTasks.slice(0, 6).map((t) => ({
        id: t.id,
        text: t.text,
        assignee: t.assignee || 'Unassigned',
        dueDate: t.dueDate || '—',
        status: t.done ? 'Completed' : t.dueDate && t.dueDate < today ? 'Overdue' : 'Open',
      })),
    };
  }

  const matchedRecords = filterRecordsForConfig(
    ctx.visibleAllRecords,
    config,
    ctx.perms,
    ctx.currentUser
  );

  let callOffCountInPeriod = 0;
  let periodTotal = 0;
  let contractTotal = 0;
  let securedTotal = 0;

  const items = matchedRecords
    .map((r) => {
      const co = getProjectCallOffMetrics(r);
      const periodMetrics = getRecordPeriodSupplyValue(r, config.periodStart, config.periodEnd);
      callOffCountInPeriod += periodMetrics.callOffsInPeriod.length;
      periodTotal += periodMetrics.periodValue;
      contractTotal += Number(r.value) || 0;
      securedTotal += co.securedRevenue;

      const dateDisplay =
        periodMetrics.callOffsInPeriod.length > 0
          ? periodMetrics.callOffsInPeriod
              .map((c) => c.delNoteDate || c.date)
              .filter(Boolean)
              .sort()[0] || r.targetDate
          : r.targetDate;

      const callOffSummary =
        periodMetrics.callOffsInPeriod.length > 0
          ? `${periodMetrics.callOffsInPeriod.length} call-off${
              periodMetrics.callOffsInPeriod.length === 1 ? '' : 's'
            } in period`
          : undefined;

      return {
        id: r.id,
        ref: r.ref,
        type: r.type,
        title: r.name,
        subtitle: `${r.client} · ${r.supplier} · ${r.rep}`,
        stageLabel: getStageLabel(r.stage),
        date: dateDisplay,
        value: Number(r.value) || 0,
        periodValue:
          config.periodStart || config.periodEnd ? periodMetrics.periodValue : undefined,
        callOffSummary,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const usePeriodTotal = Boolean(config.periodStart || config.periodEnd) && config.focus === 'supply';
  const weightedTotal = matchedRecords.reduce(
    (s, r) => s + (Number(r.value) || 0) * ((Number(r.probability) || 0) / 100),
    0
  );

  let primaryMetricLabel = 'Gross Value';
  let primaryMetricValue = contractTotal;
  let secondaryMetricLabel: string | undefined = 'Secured Revenue';
  let secondaryMetricValue: number | undefined = securedTotal;

  if (usePeriodTotal) {
    primaryMetricLabel = `${config.periodLabel || 'Period'} Supply Value`;
    primaryMetricValue = periodTotal;
    secondaryMetricLabel = 'Full Contract Book';
    secondaryMetricValue = contractTotal;
  } else if (config.focus === 'weighted_leads') {
    primaryMetricLabel = 'Weighted Lead Value';
    primaryMetricValue = weightedTotal;
    secondaryMetricLabel = 'Gross Lead Value';
    secondaryMetricValue = contractTotal;
  } else if (config.focus === 'overdue') {
    primaryMetricLabel = 'At-Risk WIP Balance';
    primaryMetricValue = matchedRecords.reduce((s, r) => {
      const co = getProjectCallOffMetrics(r);
      return s + (co.enabled ? co.balance : Number(r.value) || 0);
    }, 0);
    secondaryMetricLabel = 'Secured Revenue';
    secondaryMetricValue = securedTotal;
  }

  return {
    config,
    scopeNotes,
    appliedFilters,
    recordCount: matchedRecords.length,
    callOffCountInPeriod,
    primaryMetricLabel,
    primaryMetricValue,
    secondaryMetricLabel,
    secondaryMetricValue,
    items,
  };
}

export function buildTailoredReportPrintHtml(
  config: TailoredReportConfig,
  ctx: ReportParserContext
): string {
  const formatPrintMoney = (v: number | string | undefined) =>
    ctx.perms.canSeeFinancials ? formatZAR(v) : 'Restricted';
  const today = getTodayISODate();
  const logoSrc = (ctx.settings.customLogo || '').trim();
  const result = evaluateTailoredReport(config, [], ctx);

  let tableHtml = '';
  if (config.preset === 'tasks') {
    const isOwnOnly = !ctx.perms.printAllConsultantsReports || ctx.perms.recordViewScope === 'own';
    const effectiveRep = isOwnOnly ? ctx.currentUser.name : config.repFilter;
    const tasks = ctx.visibleTasks.filter((t) => {
      if (effectiveRep !== 'ALL' && !isTaskAssignedTo(t, effectiveRep)) return false;
      if (
        (config.periodStart || config.periodEnd) &&
        !isIsoDateInRange(t.dueDate, config.periodStart, config.periodEnd)
      ) {
        return false;
      }
      const isOver = !t.done && Boolean(t.dueDate && t.dueDate < today);
      if (config.taskStatusFilter === 'OPEN' && t.done) return false;
      if (config.taskStatusFilter === 'OVERDUE' && !isOver) return false;
      if (config.taskStatusFilter === 'DONE' && !t.done) return false;
      return true;
    });

    tableHtml = `
      <table>
        <thead><tr style="background:#f1f5f9;"><th>Task Description</th><th class="print-nowrap">Source</th><th class="print-nowrap">Assignee</th><th class="print-nowrap">Priority</th><th class="print-nowrap">Due Date</th><th class="print-nowrap">Status</th></tr></thead>
        <tbody>${tasks
          .map(
            (t) =>
              `<tr><td><strong>${escapeHTML(t.text)}</strong></td><td class="print-nowrap">${escapeHTML(t.source || 'Manual')}</td><td class="print-nowrap">${escapeHTML(t.assignee || 'Unassigned')}</td><td class="print-nowrap">${escapeHTML(t.priority || 'Normal')}</td><td class="print-nowrap" style="font-family:monospace;">${escapeHTML(t.dueDate || '—')}</td><td class="print-nowrap">${t.done ? 'Completed' : t.dueDate && t.dueDate < today ? 'Overdue' : 'Open'}</td></tr>`
          )
          .join('')}</tbody>
      </table>`;
  } else {
    const rows = filterRecordsForConfig(
      ctx.visibleAllRecords,
      config,
      ctx.perms,
      ctx.currentUser
    );
    const showPeriodCol = Boolean(config.periodStart || config.periodEnd);

    tableHtml = `
      <table>
        <thead>
          <tr style="background:#f1f5f9;">
            <th class="print-nowrap">Ref #</th>
            <th>Project &amp; Client</th>
            <th class="print-nowrap">Stage</th>
            <th class="print-nowrap">Supplier</th>
            <th class="print-nowrap">Consultant</th>
            <th class="print-nowrap">Target / Call-Off Date</th>
            ${
              showPeriodCol
                ? `<th class="print-nowrap" style="text-align:right;">${escapeHTML(config.periodLabel || 'Period')} Value</th>`
                : ''
            }
            <th class="print-nowrap" style="text-align:right;">Contract &amp; Secured (ZAR)</th>
          </tr>
        </thead>
        <tbody>
          ${
            rows.length > 0
              ? rows
                  .map((r) => {
                    const co = getProjectCallOffMetrics(r);
                    const pm = getRecordPeriodSupplyValue(r, config.periodStart, config.periodEnd);
                    const dateTxt =
                      pm.callOffsInPeriod.length > 0
                        ? pm.callOffsInPeriod.map((c) => `${c.ref}: ${c.delNoteDate || c.date}`).join('<br/>')
                        : escapeHTML(r.targetDate);
                    const secNote =
                      r.type === 'project' && co.enabled
                        ? `<br/><span style="font-size:8.5px;color:#059669;">Secured: ${formatPrintMoney(co.securedRevenue)} · Bal: ${formatPrintMoney(co.balance)}</span>`
                        : '';
                    return `
                      <tr>
                        <td class="print-nowrap" style="font-family:monospace;">${escapeHTML(r.ref)}</td>
                        <td><strong>${escapeHTML(r.name)}</strong><br/>${escapeHTML(r.client)}</td>
                        <td class="print-nowrap">${escapeHTML(getStageLabel(r.stage))}</td>
                        <td class="print-nowrap">${escapeHTML(r.supplier)}</td>
                        <td class="print-nowrap">${escapeHTML(r.rep)}</td>
                        <td class="print-nowrap" style="font-family:monospace;">${dateTxt}</td>
                        ${
                          showPeriodCol
                            ? `<td class="print-nowrap" style="text-align:right;font-family:monospace;font-weight:800;">${formatPrintMoney(pm.periodValue)}</td>`
                            : ''
                        }
                        <td class="print-nowrap" style="text-align:right;font-family:monospace;">${formatPrintMoney(r.value)}${secNote}</td>
                      </tr>`;
                  })
                  .join('')
              : `<tr><td colspan="${showPeriodCol ? 8 : 7}" style="text-align:center;padding:18px;color:#64748b;">No records matched this report scope.</td></tr>`
          }
        </tbody>
      </table>`;
  }

  const summaryVal =
    config.preset === 'tasks'
      ? String(result.recordCount)
      : formatPrintMoney(result.primaryMetricValue);

  return `
    <div style="margin-bottom:14px;border-bottom:2px solid #0f172a;padding-bottom:10px;display:flex;justify-content:space-between;align-items:flex-end;">
      <div>
        ${logoSrc ? `<img src="${escapeHTML(logoSrc)}" alt="Logo" style="max-height:60px;width:auto;margin-bottom:6px;" />` : ''}
        <div style="font-size:18px;font-weight:900;">${escapeHTML(config.title)}</div>
        <div style="font-size:11px;color:#475569;">${escapeHTML(config.subtitle)}</div>
      </div>
      <div style="text-align:right;font-size:10px;">
        <div><strong>Generated:</strong> ${escapeHTML(today)} · <strong>User:</strong> ${escapeHTML(ctx.currentUser.name)} (${escapeHTML(ctx.currentUser.role)})</div>
        <div><strong>${escapeHTML(result.primaryMetricLabel)}:</strong> ${escapeHTML(summaryVal)}</div>
      </div>
    </div>
    ${tableHtml}
  `;
}

export function buildTailoredReportCsv(
  config: TailoredReportConfig,
  ctx: ReportParserContext
): { filename: string; csv: string } {
  const today = getTodayISODate();
  let headers: string[] = [];
  let rows: Array<Array<string | number>> = [];

  if (config.preset === 'tasks') {
    const isOwnOnly = !ctx.perms.printAllConsultantsReports || ctx.perms.recordViewScope === 'own';
    const effectiveRep = isOwnOnly ? ctx.currentUser.name : config.repFilter;
    const tasks = ctx.visibleTasks.filter((t) => {
      if (effectiveRep !== 'ALL' && !isTaskAssignedTo(t, effectiveRep)) return false;
      if (
        (config.periodStart || config.periodEnd) &&
        !isIsoDateInRange(t.dueDate, config.periodStart, config.periodEnd)
      ) {
        return false;
      }
      const isOver = !t.done && Boolean(t.dueDate && t.dueDate < today);
      if (config.taskStatusFilter === 'OPEN' && t.done) return false;
      if (config.taskStatusFilter === 'OVERDUE' && !isOver) return false;
      if (config.taskStatusFilter === 'DONE' && !t.done) return false;
      return true;
    });
    headers = ['Task', 'Source', 'Assignee', 'Priority', 'Due Date', 'Status'];
    rows = tasks.map((t) => [
      t.text,
      t.source || 'Manual',
      t.assignee || 'Unassigned',
      t.priority || 'Normal',
      t.dueDate || '',
      t.done ? 'Completed' : t.dueDate && t.dueDate < today ? 'Overdue' : 'Open',
    ]);
  } else {
    const matched = filterRecordsForConfig(
      ctx.visibleAllRecords,
      config,
      ctx.perms,
      ctx.currentUser
    );
    const hasPeriod = Boolean(config.periodStart || config.periodEnd);
    headers = hasPeriod
      ? [
          'Ref',
          'Type',
          'Project Name',
          'Client',
          'Location',
          'Stage',
          'Supplier',
          'Consultant',
          'Target Date',
          'Period Call-Offs',
          'Period Value ZAR',
          'Contract Value ZAR',
          'Secured Revenue ZAR',
        ]
      : [
          'Ref',
          'Type',
          'Project Name',
          'Client',
          'Location',
          'Stage',
          'Supplier',
          'Consultant',
          'Target Date',
          'FY',
          'Contract Value ZAR',
          'Secured Revenue ZAR',
        ];

    rows = matched.map((r) => {
      const co = getProjectCallOffMetrics(r);
      const pm = getRecordPeriodSupplyValue(r, config.periodStart, config.periodEnd);
      const val = ctx.perms.canSeeFinancials ? Math.round(Number(r.value) || 0) : 'Restricted';
      const sec = ctx.perms.canSeeFinancials ? Math.round(co.securedRevenue) : 'Restricted';
      const pVal = ctx.perms.canSeeFinancials ? Math.round(pm.periodValue) : 'Restricted';

      if (hasPeriod) {
        return [
          r.ref,
          r.type,
          r.name,
          r.client,
          r.location,
          getStageLabel(r.stage),
          r.supplier,
          r.rep,
          r.targetDate,
          pm.callOffsInPeriod.map((c) => `${c.ref} (${c.delNoteDate || c.date})`).join('; ') || 'Project Target',
          pVal,
          val,
          sec,
        ];
      }
      return [
        r.ref,
        r.type,
        r.name,
        r.client,
        r.location,
        getStageLabel(r.stage),
        r.supplier,
        r.rep,
        r.targetDate,
        getRecordFinancialYear(r),
        val,
        sec,
      ];
    });
  }

  const slug = config.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 48);

  const csvLines = [
    headers.join(','),
    ...rows.map((row) => row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')),
  ];

  return {
    filename: `Contract_CRM_${slug || 'tailored_report'}_${today}.csv`,
    csv: csvLines.join('\n'),
  };
}
