import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Plus } from 'lucide-react';
import type {
  CRMRecord,
  CRMUser,
  RecordType,
  RolePermissionProfile,
  ViewMode,
} from '../types/crm';
import {
  canUserViewRecord,
  formatStageDisplay,
  formatZAR,
  getKnownFinancialYears,
  getProjectCallOffMetrics,
  getProjectTeamMemberAccess,
  getRecordFinancialYear,
  getStageLabel,
  isProjectOverdue,
} from '../data/crmData';

type ProjectBoardGroup = 'status' | 'monthly' | 'consultants' | 'suppliers';
type PipelineSortKey = 'ref' | 'name' | 'stage' | 'supplier' | 'rep' | 'targetDate' | 'value';

interface PipelineViewProps {
  mode: RecordType;
  currentUser: CRMUser;
  perms: RolePermissionProfile;
  users: CRMUser[];
  suppliers?: string[];
  visibleActiveRecords: CRMRecord[];
  onOpenRecord: (id: string | null, type: RecordType) => void;
}

const formatMonthColumnLabel = (monthKey: string): string => {
  if (monthKey === 'unscheduled') return 'Unscheduled';
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Intl.DateTimeFormat('en-ZA', {
    month: 'short',
    year: 'numeric',
  }).format(new Date(y, m - 1, 1));
};

