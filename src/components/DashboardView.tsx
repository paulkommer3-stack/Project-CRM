import React, { useState, useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckSquare,
  FileBarChart2,
  PhoneForwarded,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  CRMRecord,
  CRMTask,
  CRMUser,
  RolePermissionProfile,
  TabId,
} from '../types/crm';
import {
  formatStageDisplay,
  formatZAR,
  getCurrentFinancialYear,
  getKnownFinancialYears,
  getProjectCallOffMetrics,
  getRecordFinancialYear,
  getTodayISODate,
  isProjectOverdue,
} from '../data/crmData';

interface DashboardViewProps {
  currentUser: CRMUser;
  perms: RolePermissionProfile;
  workspaceSubtitle?: string;
  visibleActiveRecords: CRMRecord[];
  visibleAllRecords: CRMRecord[];
  visibleTasks: CRMTask[];
  onSwitchTab: (tab: TabId) => void;
  onOpenNewProject: () => void;
  onAssistantQuickAction: (action: 'follow_ups' | 'overdue' | 'create_tasks' | 'reports') => void;
  onAddQuickTask: (text: string, dueDate: string) => void;
  onToggleTaskDone: (id: string) => void;
  onDeleteTask: (id: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentUser,
  perms,
  workspaceSubtitle,
  visibleActiveRecords,
  visibleAllRecords,
  visibleTasks,
  onSwitchTab,
  onOpenNewProject,
  onAssistantQuickAction,
  onAddQuickTask,
  onToggleTaskDone,
  onDeleteTask,
}) => {
  const currentFY = getCurrentFinancialYear();
  const knownFYs = useMemo(() => getKnownFinancialYears(visibleAllRecords), [visibleAllRecords]);

  const [fyFilter, setFyFilter] = useState<string>(currentFY);
  const [quickTaskText, setQuickTaskText] = useState('');
  const [quickTaskDue, setQuickTaskDue] = useState('');

  const isBasicView = perms.recordViewScope === 'own' || perms.assistantLevel !== 'advanced';
  const canCreate = perms.createRecords;
  const canEditTasks = perms.createAndEditTasks;
  const canDelete = perms.deleteTasks;
  const today = getTodayISODate();

  const filterFY = (r: CRMRecord) => fyFilter === 'ALL' || getRecordFinancialYear(r) === fyFilter;

  const active = useMemo(() => visibleActiveRecords.filter(filterFY), [visibleActiveRecords, fyFilter]);
  const allVisible = useMemo(() => visibleAllRecords.filter(filterFY), [visibleAllRecords, fyFilter]);

  const leads = active.filter((r) => r.type === 'lead' && formatStageDisplay(r.stage) !== 'Lost');
  const wipProjects = active.filter((r) => r.type === 'project' && formatStageDisplay(r.stage) === 'WIP');
  const recentlySupplied = active.filter(
    (r) => r.type === 'project' && formatStageDisplay(r.stage) === 'Supplied'
  );
  const completedProjects = allVisible.filter(
    (r) => r.type === 'project' && formatStageDisplay(r.stage) === 'Completed'
  );
  const lostRecords = allVisible.filter((r) => formatStageDisplay(r.stage) === 'Lost');

  const wonTotalCount = wipProjects.length + recentlySupplied.length + completedProjects.length;
  const lostTotalCount = lostRecords.length;

  const completedVal = completedProjects.reduce((s, r) => s + (Number(r.value) || 0), 0);
  const lostVal = lostRecords.reduce((s, r) => s + (Number(r.value) || 0), 0);
  const closedValTotal = completedVal + lostVal;
  const conversionRateByValue =
    closedValTotal > 0 ? (completedVal / closedValTotal) * 100 : null;
  const closedCountTotal = completedProjects.length + lostRecords.length;
  const conversionRateByCount =
    closedCountTotal > 0 ? (completedProjects.length / closedCountTotal) * 100 : null;

  const overdueItems = useMemo(
    () => visibleActiveRecords.filter(isProjectOverdue).filter(filterFY),
    [visibleActiveRecords, fyFilter]
  );
  const overdueSum = overdueItems.reduce((s, r) => s + (Number(r.value) || 0), 0);

  const leadsVal = leads.reduce((s, r) => s + (Number(r.value) || 0), 0);
  const weightedVal = leads.reduce(
    (s, r) => s + (Number(r.value) || 0) * ((Number(r.probability) || 0) / 100),
    0
  );
  const wipVal = wipProjects.reduce((s, r) => {
    const co = getProjectCallOffMetrics(r);
    return s + (co.enabled ? co.balance : Number(r.value) || 0);
  }, 0);
  const securedRevenueTotal = allVisible
    .filter((r) => r.type === 'project')
    .reduce((s, r) => s + getProjectCallOffMetrics(r).securedRevenue, 0);
  const deliveredCallOffCount = allVisible
    .filter((r) => r.type === 'project' && r.callOffsEnabled)
    .reduce(
      (cnt, r) =>
        cnt + (r.callOffs || []).filter((c) => Boolean(String(c.delNoteNr || '').trim())).length,
      0
    );

  const stages = [
    { key: 'Spec', label: 'Spec', color: 'bg-slate-500' },
    { key: 'Tender', label: 'Tender', color: 'bg-indigo-500' },
    { key: 'Negotiating', label: 'Negotiation', color: 'bg-purple-600' },
    { key: 'WIP', label: 'WIP', color: 'bg-emerald-600' },
    { key: 'Supplied', label: 'Recently Supplied', color: 'bg-amber-500' },
    { key: 'Completed', label: 'Completed (Archived)', color: 'bg-slate-800 dark:bg-slate-400' },
  ];

  const stageTotals = stages.map((st) => ({
    ...st,
    val: allVisible
      .filter((r) => formatStageDisplay(r.stage) === st.key)
      .reduce((s, r) => s + (Number(r.value) || 0), 0),
  }));
  const maxStageVal = Math.max(1, ...stageTotals.map((s) => s.val));

  const repEntries = useMemo(() => {
    const repMap: Record<string, number> = {};
    active.forEach((r) => {
      repMap[r.rep] = (repMap[r.rep] || 0) + (Number(r.value) || 0);
    });
    return Object.entries(repMap).sort((a, b) => b[1] - a[1]);
  }, [active]);

  const openTasks = visibleTasks.filter((t) => !t.done);

  const handleQuickTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTaskText.trim()) return;
    onAddQuickTask(quickTaskText.trim(), quickTaskDue);
    setQuickTaskText('');
    setQuickTaskDue('');
  };

  return (
    <section className="space-y-6 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            Dashboard
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {workspaceSubtitle || 'Commercial pipeline, active WIP contracts & call-off health'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={fyFilter}
            onChange={(e) => setFyFilter(e.target.value)}
            className="px-3 py-2 text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            {knownFYs.map((fy) => (
              <option key={fy} value={fy}>
                {fy}
              </option>
            ))}
            <option value="ALL">Last 3 Financial Years</option>
          </select>
          {canCreate && (
            <button
              type="button"
              onClick={onOpenNewProject}
              className="px-3.5 py-2 text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition-opacity flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Project</span>
            </button>
          )}
        </div>
      </div>

      {/* Assistant Greeting Banner */}
      {(perms.assistantLevel !== 'none' || perms.viewReports) && (
        <div className="p-4 sm:p-5 bg-gradient-to-r from-indigo-600 via-indigo-600 to-slate-900 text-white shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-10 h-10 bg-white/15 backdrop-blur flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-indigo-100" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-indigo-200">
                Local Assistant
              </div>
              <h2 className="text-base sm:text-lg font-black tracking-tight">
                How can I assist you today?
              </h2>
              <p className="text-xs text-indigo-100/90 mt-0.5">
                Search your pipeline, leads, and projects offline or jump straight into an action below.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {perms.assistantLevel !== 'none' && (
              <>
                <button
                  type="button"
                  onClick={() => onAssistantQuickAction('follow_ups')}
                  className="px-3 py-2 bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <PhoneForwarded className="w-3.5 h-3.5" />
                  <span>
                    Closing deals (
                    {
                      visibleActiveRecords.filter(
                        (r) => r.type === 'lead' && formatStageDisplay(r.stage) === 'Negotiating'
                      ).length
                    }
                    )
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onAssistantQuickAction('overdue')}
                  className="px-3 py-2 bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Overdue ({overdueItems.length})</span>
                </button>
                {canEditTasks && (
                  <button
                    type="button"
                    onClick={() => onAssistantQuickAction('create_tasks')}
                    className="px-3 py-2 bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>Create tasks</span>
                  </button>
                )}
              </>
            )}
            {perms.viewReports && (
              <button
                type="button"
                onClick={() => onAssistantQuickAction('reports')}
                className="px-3 py-2 bg-white text-indigo-700 hover:bg-indigo-50 text-xs font-black transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap cursor-pointer"
              >
                <FileBarChart2 className="w-3.5 h-3.5" />
                <span>Reports</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Overdue Supply & Call-Off Alert Banner */}
      {overdueItems.length > 0 && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 bg-rose-100 dark:bg-rose-900/70 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-rose-700 dark:text-rose-300">
                Overdue Supply &amp; Call-Off Alert
              </div>
              <div className="text-xs text-rose-800 dark:text-rose-200 mt-0.5">
                {overdueItems.length} WIP contract{overdueItems.length === 1 ? '' : 's'} (
                <span className="sensitive-value font-mono font-bold">{formatZAR(overdueSum)}</span>)
                have passed their scheduled call-off date.
              </div>
            </div>
          </div>
          {perms.viewProjects && (
            <button
              type="button"
              onClick={() => onSwitchTab('projects')}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shrink-0 self-start sm:self-auto whitespace-nowrap cursor-pointer"
            >
              Review Overdue WIP
            </button>
          )}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div
        className={
          isBasicView
            ? 'grid grid-cols-1 sm:grid-cols-3 gap-4'
            : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4'
        }
      >
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Active Leads Pipeline
          </div>
          <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1 font-mono tabular-nums sensitive-value">
            {formatZAR(leadsVal)}
          </div>
          <div className="text-xs text-slate-500 mt-1">{leads.length} active opportunities</div>
        </div>

        {!isBasicView && (
          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Weighted Forecast
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white mt-1 font-mono tabular-nums sensitive-value">
              {formatZAR(weightedVal)}
            </div>
            <div className="text-xs text-slate-500 mt-1">Probability-adjusted leads</div>
          </div>
        )}

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Active WIP Order Book
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-1 font-mono tabular-nums sensitive-value">
            {formatZAR(wipVal)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {wipProjects.length} active WIP contracts (balance)
          </div>
        </div>

        {!isBasicView && (
          <>
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Secured Revenue
              </div>
              <div className="text-2xl font-black text-amber-600 mt-1 font-mono tabular-nums sensitive-value">
                {formatZAR(securedRevenueTotal)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {recentlySupplied.length} supplied · {deliveredCallOffCount} call-offs w/ Del Note
              </div>
            </div>

            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Won Contracts
              </div>
              <div className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1 font-mono tabular-nums">
                {wonTotalCount} Won
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {wonTotalCount} won ({completedProjects.length} completed) vs {lostTotalCount} lost
              </div>
            </div>
          </>
        )}

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Conversion Rate
          </div>
          <div className="text-2xl font-black text-teal-600 dark:text-teal-400 mt-1 font-mono tabular-nums">
            {conversionRateByValue !== null ? `${conversionRateByValue.toFixed(1)}%` : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Value:{' '}
            <span className="font-mono font-semibold sensitive-value">
              {formatZAR(completedVal)}
            </span>{' '}
            completed vs{' '}
            <span className="font-mono font-semibold sensitive-value">
              {formatZAR(lostVal)}
            </span>{' '}
            lost
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
            Count: {completedProjects.length} completed vs {lostTotalCount} lost (
            {conversionRateByCount !== null ? `${conversionRateByCount.toFixed(0)}%` : '—'})
          </div>
        </div>
      </div>

      {/* Dashboard Lower Grid */}
      <div className={isBasicView ? 'grid grid-cols-1 gap-6' : 'grid grid-cols-1 lg:grid-cols-3 gap-6'}>
        {!isBasicView && (
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                Pipeline Stage Distribution
              </h3>
              <span className="text-[11px] text-slate-400">ZAR Value</span>
            </div>
            <div className="space-y-3">
              {stageTotals.map((st) => {
                const pct = Math.round((st.val / maxStageVal) * 100);
                return (
                  <div key={st.key} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-bold">{st.label}</span>
                      <span className="font-mono font-bold sensitive-value tabular-nums">
                        {formatZAR(st.val)}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={`h-full ${st.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {!isBasicView && (
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                Consultant Pipeline &amp; WIP
              </h3>
              <span className="text-[11px] text-slate-400">Active Book</span>
            </div>
            <div className="space-y-3">
              {repEntries.length > 0 ? (
                repEntries.map(([rep, val], idx) => (
                  <div
                    key={rep}
                    className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800/60 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 h-5 bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-black text-[10px] flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span className="font-bold">{rep}</span>
                    </div>
                    <span className="font-mono font-black text-indigo-600 dark:text-indigo-400 sensitive-value tabular-nums">
                      {formatZAR(val)}
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-xs text-slate-400">No active records in scope.</div>
              )}
            </div>
          </div>
        )}

        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
              Follow-Ups &amp; Action Tasks
            </h3>
            <button
              type="button"
              onClick={() => onSwitchTab('tasks')}
              className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
            >
              {openTasks.length} open
            </button>
          </div>
          {canEditTasks && (
            <form onSubmit={handleQuickTaskSubmit} className="space-y-2">
              <input
                type="text"
                value={quickTaskText}
                onChange={(e) => setQuickTaskText(e.target.value)}
                placeholder="Add follow-up task..."
                className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={quickTaskDue}
                  onChange={(e) => setQuickTaskDue(e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Add
                </button>
              </div>
            </form>
          )}
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {visibleTasks.length > 0 ? (
              visibleTasks.slice(0, 6).map((t) => {
                const overdue = !t.done && t.dueDate && t.dueDate < today;
                return (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 p-2.5 border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs"
                  >
                    <label className="flex items-start gap-2 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        disabled={!canEditTasks}
                        checked={t.done}
                        onChange={() => onToggleTaskDone(t.id)}
                        className="mt-0.5 text-indigo-600 disabled:opacity-50"
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className={t.done ? 'line-through text-slate-400 truncate' : 'font-medium truncate'}
                        >
                          {t.text}
                        </div>
                        <div
                          className={`flex items-center gap-2 mt-0.5 text-[10px] ${
                            overdue ? 'text-rose-600 font-bold' : 'text-slate-400'
                          }`}
                        >
                          <span>{t.assignee || 'Team'}</span>
                          {t.dueDate && <span>· Due: {t.dueDate}</span>}
                        </div>
                      </div>
                    </label>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => onDeleteTask(t.id)}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Remove task"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="text-xs text-slate-400 py-2">No tasks in your queue.</div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
