import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Briefcase,
  CheckSquare,
  FileSpreadsheet,
  Printer,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  CRMRecord,
  CRMSettings,
  CRMTask,
  CRMUser,
  ReportOrientation,
  RolePermissionProfile,
} from '../types/crm';
import {
  canUserViewRecord,
  escapeHTML,
  formatStageDisplay,
  formatZAR,
  getKnownFinancialYears,
  getProjectCallOffMetrics,
  getRecordFinancialYear,
  getStageLabel,
  getTodayISODate,
  isProjectOverdue,
  isTaskAssignedTo,
} from '../data/crmData';

type ReportPresetId =
  | 'schedule'
  | 'forecast_6m'
  | 'weighted_forecast'
  | 'pipeline_stats'
  | 'overdue'
  | 'tasks'
  | 'rep_stats'
  | 'project_stats'
  | 'admin_audit';

interface ReportsViewProps {
  currentUser: CRMUser;
  perms: RolePermissionProfile;
  settings: CRMSettings;
  reportOrientation: ReportOrientation;
  visibleAllRecords: CRMRecord[];
  visibleTasks: CRMTask[];
  onChangeOrientation: (orient: ReportOrientation) => void;
  onPrintHTML: (html: string, orientation: ReportOrientation) => void;
  onToast: (msg: string) => void;
}