export const PipelineView: React.FC<PipelineViewProps> = ({
  mode,
  currentUser,
  perms,
  users,
  suppliers = [],
  visibleActiveRecords,
  onOpenRecord,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [projectBoardGroup, setProjectBoardGroup] = useState<ProjectBoardGroup>('monthly');
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');
  const [repFilter, setRepFilter] = useState('ALL');
  const [fyFilter, setFyFilter] = useState('ALL');
  const [sortConfig, setSortConfig] = useState<{
    key: PipelineSortKey;
    dir: 'asc' | 'desc';
  } | null>(null);

  useEffect(() => {
    setSortConfig(null);
  }, [mode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(max-width: 767px)');
    const handleChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mql.matches);
    if (mql.addEventListener) {
      mql.addEventListener('change', handleChange);
      return () => mql.removeEventListener('change', handleChange);
    }
    mql.addListener(handleChange);
    return () => mql.removeListener(handleChange);
  }, []);

  const effectiveViewMode: ViewMode = isMobile ? 'board' : viewMode;
  const isLead = mode === 'lead';
  const isAdmin = currentUser.role === 'Admin';
  const effectiveBoardGroup: ProjectBoardGroup =
    !isAdmin && projectBoardGroup === 'consultants' ? 'monthly' : projectBoardGroup;
  const canCreate = perms.createRecords;
  const lockRepToSelf = perms.recordViewScope === 'own';
  const effectiveRepFilter = lockRepToSelf ? currentUser.name : repFilter;
  const canSeeFinancials = perms.canSeeFinancials;

  const toggleSort = (key: PipelineSortKey) => {
    if (key === 'value' && !canSeeFinancials) return;
    setSortConfig((prev) => {
      if (!prev || prev.key !== key) return { key, dir: 'asc' };
      if (prev.dir === 'asc') return { key, dir: 'desc' };
      return null;
    });
  };

  const renderSortIcon = (key: PipelineSortKey) => {
    if (sortConfig?.key === key) {
      return sortConfig.dir === 'asc' ? (
        <ArrowUp className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
      ) : (
        <ArrowDown className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
      );
    }
    return <ArrowUpDown className="w-3 h-3 opacity-40 shrink-0" />;
  };

  const filteredRecords = useMemo(() => {
    const q = search.toLowerCase().trim();

    const list = visibleActiveRecords.filter((r) => {
      if (r.type !== mode) return false;
      const st = formatStageDisplay(r.stage);
      if (isLead && st === 'Lost') return false;
      if (!isLead && st === 'Completed') return false;
      if (stageFilter !== 'ALL' && st !== stageFilter) return false;
      if (effectiveRepFilter !== 'ALL' && !canUserViewRecord(r, effectiveRepFilter, 'own')) {
        return false;
      }
      if (fyFilter !== 'ALL' && getRecordFinancialYear(r) !== fyFilter) return false;
      const teamText = Array.isArray(r.teamMembers)
        ? r.teamMembers.map((tm) => tm.name).join(' ')
        : '';
      if (
        q &&
        !`${r.ref} ${r.name} ${r.client} ${r.supplier} ${r.rep} ${r.location} ${teamText}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }

      return true;
    });

    if (!sortConfig) return list;

    const factor = sortConfig.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortConfig.key) {
        case 'ref':
          return String(a.ref || '').localeCompare(String(b.ref || '')) * factor;
        case 'name':
          return String(a.name || '').localeCompare(String(b.name || '')) * factor;
        case 'stage':
          return getStageLabel(a.stage).localeCompare(getStageLabel(b.stage)) * factor;
        case 'supplier':
          return String(a.supplier || '').localeCompare(String(b.supplier || '')) * factor;
        case 'rep':
          return String(a.rep || '').localeCompare(String(b.rep || '')) * factor;
        case 'targetDate':
          return String(a.targetDate || '').localeCompare(String(b.targetDate || '')) * factor;
        case 'value':
          return ((Number(a.value) || 0) - (Number(b.value) || 0)) * factor;
        default:
          return 0;
      }
    });
  }, [
    visibleActiveRecords,
    mode,
    isLead,
    stageFilter,
    effectiveRepFilter,
    fyFilter,
    search,
    sortConfig,
  ]);

  const boardColumns = useMemo<Array<{ key: string; label: string; items: CRMRecord[] }>>(() => {
    if (isLead) {
      return ['Spec', 'Tender', 'Negotiating'].map((col) => ({
        key: col,
        label: getStageLabel(col),
        items: filteredRecords.filter((r) => formatStageDisplay(r.stage) === col),
      }));
    }

    if (effectiveBoardGroup === 'monthly') {
      const buckets: Record<string, CRMRecord[]> = {};
      filteredRecords.forEach((r) => {
        const match = String(r.targetDate || '').match(/^(\d{4}-\d{2})/);
        const key = match ? match[1] : 'unscheduled';
        if (!buckets[key]) buckets[key] = [];
        buckets[key].push(r);
      });
      const sortedKeys = Object.keys(buckets).sort((a, b) => {
        if (a === 'unscheduled') return 1;
        if (b === 'unscheduled') return -1;
        return a.localeCompare(b);
      });
      return sortedKeys.map((key) => ({
        key,
        label: formatMonthColumnLabel(key),
        items: buckets[key],
      }));
    }

    if (effectiveBoardGroup === 'consultants' && isAdmin) {
      const roster =
        effectiveRepFilter !== 'ALL'
          ? [effectiveRepFilter]
          : users.filter((u) => u.role !== 'Receptionist').map((u) => u.name);
      const seen = new Set(roster);
      const extraReps: string[] = [];
      filteredRecords.forEach((r) => {
        const repName = r.rep || 'Unassigned';
        if (!seen.has(repName)) {
          seen.add(repName);
          extraReps.push(repName);
        }
      });
      return [...roster, ...extraReps].map((repName) => ({
        key: repName,
        label: repName,
        items: filteredRecords.filter((r) => (r.rep || 'Unassigned') === repName),
      }));
    }

    if (effectiveBoardGroup === 'suppliers') {
      const seen = new Set(suppliers);
      const extraSuppliers: string[] = [];
      filteredRecords.forEach((r) => {
        const supName = r.supplier || 'Unspecified';
        if (!seen.has(supName)) {
          seen.add(supName);
          extraSuppliers.push(supName);
        }
      });
      return [...suppliers, ...extraSuppliers].map((supName) => ({
        key: supName,
        label: supName,
        items: filteredRecords.filter((r) => (r.supplier || 'Unspecified') === supName),
      }));
    }

    return ['WIP', 'Supplied'].map((col) => ({
      key: col,
      label: getStageLabel(col),
      items: filteredRecords.filter((r) => formatStageDisplay(r.stage) === col),
    }));
  }, [
    isLead,
    effectiveBoardGroup,
    isAdmin,
    filteredRecords,
    effectiveRepFilter,
    users,
    suppliers,
  ]);

  return (
    <section className="space-y-6 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            {isLead ? 'Leads Pipeline' : 'Projects & Order Book'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isLead
              ? 'Architectural specifications, active tenders & closing negotiations'
              : 'Active WIP contracts, call-off tranches & Recently Supplied projects'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isMobile && (
            <div className="hidden md:inline-flex bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer ${
                  effectiveViewMode === 'table'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('board')}
                className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer ${
                  effectiveViewMode === 'board'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Board
              </button>
            </div>
          )}

          {canCreate && (
            <button
              type="button"
              onClick={() => onOpenRecord(null, mode)}
              className={`px-3.5 py-2 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                isLead
                  ? 'bg-indigo-600 hover:bg-indigo-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isLead ? 'Capture Lead' : 'New Project'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="p-3.5 sm:p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:flex lg:flex-wrap lg:items-center gap-2.5 sm:gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={isLead ? 'Search leads, clients, ref #...' : 'Search projects, clients, ref #...'}
          className="col-span-2 lg:flex-1 lg:min-w-[200px] w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        />
        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="w-full lg:w-auto px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          {isLead ? (
            <>
              <option value="ALL">All Lead Stages</option>
              <option value="Spec">Spec</option>
              <option value="Tender">Tender</option>
              <option value="Negotiating">Negotiation</option>
            </>
          ) : (
            <>
              <option value="ALL">All Active Stages</option>
              <option value="WIP">WIP (Active Supply)</option>
              <option value="Supplied">Supplied</option>
            </>
          )}
        </select>
        <select
          value={effectiveRepFilter}
          disabled={lockRepToSelf}
          onChange={(e) => setRepFilter(e.target.value)}
          className="w-full lg:w-auto px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:opacity-60"
        >
          {lockRepToSelf ? (
            <option value={currentUser.name}>{currentUser.name} (Own Deals)</option>
          ) : (
            <>
              <option value="ALL">All Consultants</option>
              {users.map((u) => (
                <option key={u.id} value={u.name}>
                  {u.name}
                </option>
              ))}
            </>
          )}
        </select>
        <select
          value={fyFilter}
          onChange={(e) => setFyFilter(e.target.value)}
          className="w-full lg:w-auto px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="ALL">All Financial Years</option>
          {getKnownFinancialYears(visibleActiveRecords).map((fy) => (
            <option key={fy} value={fy}>
              {fy}
            </option>
          ))}
        </select>
        {!isLead && effectiveViewMode === 'board' && (
          <select
            aria-label="View Grouping"
            value={effectiveBoardGroup}
            onChange={(e) => setProjectBoardGroup(e.target.value as ProjectBoardGroup)}
            className="w-full lg:w-auto px-3 py-2 text-xs font-bold border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200"
          >
            <option value="monthly">View: Monthly</option>
            <option value="status">View: Status</option>
            {isAdmin && <option value="consultants">View: Consultants</option>}
            <option value="suppliers">View: Suppliers</option>
          </select>
        )}
      </div>

      {/* Table View (desktop/tablet only) */}
      {effectiveViewMode === 'table' && !isMobile ? (
        <div className="hidden md:block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-black uppercase tracking-wider text-slate-500">
                  <th className="p-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('ref')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      <span>Ref #</span>
                      {renderSortIcon('ref')}
                    </button>
                  </th>
                  <th className="p-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      <span>{isLead ? 'Projects' : 'Project & Client'}</span>
                      {renderSortIcon('name')}
                    </button>
                  </th>
                  <th className="p-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('stage')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      <span>Stage</span>
                      {renderSortIcon('stage')}
                    </button>
                  </th>
                  <th className="p-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('supplier')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      <span>Supplier</span>
                      {renderSortIcon('supplier')}
                    </button>
                  </th>
                  <th className="p-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('rep')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      <span>Consultant</span>
                      {renderSortIcon('rep')}
                    </button>
                  </th>
                  <th className="p-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('targetDate')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      <span>{isLead ? 'Target Date' : 'Supply Date'}</span>
                      {renderSortIcon('targetDate')}
                    </button>
                  </th>
                  <th className="p-3.5 text-right">
                    {canSeeFinancials ? (
                      <button
                        type="button"
                        onClick={() => toggleSort('value')}
                        className="inline-flex items-center justify-end gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap ml-auto"
                      >
                        <span>{isLead ? 'Value (ZAR)' : 'Value & Balance (ZAR)'}</span>
                        {renderSortIcon('value')}
                      </button>
                    ) : (
                      <span>{isLead ? 'Value (ZAR)' : 'Value & Balance (ZAR)'}</span>
                    )}
                  </th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredRecords.length > 0 ? (
                  filteredRecords.map((r) => {
                    const st = formatStageDisplay(r.stage);
                    const overdue = !isLead && isProjectOverdue(r);
                    const co = getProjectCallOffMetrics(r);
                    const badgeCls = isLead
                      ? st === 'Negotiating'
                        ? 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300'
                        : st === 'Tender'
                        ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      : st === 'Supplied'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300';

                    return (
                      <tr
                        key={r.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <td className="p-3.5 font-mono font-bold whitespace-nowrap">{r.ref}</td>
                        <td className="p-3.5">
                          <div className="font-bold text-slate-900 dark:text-white">{r.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {isLead ? 'Projects · ' : ''}
                            {r.client} · {r.location}
                          </div>
                        </td>
                        <td className="p-3.5 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-1 text-[10px] font-black uppercase ${badgeCls}`}
                          >
                            {getStageLabel(r.stage)}
                          </span>
                          {overdue && (
                            <span className="ml-1 px-2 py-0.5 text-[9px] font-black uppercase bg-rose-100 text-rose-700">
                              Overdue
                            </span>
                          )}
                        </td>
                        <td className="p-3.5">{r.supplier}</td>
                        <td className="p-3.5 font-medium">
                          <div>{r.rep}</div>
                          {!isLead && Array.isArray(r.teamMembers) && r.teamMembers.length > 0 && (
                            <div className="mt-0.5 flex flex-wrap items-center gap-1">
                              <span
                                title={r.teamMembers
                                  .map((tm) => `${tm.name} (${tm.access === 'edit' ? 'Write' : 'View'})`)
                                  .join(', ')}
                                className="px-1.5 py-0.5 text-[9px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                              >
                                +{r.teamMembers.length} team
                              </span>
                              {r.rep !== currentUser.name &&
                                (() => {
                                  const access = getProjectTeamMemberAccess(r, currentUser.name);
                                  if (!access) return null;
                                  return (
                                    <span
                                      className={`px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                        access === 'edit'
                                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                      }`}
                                    >
                                      {access === 'edit' ? 'Write' : 'View'}
                                    </span>
                                  );
                                })()}
                            </div>
                          )}
                        </td>
                        <td
                          className={`p-3.5 font-mono whitespace-nowrap ${
                            overdue ? 'text-rose-600 font-bold' : ''
                          }`}
                        >
                          {r.targetDate}
                        </td>
                        <td className="p-3.5 text-right font-mono font-bold whitespace-nowrap tabular-nums">
                          <div className="sensitive-value">{formatZAR(r.value)}</div>
                          {!isLead && co.enabled && (
                            <>
                              {co.securedRevenue > 0 && (
                                <div className="text-[10px] font-mono font-black text-emerald-600 dark:text-emerald-400 sensitive-value">
                                  Secured: {formatZAR(co.securedRevenue)}
                                </div>
                              )}
                              <div className="text-[10px] font-mono font-black text-amber-600 dark:text-amber-400 sensitive-value">
                                Bal: {formatZAR(co.balance)}
                              </div>
                            </>
                          )}
                        </td>
                        <td className="p-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenRecord(r.id, mode)}
                            className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/50 font-bold cursor-pointer"
                          >
                            Open
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400">
                      No active {isLead ? 'leads' : 'projects'} match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : boardColumns.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:flex lg:flex-nowrap lg:items-stretch lg:overflow-x-auto lg:pb-3 gap-4">
          {boardColumns.map((col) => {
            const colItems = col.items;
            const colSum = colItems.reduce((s, r) => s + (Number(r.value) || 0), 0);
            return (
              <div
                key={col.key}
                className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 lg:flex-1 lg:min-w-[330px] lg:shrink-0"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5 gap-2">
                  <span className="text-xs font-black uppercase tracking-wider truncate">
                    {col.label} ({colItems.length})
                  </span>
                  {!isMobile && (
                    <span
                      className={`text-xs font-mono font-bold sensitive-value tabular-nums shrink-0 ${
                        isLead ? 'text-indigo-600' : 'text-emerald-600'
                      }`}
                    >
                      {formatZAR(colSum)}
                    </span>
                  )}
                </div>
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
                  {colItems.length > 0 ? (
                    colItems.map((r) => {
                      const co = getProjectCallOffMetrics(r);
                      const totalCallOffs = co.enabled ? co.list.length : 0;
                      const securedCallOffs = co.enabled
                        ? co.list.filter((c) => Boolean(String(c.delNoteNr || '').trim())).length
                        : 0;
                      const orderedCallOffs = co.enabled
                        ? [...co.list].sort((a, b) =>
                            String(a.date || '').localeCompare(String(b.date || ''))
                          )
                        : [];
                      const st = formatStageDisplay(r.stage);
                      const overdue = !isLead && isProjectOverdue(r);
                      return (
                        <div
                          key={r.id}
                          onClick={() => onOpenRecord(r.id, mode)}
                          className={`p-3 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 cursor-pointer space-y-1.5 ${
                            isLead ? 'hover:border-indigo-500' : 'hover:border-emerald-500'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                            <span className="flex items-center gap-1.5">
                              <span>{r.ref}</span>
                              {!isLead && effectiveBoardGroup !== 'status' && (
                                <span
                                  className={`px-1.5 py-0.5 font-sans text-[9px] font-black uppercase ${
                                    st === 'Supplied'
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                  }`}
                                >
                                  {getStageLabel(r.stage)}
                                </span>
                              )}
                              {overdue && (
                                <span className="px-1.5 py-0.5 font-sans text-[9px] font-black uppercase bg-rose-100 text-rose-700">
                                  Overdue
                                </span>
                              )}
                            </span>
                            <span className={overdue ? 'text-rose-600 font-bold' : ''}>
                              {r.targetDate}
                            </span>
                          </div>
                          <div className="text-xs font-bold leading-snug">{r.name}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {r.client} · {r.rep}
                            {!isLead ? ` · ${r.supplier}` : ''}
                          </div>
                          {!isLead && Array.isArray(r.teamMembers) && r.teamMembers.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 text-[10px]">
                              <span className="px-1.5 py-0.5 font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                Team ({r.teamMembers.length}): {r.teamMembers.map((tm) => tm.name).join(', ')}
                              </span>
                              {r.rep !== currentUser.name &&
                                (() => {
                                  const access = getProjectTeamMemberAccess(r, currentUser.name);
                                  if (!access) return null;
                                  return (
                                    <span
                                      className={`px-1.5 py-0.5 font-bold uppercase ${
                                        access === 'edit'
                                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                          : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                                      }`}
                                    >
                                      {access === 'edit' ? 'Write' : 'View'}
                                    </span>
                                  );
                                })()}
                            </div>
                          )}
                          {isMobile ? (
                            !isLead ? (
                              <div className="pt-1.5 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    Call-Off Schedule
                                  </span>
                                  <span
                                    className={`text-[11px] font-mono font-black ${
                                      !co.enabled
                                        ? 'text-slate-400'
                                        : securedCallOffs === totalCallOffs && totalCallOffs > 0
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : securedCallOffs > 0
                                        ? 'text-indigo-600 dark:text-indigo-400'
                                        : 'text-amber-600 dark:text-amber-400'
                                    }`}
                                  >
                                    {co.enabled ? `${securedCallOffs}/${totalCallOffs}` : 'Single Supply'}
                                  </span>
                                </div>
                                {co.enabled && orderedCallOffs.length > 0 && (
                                  <div className="space-y-0.5">
                                    {orderedCallOffs.map((c) => {
                                      const isSecured = Boolean(String(c.delNoteNr || '').trim());
                                      return (
                                        <div
                                          key={c.id}
                                          className="flex items-center justify-between gap-2 text-[10px] font-mono"
                                        >
                                          <span className="truncate text-slate-600 dark:text-slate-300">
                                            {c.ref} · {c.date || '—'}
                                          </span>
                                          <span
                                            className={`shrink-0 font-bold ${
                                              isSecured
                                                ? 'text-emerald-600 dark:text-emerald-400'
                                                : 'text-amber-600 dark:text-amber-400'
                                            }`}
                                          >
                                            {isSecured ? c.delNoteNr : 'Pending'}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-700/70 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                <span>{r.supplier}</span>
                                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                                  Prob: {r.probability}%
                                </span>
                              </div>
                            )
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-xs font-mono font-black sensitive-value tabular-nums ${
                                  isLead
                                    ? 'text-indigo-600 dark:text-indigo-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                {formatZAR(r.value)}
                              </span>
                              {!isLead && co.enabled && (
                                <span className="text-[10px] font-mono font-black text-amber-600 dark:text-amber-400 sensitive-value">
                                  Call-Offs {securedCallOffs}/{totalCallOffs} ·{' '}
                                  {co.securedRevenue > 0
                                    ? `Sec: ${formatZAR(co.securedRevenue)} · `
                                    : ''}
                                  Bal: {formatZAR(co.balance)}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-xs text-slate-400 py-4 text-center">
                      No {isLead ? 'leads' : 'projects'} in {col.label}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
          No active {isLead ? 'leads' : 'projects'} match your filter.
        </div>
      )}
    </section>
  );
};