interface PresetDef {
  id: ReportPresetId;
  label: string;
  category: string;
  defaultTitle: string;
  defaultSubtitle: string;
  adminOnly?: boolean;
  icon: React.ReactNode;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  currentUser,
  perms,
  settings,
  reportOrientation,
  visibleAllRecords,
  visibleTasks,
  onChangeOrientation,
  onPrintHTML,
  onToast,
}) => {
  const canViewArchived = perms.viewArchivedInReports;
  const isOwnReportsOnly = !perms.printAllConsultantsReports || perms.recordViewScope === 'own';
  const canPrint = perms.printReports;
  const canExportCsv = perms.exportCsv;
  const formatPrintMoney = (v: number | string | undefined) =>
    perms.canSeeFinancials ? formatZAR(v) : 'Restricted';
  const today = getTodayISODate();

  const PORTRAIT_MAX_COLUMNS = 6;
  const getPresetColumnCount = (presetId: ReportPresetId): number => {
    switch (presetId) {
      case 'forecast_6m':
      case 'pipeline_stats':
      case 'overdue':
      case 'tasks':
        return 6;
      case 'rep_stats':
        return 8;
      case 'project_stats':
      case 'schedule':
      case 'weighted_forecast':
      case 'admin_audit':
      default:
        return 7;
    }
  };

  const [activePreset, setActivePreset] = useState<ReportPresetId>('schedule');
  const [hasManualOrientation, setHasManualOrientation] = useState(false);
  const [builderVisible, setBuilderVisible] = useState(true);
  const [incLeads, setIncLeads] = useState(true);
  const [incProjects, setIncProjects] = useState(true);
  const [incSupplied, setIncSupplied] = useState(true);
  const [incArchivedAdmin, setIncArchivedAdmin] = useState(false);

  const [stageFilter, setStageFilter] = useState('ALL');
  const [repFilter, setRepFilter] = useState(isOwnReportsOnly ? currentUser.name : 'ALL');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [fyFilter, setFyFilter] = useState('ALL');
  const [taskStatusFilter, setTaskStatusFilter] = useState<'ALL' | 'OPEN' | 'OVERDUE' | 'DONE'>('ALL');
  const [customTitle, setCustomTitle] = useState('Pipeline & Delivery Schedule');
  const [customSubtitle, setCustomSubtitle] = useState('Contract CRM');
  const [groupBy, setGroupBy] = useState<'NONE' | 'stage' | 'rep' | 'supplier' | 'fy'>('NONE');

  const activeColumnCount = getPresetColumnCount(activePreset);
  const recommendedOrientation: ReportOrientation =
    activeColumnCount > PORTRAIT_MAX_COLUMNS ? 'landscape' : 'portrait';
  const effectiveOrientation: ReportOrientation = hasManualOrientation
    ? reportOrientation
    : recommendedOrientation;

  const effectiveRep = isOwnReportsOnly ? currentUser.name : repFilter;

  const presets: PresetDef[] = useMemo(() => {
    const base: PresetDef[] = [
      {
        id: 'schedule',
        label: 'Pipeline Schedule',
        category: 'Schedule',
        defaultTitle: 'Pipeline & Delivery Schedule',
        defaultSubtitle: isOwnReportsOnly
          ? `Personal Schedule · ${currentUser.name}`
          : 'Western Cape Active Pipeline & Contracts',
        icon: <FileSpreadsheet className="w-4 h-4" />,
      },
      {
        id: 'forecast_6m',
        label: '6-Month Forecast',
        category: 'Forecast',
        defaultTitle: '6-Month Revenue Forecast',
        defaultSubtitle: isOwnReportsOnly
          ? `Personal 6-Month Projection · ${currentUser.name}`
          : 'Weighted Leads vs. Secured Project Balances',
        icon: <TrendingUp className="w-4 h-4" />,
      },
      {
        id: 'weighted_forecast',
        label: 'Weighted Leads',
        category: 'Forecast',
        defaultTitle: 'Weighted Leads Pipeline Forecast',
        defaultSubtitle: isOwnReportsOnly
          ? `Probability-Weighted Leads · ${currentUser.name}`
          : 'Probability-Adjusted Closing Pipeline',
        icon: <TrendingUp className="w-4 h-4" />,
      },
      {
        id: 'pipeline_stats',
        label: 'Pipeline Stats',
        category: 'Stats',
        defaultTitle: 'Pipeline & Stage Statistics',
        defaultSubtitle: isOwnReportsOnly
          ? `Personal Stage Conversion & Volume · ${currentUser.name}`
          : 'Stage Distribution, Deal Averages & Share',
        icon: <BarChart3 className="w-4 h-4" />,
      },
      {
        id: 'overdue',
        label: 'Overdue Report',
        category: 'Overdue',
        defaultTitle: 'Overdue WIP Call-Offs & Tasks',
        defaultSubtitle: isOwnReportsOnly
          ? `Personal Overdue Schedule · ${currentUser.name}`
          : 'Past-Due Supply Targets & Action Items',
        icon: <AlertTriangle className="w-4 h-4" />,
      },
      {
        id: 'tasks',
        label: 'Tasks Report',
        category: 'Tasks',
        defaultTitle: isOwnReportsOnly ? 'My Tasks & Follow-Ups' : 'Team Tasks & Follow-Ups Report',
        defaultSubtitle: isOwnReportsOnly
          ? `Assigned Tasks · ${currentUser.name}`
          : 'Open, Overdue & Assistant Action Items',
        icon: <CheckSquare className="w-4 h-4" />,
      },
      {
        id: 'rep_stats',
        label: isOwnReportsOnly ? 'My Rep Stats' : 'Sales Rep Stats',
        category: 'Rep Stats',
        defaultTitle: isOwnReportsOnly
          ? `Consultant Performance Stats — ${currentUser.name}`
          : 'Sales Rep Performance & Commission Book',
        defaultSubtitle: isOwnReportsOnly
          ? 'Personal Leads, WIP Balance, Secured Revenue & Tasks'
          : 'Consultant Pipeline, Secured Revenue & Win Rates',
        icon: <Users className="w-4 h-4" />,
      },
      {
        id: 'project_stats',
        label: 'Project Stats',
        category: 'Project Stats',
        defaultTitle: 'Project Delivery & Call-Off Statistics',
        defaultSubtitle: isOwnReportsOnly
          ? `Personal Project Delivery Book · ${currentUser.name}`
          : 'Contract Totals, Del Note Secured Revenue & Balances',
        icon: <Briefcase className="w-4 h-4" />,
      },
    ];

    if (canViewArchived) {
      base.push({
        id: 'admin_audit',
        label: 'Archive Audit',
        category: 'Audit',
        defaultTitle: 'Lost Deals & Archive Governance Audit',
        defaultSubtitle: 'Full Historical Closed, Completed & Lost Governance Log',
        adminOnly: true,
        icon: <Archive className="w-4 h-4" />,
      });
    }

    return base;
  }, [canViewArchived, isOwnReportsOnly, currentUser.name]);

  const selectPreset = (preset: PresetDef) => {
    setActivePreset(preset.id);
    setHasManualOrientation(false);
    const nextCols = getPresetColumnCount(preset.id);
    onChangeOrientation(nextCols > PORTRAIT_MAX_COLUMNS ? 'landscape' : 'portrait');
    setCustomTitle(preset.defaultTitle);
    setCustomSubtitle(preset.defaultSubtitle);
    if (preset.id === 'weighted_forecast') {
      setIncLeads(true);
      setIncProjects(false);
      setIncSupplied(false);
    } else if (preset.id === 'project_stats') {
      setIncLeads(false);
      setIncProjects(true);
      setIncSupplied(true);
    } else {
      setIncLeads(true);
      setIncProjects(true);
      setIncSupplied(true);
    }
  };

  // Base scoped records respecting Sales Rep, consultant, supplier, FY filters
  const scopedRecords = useMemo(() => {
    return visibleAllRecords.filter((r) => {
      if (effectiveRep !== 'ALL' && !canUserViewRecord(r, effectiveRep, 'own')) return false;
      if (supplierFilter !== 'ALL' && r.supplier !== supplierFilter) return false;
      if (fyFilter !== 'ALL' && getRecordFinancialYear(r) !== fyFilter) return false;
      return true;
    });
  }, [visibleAllRecords, effectiveRep, supplierFilter, fyFilter]);

  const filteredRecords = useMemo(() => {
    return scopedRecords.filter((r) => {
      const st = formatStageDisplay(r.stage);
      if (activePreset === 'admin_audit' && canViewArchived) {
        if (!r.archived && st !== 'Lost' && st !== 'Completed') return false;
        if (stageFilter !== 'ALL' && st !== stageFilter) return false;
        return true;
      }
      if (!canViewArchived || !incArchivedAdmin) {
        if (st === 'Lost') return false;
        if (r.archived && st !== 'Completed') return false;
      }
      if (r.type === 'lead' && !incLeads) return false;
      if (r.type === 'project' && st === 'WIP' && !incProjects) return false;
      if (r.type === 'project' && (st === 'Supplied' || st === 'Completed') && !incSupplied) {
        return false;
      }
      if (stageFilter !== 'ALL' && st !== stageFilter) return false;
      return true;
    });
  }, [
    scopedRecords,
    activePreset,
    canViewArchived,
    incArchivedAdmin,
    incLeads,
    incProjects,
    incSupplied,
    stageFilter,
  ]);

  // Scoped tasks
  const scopedTasks = useMemo(() => {
    return visibleTasks.filter((t) => {
      if (effectiveRep !== 'ALL' && !isTaskAssignedTo(t, effectiveRep)) return false;
      const isOver = !t.done && Boolean(t.dueDate && t.dueDate < today);
      if (activePreset === 'overdue') return isOver;
      if (taskStatusFilter === 'OPEN' && t.done) return false;
      if (taskStatusFilter === 'OVERDUE' && !isOver) return false;
      if (taskStatusFilter === 'DONE' && !t.done) return false;
      return true;
    });
  }, [visibleTasks, effectiveRep, activePreset, taskStatusFilter, today]);

  // 1. 6-Month Forecast Rows
  const forecast6MRows = useMemo(() => {
    const now = new Date();
    const months: Array<{
      ym: string;
      label: string;
      leadsCount: number;
      leadsGross: number;
      leadsWeighted: number;
      projectsCount: number;
      projectsBalance: number;
      totalForecast: number;
    }> = [];

    for (let offset = 0; offset < 6; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-ZA', { month: 'short', year: 'numeric' });
      months.push({
        ym,
        label,
        leadsCount: 0,
        leadsGross: 0,
        leadsWeighted: 0,
        projectsCount: 0,
        projectsBalance: 0,
        totalForecast: 0,
      });
    }

    scopedRecords.forEach((r) => {
      if (r.archived) return;
      const st = formatStageDisplay(r.stage);
      if (st === 'Lost' || st === 'Completed') return;
      const ym = String(r.targetDate || '').slice(0, 7);
      const bucket = months.find((m) => m.ym === ym);
      if (!bucket) return;

      if (r.type === 'lead') {
        const val = Number(r.value) || 0;
        const w = val * ((Number(r.probability) || 0) / 100);
        bucket.leadsCount += 1;
        bucket.leadsGross += val;
        bucket.leadsWeighted += w;
      } else {
        const co = getProjectCallOffMetrics(r);
        const bal = co.enabled ? co.balance : Number(r.value) || 0;
        bucket.projectsCount += 1;
        bucket.projectsBalance += bal;
      }
      bucket.totalForecast = bucket.leadsWeighted + bucket.projectsBalance;
    });

    return months;
  }, [scopedRecords]);

  // 2. Pipeline & Stage Stats Rows
  const pipelineStatsRows = useMemo(() => {
    const stageOrder = ['Spec', 'Tender', 'Negotiating', 'WIP', 'Supplied', 'Completed'];
    if (canViewArchived) stageOrder.push('Lost');
    const grandGross = Math.max(
      1,
      scopedRecords
        .filter((r) => canViewArchived || formatStageDisplay(r.stage) !== 'Lost')
        .reduce((s, r) => s + (Number(r.value) || 0), 0)
    );

    return stageOrder.map((st) => {
      const items = scopedRecords.filter((r) => formatStageDisplay(r.stage) === st);
      const gross = items.reduce((s, r) => s + (Number(r.value) || 0), 0);
      const weighted = items.reduce(
        (s, r) => s + (Number(r.value) || 0) * ((Number(r.probability) || 0) / 100),
        0
      );
      const avg = items.length ? gross / items.length : 0;
      const share = Math.round((gross / grandGross) * 100);
      return {
        stage: st,
        label: getStageLabel(st),
        count: items.length,
        gross,
        weighted,
        avg,
        share,
      };
    });
  }, [scopedRecords, canViewArchived]);

  // 3. Overdue WIP Projects
  const overdueProjects = useMemo(() => {
    return scopedRecords
      .filter(isProjectOverdue)
      .map((r) => {
        const co = getProjectCallOffMetrics(r);
        const daysOverdue = Math.max(
          1,
          Math.floor((new Date(today).getTime() - new Date(r.targetDate).getTime()) / 86400000)
        );
        return {
          ...r,
          daysOverdue,
          balance: co.enabled ? co.balance : Number(r.value) || 0,
          securedRevenue: co.securedRevenue,
        };
      })
      .sort((a, b) => b.daysOverdue - a.daysOverdue);
  }, [scopedRecords, today]);

  // 4. Sales Rep Stats Rows
  const repStatsRows = useMemo(() => {
    const repList = isOwnReportsOnly
      ? [currentUser]
      : settings.users.filter((u) => u.role !== 'Receptionist');

    return repList
      .filter((u) => effectiveRep === 'ALL' || u.name === effectiveRep)
      .map((u) => {
        const recs = scopedRecords.filter((r) => r.rep === u.name);
        const activeLeads = recs.filter(
          (r) => !r.archived && r.type === 'lead' && formatStageDisplay(r.stage) !== 'Lost'
        );
        const projects = recs.filter((r) => r.type === 'project');
        const wip = projects.filter((r) => !r.archived && formatStageDisplay(r.stage) === 'WIP');
        const lostCount = recs.filter((r) => formatStageDisplay(r.stage) === 'Lost').length;
        const wonCount = projects.length;
        const winRate =
          wonCount + lostCount > 0 ? Math.round((wonCount / (wonCount + lostCount)) * 100) : 0;

        const leadsVal = activeLeads.reduce((s, r) => s + (Number(r.value) || 0), 0);
        const weightedVal = activeLeads.reduce(
          (s, r) => s + (Number(r.value) || 0) * ((Number(r.probability) || 0) / 100),
          0
        );
        const wipBalance = wip.reduce((s, r) => {
          const co = getProjectCallOffMetrics(r);
          return s + (co.enabled ? co.balance : Number(r.value) || 0);
        }, 0);
        const securedRevenue = projects.reduce(
          (s, r) => s + getProjectCallOffMetrics(r).securedRevenue,
          0
        );
        const overdueCount = recs.filter(isProjectOverdue).length;
        const openTasks = visibleTasks.filter((t) => !t.done && isTaskAssignedTo(t, u.name)).length;

        return {
          name: u.name,
          role: u.role,
          leadCount: activeLeads.length,
          leadsVal,
          weightedVal,
          wipCount: wip.length,
          wipBalance,
          securedRevenue,
          wonCount,
          winRate,
          overdueCount,
          openTasks,
        };
      })
      .sort((a, b) => b.securedRevenue + b.wipBalance - (a.securedRevenue + a.wipBalance));
  }, [isOwnReportsOnly, currentUser, settings.users, effectiveRep, scopedRecords, visibleTasks]);

  // 5. Project Stats Rows
  const projectStatsRows = useMemo(() => {
    return filteredRecords
      .filter((r) => r.type === 'project')
      .map((r) => {
        const co = getProjectCallOffMetrics(r);
        const contractVal = Number(r.value) || 0;
        const secured = co.securedRevenue;
        const balance = co.enabled
          ? co.balance
          : formatStageDisplay(r.stage) === 'Supplied' || formatStageDisplay(r.stage) === 'Completed'
          ? 0
          : contractVal;
        const pct = contractVal > 0 ? Math.min(100, Math.round((secured / contractVal) * 100)) : 0;
        const overdue = isProjectOverdue(r);
        return {
          ...r,
          contractVal,
          secured,
          balance,
          pct,
          callOffCount: co.list.length,
          delNoteCount: co.list.filter((c) => Boolean(String(c.delNoteNr || '').trim())).length,
          overdue,
        };
      });
  }, [filteredRecords]);

  // Aggregate KPIs for active preset
  const kpiSummary = useMemo(() => {
    if (activePreset === 'forecast_6m') {
      const totalLeadsW = forecast6MRows.reduce((s, m) => s + m.leadsWeighted, 0);
      const totalProjBal = forecast6MRows.reduce((s, m) => s + m.projectsBalance, 0);
      const total6M = forecast6MRows.reduce((s, m) => s + m.totalForecast, 0);
      return {
        k1Label: 'Months Projected',
        k1Val: '6 Months',
        k2Label: 'Weighted Leads (6M)',
        k2Val: formatZAR(totalLeadsW),
        k3Label: 'Secured Project Bal (6M)',
        k3Val: formatZAR(totalProjBal),
        k4Label: 'Total 6M Forecast',
        k4Val: formatZAR(total6M),
      };
    }

    if (activePreset === 'overdue') {
      const atRisk = overdueProjects.reduce((s, r) => s + r.balance, 0);
      return {
        k1Label: 'Overdue WIP Contracts',
        k1Val: String(overdueProjects.length),
        k2Label: 'Overdue Tasks',
        k2Val: String(scopedTasks.length),
        k3Label: 'Max Days Overdue',
        k3Val: overdueProjects[0] ? `${overdueProjects[0].daysOverdue}d` : '0d',
        k4Label: 'At-Risk WIP Balance',
        k4Val: formatZAR(atRisk),
      };
    }

    if (activePreset === 'tasks') {
      const open = scopedTasks.filter((t) => !t.done).length;
      const over = scopedTasks.filter((t) => !t.done && t.dueDate && t.dueDate < today).length;
      const done = scopedTasks.filter((t) => t.done).length;
      return {
        k1Label: 'Tasks in Report',
        k1Val: String(scopedTasks.length),
        k2Label: 'Open Tasks',
        k2Val: String(open),
        k3Label: 'Overdue Tasks',
        k3Val: String(over),
        k4Label: 'Completed Tasks',
        k4Val: String(done),
      };
    }

    if (activePreset === 'rep_stats') {
      const totalLeads = repStatsRows.reduce((s, r) => s + r.leadsVal, 0);
      const totalWip = repStatsRows.reduce((s, r) => s + r.wipBalance, 0);
      const totalSec = repStatsRows.reduce((s, r) => s + r.securedRevenue, 0);
      return {
        k1Label: isOwnReportsOnly ? 'Consultant' : 'Consultants Covered',
        k1Val: isOwnReportsOnly ? currentUser.name : String(repStatsRows.length),
        k2Label: 'Active Leads Value',
        k2Val: formatZAR(totalLeads),
        k3Label: 'Active WIP Balance',
        k3Val: formatZAR(totalWip),
        k4Label: 'Secured Revenue',
        k4Val: formatZAR(totalSec),
      };
    }

    if (activePreset === 'project_stats') {
      const gross = projectStatsRows.reduce((s, r) => s + r.contractVal, 0);
      const bal = projectStatsRows.reduce((s, r) => s + r.balance, 0);
      const sec = projectStatsRows.reduce((s, r) => s + r.secured, 0);
      return {
        k1Label: 'Projects in Scope',
        k1Val: String(projectStatsRows.length),
        k2Label: 'Gross Contract Value',
        k2Val: formatZAR(gross),
        k3Label: 'Remaining Balance',
        k3Val: formatZAR(bal),
        k4Label: 'Secured Revenue',
        k4Val: formatZAR(sec),
      };
    }

    const gross = filteredRecords.reduce((s, r) => s + (Number(r.value) || 0), 0);
    const weighted = filteredRecords.reduce(
      (s, r) => s + (Number(r.value) || 0) * ((Number(r.probability) || 0) / 100),
      0
    );
    const secured = filteredRecords
      .filter((r) => r.type === 'project')
      .reduce((s, r) => s + getProjectCallOffMetrics(r).securedRevenue, 0);

    return {
      k1Label: 'Records in Report',
      k1Val: String(filteredRecords.length),
      k2Label: 'Gross Total Value',
      k2Val: formatZAR(gross),
      k3Label: 'Weighted Value',
      k3Val: formatZAR(weighted),
      k4Label: 'Secured Revenue',
      k4Val: formatZAR(secured),
    };
  }, [
    activePreset,
    forecast6MRows,
    overdueProjects,
    scopedTasks,
    today,
    repStatsRows,
    isOwnReportsOnly,
    currentUser.name,
    projectStatsRows,
    filteredRecords,
  ]);

  const groupedEntries = useMemo(() => {
    if (groupBy === 'NONE') return [['All Records', filteredRecords] as const];
    const groups: Record<string, CRMRecord[]> = {};
    filteredRecords.forEach((r) => {
      const key =
        groupBy === 'stage'
          ? getStageLabel(r.stage)
          : groupBy === 'rep'
          ? r.rep
          : groupBy === 'supplier'
          ? r.supplier
          : getRecordFinancialYear(r);
      if (!groups[key]) groups[key] = [];
      groups[key].push(r);
    });
    return Object.entries(groups);
  }, [filteredRecords, groupBy]);

  const handleExportCSV = () => {
    if (!canExportCsv) {
      onToast('CSV export is disabled for your role.');
      return;
    }
    let headers: string[] = [];
    let rows: Array<Array<string | number>> = [];

    if (activePreset === 'forecast_6m') {
      headers = [
        'Month',
        'Lead Opps',
        'Gross Leads ZAR',
        'Weighted Leads ZAR',
        'Projects',
        'Secured Project Bal ZAR',
        'Total Forecast ZAR',
      ];
      rows = forecast6MRows.map((m) => [
        m.label,
        m.leadsCount,
        Math.round(m.leadsGross),
        Math.round(m.leadsWeighted),
        m.projectsCount,
        Math.round(m.projectsBalance),
        Math.round(m.totalForecast),
      ]);
    } else if (activePreset === 'pipeline_stats') {
      headers = ['Stage', 'Count', 'Gross Value ZAR', 'Weighted Value ZAR', 'Avg Deal ZAR', 'Share %'];
      rows = pipelineStatsRows.map((s) => [
        s.label,
        s.count,
        Math.round(s.gross),
        Math.round(s.weighted),
        Math.round(s.avg),
        s.share,
      ]);
    } else if (activePreset === 'overdue') {
      headers = ['Ref', 'Project', 'Client', 'Consultant', 'Supply Date', 'Days Overdue', 'Balance ZAR'];
      rows = overdueProjects.map((r) => [
        r.ref,
        r.name,
        r.client,
        r.rep,
        r.targetDate,
        r.daysOverdue,
        Math.round(r.balance),
      ]);
    } else if (activePreset === 'tasks') {
      headers = ['Task', 'Source', 'Assignee', 'Priority', 'Due Date', 'Status'];
      rows = scopedTasks.map((t) => [
        t.text,
        t.source || 'Manual',
        t.assignee || 'Unassigned',
        t.priority || 'Normal',
        t.dueDate || '',
        t.done ? 'Completed' : t.dueDate && t.dueDate < today ? 'Overdue' : 'Open',
      ]);
    } else if (activePreset === 'rep_stats') {
      headers = [
        'Consultant',
        'Role',
        'Active Leads',
        'Leads ZAR',
        'Weighted Leads ZAR',
        'WIP Count',
        'WIP Balance ZAR',
        'Secured Revenue ZAR',
        'Won Deals',
        'Win Rate %',
        'Overdue WIP',
        'Open Tasks',
      ];
      rows = repStatsRows.map((r) => [
        r.name,
        r.role,
        r.leadCount,
        Math.round(r.leadsVal),
        Math.round(r.weightedVal),
        r.wipCount,
        Math.round(r.wipBalance),
        Math.round(r.securedRevenue),
        r.wonCount,
        r.winRate,
        r.overdueCount,
        r.openTasks,
      ]);
    } else if (activePreset === 'project_stats') {
      headers = [
        'Ref',
        'Project',
        'Client',
        'Stage',
        'Consultant',
        'Call-Offs',
        'Del Notes',
        'Contract Value ZAR',
        'Secured Revenue ZAR',
        'Balance ZAR',
        'Completion %',
      ];
      rows = projectStatsRows.map((p) => [
        p.ref,
        p.name,
        p.client,
        getStageLabel(p.stage),
        p.rep,
        p.callOffCount,
        p.delNoteCount,
        Math.round(p.contractVal),
        Math.round(p.secured),
        Math.round(p.balance),
        p.pct,
      ]);
    } else {
      headers = [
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
        'Value ZAR',
      ];
      rows = filteredRecords.map((r) => [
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
        r.value,
      ]);
    }

    const csvLines = [
      headers.join(','),
      ...rows.map((row) =>
        row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')
      ),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Contract_CRM_${activePreset}_${getTodayISODate()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('CSV report exported');
  };

  const handlePrint = () => {
    if (!canPrint) {
      onToast('Printing reports is disabled for your role.');
      return;
    }
    const logoSrc = (settings.customLogo || '').trim();
    let tableHtml = '';

    if (activePreset === 'forecast_6m') {
      tableHtml = `
        <table>
          <thead><tr style="background:#f1f5f9;"><th class="print-nowrap">Month</th><th class="print-nowrap" style="text-align:right;">Lead Opps</th><th class="print-nowrap" style="text-align:right;">Weighted Leads</th><th class="print-nowrap" style="text-align:right;">Projects</th><th class="print-nowrap" style="text-align:right;">Project Balance</th><th class="print-nowrap" style="text-align:right;">Total Forecast</th></tr></thead>
          <tbody>${forecast6MRows
            .map(
              (m) => `<tr><td class="print-nowrap"><strong>${escapeHTML(m.label)}</strong></td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${m.leadsCount}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${formatPrintMoney(m.leadsWeighted)}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${m.projectsCount}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${formatPrintMoney(m.projectsBalance)}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;font-weight:800;">${formatPrintMoney(m.totalForecast)}</td></tr>`
            )
            .join('')}</tbody>
        </table>`;
    } else if (activePreset === 'pipeline_stats') {
      tableHtml = `
        <table>
          <thead><tr style="background:#f1f5f9;"><th class="print-nowrap">Stage</th><th class="print-nowrap" style="text-align:right;">Deals</th><th class="print-nowrap" style="text-align:right;">Gross Value</th><th class="print-nowrap" style="text-align:right;">Weighted Value</th><th class="print-nowrap" style="text-align:right;">Avg Deal</th><th class="print-nowrap" style="text-align:right;">Share %</th></tr></thead>
          <tbody>${pipelineStatsRows
            .map(
              (s) => `<tr><td class="print-nowrap"><strong>${escapeHTML(s.label)}</strong></td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${s.count}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${formatPrintMoney(s.gross)}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${formatPrintMoney(s.weighted)}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${formatPrintMoney(s.avg)}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${s.share}%</td></tr>`
            )
            .join('')}</tbody>
        </table>`;
    } else if (activePreset === 'overdue') {
      tableHtml = `
        <table>
          <thead><tr style="background:#f1f5f9;"><th class="print-nowrap">Ref #</th><th>Project &amp; Client</th><th class="print-nowrap">Consultant</th><th class="print-nowrap">Supply Date</th><th class="print-nowrap" style="text-align:right;">Days Overdue</th><th class="print-nowrap" style="text-align:right;">Balance (ZAR)</th></tr></thead>
          <tbody>${overdueProjects
            .map(
              (r) => `<tr><td class="print-nowrap" style="font-family:monospace;">${escapeHTML(r.ref)}</td><td><strong>${escapeHTML(r.name)}</strong><br/>${escapeHTML(r.client)}</td><td class="print-nowrap">${escapeHTML(r.rep)}</td><td class="print-nowrap" style="font-family:monospace;">${escapeHTML(r.targetDate)}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;color:#e11d48;font-weight:800;">${r.daysOverdue}d</td><td class="print-nowrap" style="text-align:right;font-family:monospace;font-weight:800;">${formatPrintMoney(r.balance)}</td></tr>`
            )
            .join('')}</tbody>
        </table>`;
    } else if (activePreset === 'tasks') {
      tableHtml = `
        <table>
          <thead><tr style="background:#f1f5f9;"><th>Task Description</th><th class="print-nowrap">Source</th><th class="print-nowrap">Assignee</th><th class="print-nowrap">Priority</th><th class="print-nowrap">Due Date</th><th class="print-nowrap">Status</th></tr></thead>
          <tbody>${scopedTasks
            .map(
              (t) => `<tr><td><strong>${escapeHTML(t.text)}</strong></td><td class="print-nowrap">${escapeHTML(t.source || 'Manual')}</td><td class="print-nowrap">${escapeHTML(t.assignee || 'Unassigned')}</td><td class="print-nowrap">${escapeHTML(t.priority || 'Normal')}</td><td class="print-nowrap" style="font-family:monospace;">${escapeHTML(t.dueDate || '—')}</td><td class="print-nowrap">${t.done ? 'Completed' : t.dueDate && t.dueDate < today ? 'Overdue' : 'Open'}</td></tr>`
            )
            .join('')}</tbody>
        </table>`;
    } else if (activePreset === 'rep_stats') {
      tableHtml = `
        <table>
          <thead><tr style="background:#f1f5f9;"><th class="print-nowrap">Consultant</th><th class="print-nowrap" style="text-align:right;">Leads</th><th class="print-nowrap" style="text-align:right;">Leads Value</th><th class="print-nowrap" style="text-align:right;">WIP Bal</th><th class="print-nowrap" style="text-align:right;">Secured Revenue</th><th class="print-nowrap" style="text-align:right;">Win Rate</th><th class="print-nowrap" style="text-align:right;">Overdue</th><th class="print-nowrap" style="text-align:right;">Tasks</th></tr></thead>
          <tbody>${repStatsRows
            .map(
              (r) => `<tr><td class="print-nowrap"><strong>${escapeHTML(r.name)}</strong> (${escapeHTML(r.role)})</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${r.leadCount}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${formatPrintMoney(r.leadsVal)}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${formatPrintMoney(r.wipBalance)}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;font-weight:800;">${formatPrintMoney(r.securedRevenue)}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${r.winRate}%</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${r.overdueCount}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${r.openTasks}</td></tr>`
            )
            .join('')}</tbody>
        </table>`;
    } else if (activePreset === 'project_stats') {
      tableHtml = `
        <table>
          <thead><tr style="background:#f1f5f9;"><th class="print-nowrap">Ref #</th><th>Project &amp; Client</th><th class="print-nowrap">Stage</th><th class="print-nowrap">Consultant</th><th class="print-nowrap" style="text-align:right;">Contract Total</th><th class="print-nowrap" style="text-align:right;">Secured Revenue</th><th class="print-nowrap" style="text-align:right;">Balance</th></tr></thead>
          <tbody>${projectStatsRows
            .map(
              (p) => `<tr><td class="print-nowrap" style="font-family:monospace;">${escapeHTML(p.ref)}</td><td><strong>${escapeHTML(p.name)}</strong><br/>${escapeHTML(p.client)}</td><td class="print-nowrap">${escapeHTML(getStageLabel(p.stage))}</td><td class="print-nowrap">${escapeHTML(p.rep)}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${formatPrintMoney(p.contractVal)}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;font-weight:800;">${formatPrintMoney(p.secured)}</td><td class="print-nowrap" style="text-align:right;font-family:monospace;">${formatPrintMoney(p.balance)}</td></tr>`
            )
            .join('')}</tbody>
        </table>`;
    } else {
      const rowsHtml = groupedEntries
        .map(([groupTitle, list]) => {
          const groupBanner =
            groupBy !== 'NONE'
              ? `<tr><td colspan="7" style="background:#e2e8f0;font-weight:900;text-transform:uppercase;">${escapeHTML(groupTitle)} (${list.length} · ${formatPrintMoney(list.reduce((s, r) => s + (Number(r.value) || 0), 0))})</td></tr>`
              : '';
          const itemRows = list
            .map((r) => {
              const co = getProjectCallOffMetrics(r);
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
                  <td class="print-nowrap" style="font-family:monospace;">${escapeHTML(r.targetDate)}</td>
                  <td class="print-nowrap" style="text-align:right;font-family:monospace;">${formatPrintMoney(r.value)}${secNote}</td>
                </tr>`;
            })
            .join('');
          return groupBanner + itemRows;
        })
        .join('');

      tableHtml = `
        <table>
          <thead>
            <tr style="background:#f1f5f9;">
              <th class="print-nowrap">Ref #</th>
              <th>Project &amp; Client</th>
              <th class="print-nowrap">Stage</th>
              <th class="print-nowrap">Supplier</th>
              <th class="print-nowrap">Consultant</th>
              <th class="print-nowrap">Target Date</th>
              <th class="print-nowrap" style="text-align:right;">Value (ZAR)</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>`;
    }

    const k4Display =
      activePreset === 'overdue' || activePreset === 'tasks'
        ? kpiSummary.k4Val
        : perms.canSeeFinancials
        ? kpiSummary.k4Val
        : 'Restricted';

    const html = `
      <div style="margin-bottom:14px;border-bottom:2px solid #0f172a;padding-bottom:10px;display:flex;justify-content:space-between;align-items:flex-end;">
        <div>
          ${logoSrc ? `<img src="${escapeHTML(logoSrc)}" alt="Logo" style="max-height:60px;width:auto;margin-bottom:6px;" />` : ''}
          <div style="font-size:18px;font-weight:900;">${escapeHTML(customTitle || 'Pipeline & Delivery Schedule')}</div>
          <div style="font-size:11px;color:#475569;">${escapeHTML(customSubtitle || 'Contract CRM')}</div>
        </div>
        <div style="text-align:right;font-size:10px;">
          <div><strong>Generated:</strong> ${escapeHTML(today)} · <strong>User:</strong> ${escapeHTML(currentUser.name)} (${escapeHTML(currentUser.role)})</div>
          <div><strong>${escapeHTML(kpiSummary.k4Label)}:</strong> ${escapeHTML(k4Display)}</div>
        </div>
      </div>
      ${tableHtml}
    `;

    onPrintHTML(html, effectiveOrientation);
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            Executive Reports &amp; Analytics
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
            <span className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              {currentUser.role} Scope
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {canViewArchived && !isOwnReportsOnly
                ? 'Full access across all consultants, financial years & archive audits'
                : isOwnReportsOnly
                ? `Restricted to ${currentUser.name}'s own leads, projects & tasks`
                : 'Team-wide operational reports (active financial years)'}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => {
                setHasManualOrientation(true);
                onChangeOrientation('portrait');
              }}
              className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer ${
                effectiveOrientation === 'portrait'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Portrait
            </button>
            <button
              type="button"
              onClick={() => {
                setHasManualOrientation(true);
                onChangeOrientation('landscape');
              }}
              className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer ${
                effectiveOrientation === 'landscape'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Landscape
            </button>
            <span className="px-2 text-[10px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {hasManualOrientation
                ? `${activeColumnCount} cols`
                : `Auto · ${activeColumnCount} cols`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setBuilderVisible((v) => !v)}
            className="px-3 py-2 border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            {builderVisible ? 'Hide Filters' : 'Show Filters'}
          </button>
          {canExportCsv && (
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3.5 py-2 border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              Export CSV
            </button>
          )}
          {canPrint && (
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
          )}
        </div>
      </div>

      {/* Default Report Suggestions */}
      <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
            Default Report Suggestions
          </h2>
          <span className="text-[11px] text-slate-400">
            Select a report preset to preview, export CSV, or print
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
          {presets.map((p) => {
            const active = activePreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPreset(p)}
                className={`p-3 text-left border transition-colors cursor-pointer space-y-1 ${
                  active
                    ? 'bg-indigo-600 border-indigo-600 text-white'
                    : 'bg-slate-50/80 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-slate-900 dark:text-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={active ? 'text-indigo-100' : 'text-indigo-600 dark:text-indigo-400'}>
                    {p.icon}
                  </span>
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      active ? 'text-indigo-100' : 'text-slate-400'
                    }`}
                  >
                    {p.category}
                  </span>
                </div>
                <div className="text-xs font-black leading-snug truncate">{p.label}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Builder */}
      {builderVisible && (
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          {(activePreset === 'schedule' || activePreset === 'admin_audit') && (
            <div className="flex flex-wrap items-center gap-4">
              <span className="text-xs font-black uppercase tracking-wider text-slate-500">
                Include Scope:
              </span>
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={incLeads}
                  onChange={(e) => setIncLeads(e.target.checked)}
                  className="text-indigo-600"
                />
                <span>Leads</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={incProjects}
                  onChange={(e) => setIncProjects(e.target.checked)}
                  className="text-indigo-600"
                />
                <span>Active WIP Projects</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={incSupplied}
                  onChange={(e) => setIncSupplied(e.target.checked)}
                  className="text-indigo-600"
                />
                <span>Recently Supplied &amp; Completed</span>
              </label>
              {canViewArchived && activePreset === 'schedule' && (
                <label className="inline-flex items-center gap-2 text-xs font-bold text-indigo-600 dark:text-indigo-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={incArchivedAdmin}
                    onChange={(e) => setIncArchivedAdmin(e.target.checked)}
                    className="text-indigo-600"
                  />
                  <span>Include Lost / Archived</span>
                </label>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {activePreset === 'tasks' ? (
              <select
                value={taskStatusFilter}
                onChange={(e) =>
                  setTaskStatusFilter(e.target.value as 'ALL' | 'OPEN' | 'OVERDUE' | 'DONE')
                }
                className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All Task Statuses</option>
                <option value="OPEN">Open Tasks</option>
                <option value="OVERDUE">Overdue Tasks</option>
                <option value="DONE">Completed Tasks</option>
              </select>
            ) : (
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All Stages</option>
                <option value="Spec">Spec</option>
                <option value="Tender">Tender</option>
                <option value="Negotiating">Negotiation</option>
                <option value="WIP">WIP</option>
                <option value="Supplied">Recently Supplied</option>
                <option value="Completed">Completed</option>
                {canViewArchived && <option value="Lost">Lost (Archived)</option>}
              </select>
            )}

            <select
              value={effectiveRep}
              disabled={isOwnReportsOnly}
              onChange={(e) => setRepFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
            >
              {isOwnReportsOnly ? (
                <option value={currentUser.name}>{currentUser.name} (Own Data Only)</option>
              ) : (
                <>
                  <option value="ALL">All Consultants</option>
                  {settings.users
                    .filter((u) => u.role !== 'Receptionist')
                    .map((u) => (
                      <option key={u.id} value={u.name}>
                        {u.name}
                      </option>
                    ))}
                </>
              )}
            </select>

            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">All Suppliers</option>
              {settings.suppliers.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={fyFilter}
              onChange={(e) => setFyFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">All Available Financial Years</option>
              {getKnownFinancialYears(visibleAllRecords).map((fy) => (
                <option key={fy} value={fy}>
                  {fy}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Report Title"
              className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={customSubtitle}
              onChange={(e) => setCustomSubtitle(e.target.value)}
              placeholder="Report Subtitle"
              className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <select
              value={groupBy}
              disabled={activePreset !== 'schedule' && activePreset !== 'admin_audit'}
              onChange={(e) =>
                setGroupBy(e.target.value as 'NONE' | 'stage' | 'rep' | 'supplier' | 'fy')
              }
              className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50"
            >
              <option value="NONE">No Grouping (Flat Table)</option>
              <option value="stage">Group by Stage</option>
              {!isOwnReportsOnly && <option value="rep">Group by Consultant</option>}
              <option value="supplier">Group by Supplier</option>
              <option value="fy">Group by Financial Year</option>
            </select>
          </div>
        </div>
      )}

      {/* Report KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {kpiSummary.k1Label}
          </div>
          <div className="text-2xl font-black mt-1 font-mono tabular-nums">{kpiSummary.k1Val}</div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {kpiSummary.k2Label}
          </div>
          <div className="text-2xl font-black text-indigo-600 mt-1 font-mono tabular-nums sensitive-value">
            {kpiSummary.k2Val}
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {kpiSummary.k3Label}
          </div>
          <div className="text-2xl font-black mt-1 font-mono tabular-nums sensitive-value">
            {kpiSummary.k3Val}
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {kpiSummary.k4Label}
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-1 font-mono tabular-nums sensitive-value">
            {kpiSummary.k4Val}
          </div>
        </div>
      </div>

      {/* Report Preview Table by Preset */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          {activePreset === 'forecast_6m' ? (
            <table className="w-full table-auto text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-black uppercase tracking-wider text-slate-500">
                  <th className="p-3.5 whitespace-nowrap">Month</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Lead Opps</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Gross Leads</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Weighted Leads</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Active Projects</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Secured Project Balance</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Total Forecast (ZAR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {forecast6MRows.map((m) => (
                  <tr key={m.ym} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="p-3.5 font-bold whitespace-nowrap">{m.label}</td>
                    <td className="p-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                      {m.leadsCount}
                    </td>
                    <td className="p-3.5 text-right font-mono tabular-nums sensitive-value whitespace-nowrap">
                      {formatZAR(m.leadsGross)}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-indigo-600 tabular-nums sensitive-value whitespace-nowrap">
                      {formatZAR(m.leadsWeighted)}
                    </td>
                    <td className="p-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                      {m.projectsCount}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-emerald-600 tabular-nums sensitive-value whitespace-nowrap">
                      {formatZAR(m.projectsBalance)}
                    </td>
                    <td className="p-3.5 text-right font-mono font-black tabular-nums sensitive-value whitespace-nowrap">
                      {formatZAR(m.totalForecast)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activePreset === 'pipeline_stats' ? (
            <table className="w-full table-auto text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-black uppercase tracking-wider text-slate-500">
                  <th className="p-3.5 whitespace-nowrap">Stage</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Deals</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Gross Value</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Weighted Value</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Avg Deal Size</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Pipeline Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {pipelineStatsRows.map((s) => (
                  <tr key={s.stage} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="p-3.5 font-bold whitespace-nowrap">{s.label}</td>
                    <td className="p-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                      {s.count}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold tabular-nums sensitive-value whitespace-nowrap">
                      {formatZAR(s.gross)}
                    </td>
                    <td className="p-3.5 text-right font-mono tabular-nums sensitive-value whitespace-nowrap">
                      {formatZAR(s.weighted)}
                    </td>
                    <td className="p-3.5 text-right font-mono tabular-nums sensitive-value whitespace-nowrap">
                      {formatZAR(s.avg)}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                      {s.share}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activePreset === 'overdue' ? (
            <table className="w-full table-auto text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-black uppercase tracking-wider text-slate-500">
                  <th className="p-3.5 whitespace-nowrap">Ref #</th>
                  <th className="p-3.5 whitespace-nowrap">Overdue WIP Project &amp; Client</th>
                  <th className="p-3.5 whitespace-nowrap">Consultant</th>
                  <th className="p-3.5 whitespace-nowrap">Scheduled Date</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Days Overdue</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Balance at Risk (ZAR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {overdueProjects.length > 0 ? (
                  overdueProjects.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="p-3.5 font-mono font-bold whitespace-nowrap">{r.ref}</td>
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="font-bold">{r.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {r.client} · {r.location}
                        </div>
                      </td>
                      <td className="p-3.5 whitespace-nowrap">{r.rep}</td>
                      <td className="p-3.5 font-mono text-rose-600 font-bold whitespace-nowrap">
                        {r.targetDate}
                      </td>
                      <td className="p-3.5 text-right font-mono font-black text-rose-600 tabular-nums whitespace-nowrap">
                        {r.daysOverdue}d
                      </td>
                      <td className="p-3.5 text-right font-mono font-bold tabular-nums sensitive-value whitespace-nowrap">
                        {formatZAR(r.balance)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      No overdue WIP projects in the selected scope.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : activePreset === 'tasks' ? (
            <table className="w-full table-auto text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-black uppercase tracking-wider text-slate-500">
                  <th className="p-3.5 whitespace-nowrap">Task Description</th>
                  <th className="p-3.5 whitespace-nowrap">Source</th>
                  <th className="p-3.5 whitespace-nowrap">Assignee</th>
                  <th className="p-3.5 whitespace-nowrap">Priority</th>
                  <th className="p-3.5 whitespace-nowrap">Due Date</th>
                  <th className="p-3.5 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {scopedTasks.length > 0 ? (
                  scopedTasks.map((t) => {
                    const isOver = !t.done && Boolean(t.dueDate && t.dueDate < today);
                    return (
                      <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="p-3.5 font-bold whitespace-nowrap">{t.text}</td>
                        <td className="p-3.5 text-slate-500 whitespace-nowrap">
                          {t.source || 'Manual'}
                        </td>
                        <td className="p-3.5 font-medium whitespace-nowrap">
                          {t.assignee || 'Unassigned'}
                        </td>
                        <td className="p-3.5 font-bold whitespace-nowrap">
                          {t.priority || 'Normal'}
                        </td>
                        <td className="p-3.5 font-mono whitespace-nowrap">{t.dueDate || '—'}</td>
                        <td className="p-3.5 font-black uppercase text-[10px] whitespace-nowrap">
                          <span
                            className={
                              t.done
                                ? 'text-emerald-600'
                                : isOver
                                ? 'text-rose-600'
                                : 'text-indigo-600'
                            }
                          >
                            {t.done ? 'Completed' : isOver ? 'Overdue' : 'Open'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      No tasks match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : activePreset === 'rep_stats' ? (
            <table className="w-full table-auto text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-black uppercase tracking-wider text-slate-500">
                  <th className="p-3.5 whitespace-nowrap">Consultant</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Leads</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Active Leads (ZAR)</th>
                  <th className="p-3.5 text-right whitespace-nowrap">WIP Balance (ZAR)</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Secured Revenue (ZAR)</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Win Rate</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Overdue WIP</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Open Tasks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {repStatsRows.map((r) => (
                  <tr key={r.name} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="p-3.5 whitespace-nowrap">
                      <div className="font-bold">{r.name}</div>
                      <div className="text-[11px] text-slate-500">{r.role}</div>
                    </td>
                    <td className="p-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                      {r.leadCount}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-indigo-600 tabular-nums sensitive-value whitespace-nowrap">
                      {formatZAR(r.leadsVal)}
                    </td>
                    <td className="p-3.5 text-right font-mono tabular-nums sensitive-value whitespace-nowrap">
                      {formatZAR(r.wipBalance)}
                    </td>
                    <td className="p-3.5 text-right font-mono font-black text-emerald-600 tabular-nums sensitive-value whitespace-nowrap">
                      {formatZAR(r.securedRevenue)}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                      {r.winRate}%
                    </td>
                    <td
                      className={`p-3.5 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                        r.overdueCount > 0 ? 'text-rose-600' : 'text-slate-500'
                      }`}
                    >
                      {r.overdueCount}
                    </td>
                    <td className="p-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                      {r.openTasks}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activePreset === 'project_stats' ? (
            <table className="w-full table-auto text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-black uppercase tracking-wider text-slate-500">
                  <th className="p-3.5 whitespace-nowrap">Ref #</th>
                  <th className="p-3.5 whitespace-nowrap">Project &amp; Client</th>
                  <th className="p-3.5 whitespace-nowrap">Stage</th>
                  <th className="p-3.5 whitespace-nowrap">Consultant</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Call-Offs / Del Notes</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Contract Total</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Secured Revenue</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {projectStatsRows.length > 0 ? (
                  projectStatsRows.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="p-3.5 font-mono font-bold whitespace-nowrap">{p.ref}</td>
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="font-bold">{p.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.client} · {p.location}
                        </div>
                      </td>
                      <td className="p-3.5 font-bold whitespace-nowrap">
                        {getStageLabel(p.stage)}
                        {p.overdue && (
                          <span className="ml-1.5 text-[10px] font-black text-rose-600 uppercase">
                            Overdue
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 whitespace-nowrap">{p.rep}</td>
                      <td className="p-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                        {p.callOffsEnabled ? `${p.delNoteCount}/${p.callOffCount}` : 'Standard'}
                      </td>
                      <td className="p-3.5 text-right font-mono tabular-nums sensitive-value whitespace-nowrap">
                        {formatZAR(p.contractVal)}
                      </td>
                      <td className="p-3.5 text-right font-mono font-black text-emerald-600 tabular-nums sensitive-value whitespace-nowrap">
                        {formatZAR(p.secured)}
                      </td>
                      <td className="p-3.5 text-right font-mono font-bold text-amber-600 tabular-nums sensitive-value whitespace-nowrap">
                        {formatZAR(p.balance)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400">
                      No projects match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full table-auto text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-black uppercase tracking-wider text-slate-500">
                  <th className="p-3.5 whitespace-nowrap">Ref #</th>
                  <th className="p-3.5 whitespace-nowrap">Project &amp; Client</th>
                  <th className="p-3.5 whitespace-nowrap">Stage</th>
                  <th className="p-3.5 whitespace-nowrap">Supplier</th>
                  <th className="p-3.5 whitespace-nowrap">Consultant</th>
                  <th className="p-3.5 whitespace-nowrap">Target Date</th>
                  <th className="p-3.5 text-right whitespace-nowrap">Value &amp; Secured (ZAR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredRecords.length > 0 ? (
                  groupedEntries.map(([groupTitle, list]) => (
                    <React.Fragment key={groupTitle}>
                      {groupBy !== 'NONE' && (
                        <tr className="bg-slate-100 dark:bg-slate-800/80">
                          <td colSpan={7} className="p-2.5 text-[11px] font-black uppercase whitespace-nowrap">
                            {groupTitle} ({list.length})
                          </td>
                        </tr>
                      )}
                      {list.map((r) => {
                        const co = getProjectCallOffMetrics(r);
                        return (
                          <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                            <td className="p-3.5 font-mono font-bold whitespace-nowrap">{r.ref}</td>
                            <td className="p-3.5 whitespace-nowrap">
                              <div className="font-bold">{r.name}</div>
                              <div className="text-[11px] text-slate-500">
                                {r.client} · {r.location}
                              </div>
                            </td>
                            <td className="p-3.5 whitespace-nowrap font-bold">
                              {getStageLabel(r.stage)}
                            </td>
                            <td className="p-3.5 whitespace-nowrap">{r.supplier}</td>
                            <td className="p-3.5 whitespace-nowrap">{r.rep}</td>
                            <td className="p-3.5 font-mono whitespace-nowrap">{r.targetDate}</td>
                            <td className="p-3.5 text-right font-mono font-bold whitespace-nowrap tabular-nums">
                              <div className="sensitive-value">{formatZAR(r.value)}</div>
                              {r.type === 'project' && co.enabled && (
                                <div className="text-[10px] font-mono font-black text-emerald-600 dark:text-emerald-400 sensitive-value">
                                  Sec: {formatZAR(co.securedRevenue)} · Bal: {formatZAR(co.balance)}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      No records match the selected report filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
};
