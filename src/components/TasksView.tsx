import React, { useMemo, useState } from 'react';
import { Plus, Sparkles, X } from 'lucide-react';
import type { CRMTask, CRMUser, RolePermissionProfile, TaskPriority } from '../types/crm';
import {
  getTaskAssignees,
  getTodayISODate,
  isTaskAssignedTo,
  normalizeTaskAssignees,
} from '../data/crmData';

interface TasksViewProps {
  currentUser: CRMUser;
  perms: RolePermissionProfile;
  users: CRMUser[];
  visibleTasks: CRMTask[];
  onAddTask: (task: {
    text: string;
    dueDate: string;
    assignee: string;
    assignees?: string[];
    priority: TaskPriority;
  }) => void;
  onToggleTaskDone: (id: string) => void;
  onUpdateTaskDueDate: (id: string, dueDate: string) => void;
  onDeleteTask: (id: string) => void;
  onGenerateAssistantTasks: () => void;
}

export const TasksView: React.FC<TasksViewProps> = ({
  currentUser,
  perms,
  users,
  visibleTasks,
  onAddTask,
  onToggleTaskDone,
  onUpdateTaskDueDate,
  onDeleteTask,
  onGenerateAssistantTasks,
}) => {
  const canEditTasks = perms.createAndEditTasks;
  const canAssignTeam = perms.assignTasksToTeam;
  const canDelete = perms.deleteTasks;
  const canAutoCreate = canEditTasks && perms.assistantLevel !== 'none';
  const canSeeAllAssignees = perms.taskViewScope === 'all';
  const today = getTodayISODate();

  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(today);
  const [assignees, setAssignees] = useState<string[]>([currentUser.name]);
  const [pendingAssignee, setPendingAssignee] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Normal');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('OPEN');
  const [assigneeFilter, setAssigneeFilter] = useState('ALL');

  const availableAssignees = useMemo(
    () => users.filter((u) => !assignees.includes(u.name)),
    [users, assignees]
  );

  const openCount = visibleTasks.filter((t) => !t.done).length;
  const overdueCount = visibleTasks.filter(
    (t) => !t.done && t.dueDate && t.dueDate < today
  ).length;
  const assistantCount = visibleTasks.filter((t) => t.source === 'Assistant').length;
  const doneCount = visibleTasks.filter((t) => t.done).length;

  const filteredTasks = useMemo(() => {
    const q = search.toLowerCase().trim();
    return visibleTasks.filter((t) => {
      const isOver = !t.done && t.dueDate && t.dueDate < today;
      const taskAssignees = getTaskAssignees(t);
      if (statusFilter === 'OPEN' && t.done) return false;
      if (statusFilter === 'OVERDUE' && !isOver) return false;
      if (statusFilter === 'ASSISTANT' && t.source !== 'Assistant') return false;
      if (statusFilter === 'DONE' && !t.done) return false;
      if (assigneeFilter !== 'ALL' && !isTaskAssignedTo(t, assigneeFilter)) return false;
      if (
        q &&
        !`${t.text} ${taskAssignees.join(' ')} ${t.source || ''}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [visibleTasks, search, statusFilter, assigneeFilter, today]);

  const handleAddAssignee = () => {
    if (!canAssignTeam || !pendingAssignee) return;
    setAssignees((prev) => normalizeTaskAssignees([...prev, pendingAssignee]));
    setPendingAssignee('');
  };

  const handleRemoveAssignee = (nameToRemove: string) => {
    if (!canAssignTeam) return;
    setAssignees((prev) => prev.filter((name) => name !== nameToRemove));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditTasks || !title.trim()) return;
    const rawList = pendingAssignee ? [...assignees, pendingAssignee] : assignees;
    const finalAssignees = !canAssignTeam
      ? [currentUser.name]
      : normalizeTaskAssignees(rawList, undefined, currentUser.name);
    onAddTask({
      text: title.trim(),
      dueDate: dueDate || today,
      assignee: finalAssignees.join(', '),
      assignees: finalAssignees,
      priority,
    });
    setTitle('');
    setPendingAssignee('');
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            Team Tasks &amp; Follow-Ups
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Create, assign, and track action items with due dates — synced with the Local Assistant
          </p>
        </div>
        {canAutoCreate && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onGenerateAssistantTasks}
              className="px-3.5 py-2 border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Auto-Create Assistant Tasks</span>
            </button>
          </div>
        )}
      </div>

      {/* 4 Task KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Open Tasks
          </div>
          <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1 font-mono tabular-nums">
            {openCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Active deliverables</div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Overdue Tasks
          </div>
          <div className="text-2xl font-black text-rose-600 mt-1 font-mono tabular-nums">
            {overdueCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Past scheduled due date</div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Assistant Created
          </div>
          <div className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1 font-mono tabular-nums">
            {assistantCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Generated via Local Assistant</div>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Completed
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-1 font-mono tabular-nums">
            {doneCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Closed follow-ups</div>
        </div>
      </div>

      {/* Create Task Form */}
      {canEditTasks && (
        <form
          onSubmit={handleSubmit}
          className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-indigo-600">
              Create New Task
            </h3>
            <span className="text-[11px] text-slate-400">
              Assign action items with target due dates
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Task Description
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Send revised Gyproc acoustic quote to WBHO..."
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Due Date
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                {canAssignTeam ? `Assignees (${assignees.length})` : 'Assignee'}
              </label>
              {canAssignTeam ? (
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Select assignee to add"
                    value={pendingAssignee}
                    disabled={availableAssignees.length === 0}
                    onChange={(e) => setPendingAssignee(e.target.value)}
                    className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  >
                    <option value="">
                      {availableAssignees.length === 0
                        ? 'All team members added'
                        : 'Select person...'}
                    </option>
                    {availableAssignees.map((u) => (
                      <option key={u.id} value={u.name}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!pendingAssignee}
                    onClick={handleAddAssignee}
                    title="Add assignee"
                    aria-label="Add assignee"
                    className="px-2.5 py-2 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <input
                  type="text"
                  readOnly
                  value={currentUser.name}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 opacity-70 cursor-not-allowed"
                />
              )}
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="Normal">Normal</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
            <div className="md:col-span-1 flex items-end">
              <button
                type="submit"
                className="w-full py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>
          {canAssignTeam && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                Assigned To:
              </span>
              {assignees.length > 0 ? (
                assignees.map((person) => (
                  <span
                    key={person}
                    className="px-2 py-1 text-[11px] font-bold bg-indigo-600 text-white inline-flex items-center gap-1.5"
                  >
                    <span>{person}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveAssignee(person)}
                      aria-label={`Remove ${person}`}
                      title={`Remove ${person}`}
                      className="text-indigo-200 hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))
              ) : (
                <span className="text-[11px] text-slate-400">
                  Defaults to {currentUser.name} if none selected
                </span>
              )}
            </div>
          )}
        </form>
      )}

      {/* Filter Bar */}
      <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search tasks, assignees, ref #..."
          className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="OPEN">Open Tasks</option>
          <option value="OVERDUE">Overdue Only</option>
          <option value="ASSISTANT">Created by Assistant</option>
          <option value="DONE">Completed</option>
          <option value="ALL">All Tasks</option>
        </select>
        {canSeeAllAssignees && (
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            <option value="ALL">All Assignees</option>
            {users.map((u) => (
              <option key={u.id} value={u.name}>
                {u.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Tasks Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-black uppercase tracking-wider text-slate-500">
                <th className="p-3.5 w-10">Done</th>
                <th className="p-3.5">Task &amp; Source</th>
                <th className="p-3.5">Assignee</th>
                <th className="p-3.5">Priority</th>
                <th className="p-3.5">Due Date</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filteredTasks.length > 0 ? (
                filteredTasks.map((t) => {
                  const isOver = !t.done && t.dueDate && t.dueDate < today;
                  const prioCls =
                    t.priority === 'Urgent'
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                      : t.priority === 'High'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';

                  return (
                    <tr
                      key={t.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="p-3.5">
                        <input
                          type="checkbox"
                          disabled={!canEditTasks}
                          checked={t.done}
                          onChange={() => onToggleTaskDone(t.id)}
                          className="w-4 h-4 text-indigo-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                        />
                      </td>
                      <td className="p-3.5">
                        <div
                          className={`font-bold ${
                            t.done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {t.text}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {t.source || 'Team Task'}
                        </div>
                      </td>
                      <td className="p-3.5 font-medium">
                        {(() => {
                          const taskAssignees = getTaskAssignees(t);
                          if (taskAssignees.length === 0) return 'Unassigned';
                          if (taskAssignees.length === 1) {
                            return <span className="whitespace-nowrap">{taskAssignees[0]}</span>;
                          }
                          return (
                            <div className="flex flex-wrap gap-1 max-w-[220px]">
                              {taskAssignees.map((person) => (
                                <span
                                  key={person}
                                  className="px-1.5 py-0.5 text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 whitespace-nowrap"
                                >
                                  {person}
                                </span>
                              ))}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <span className={`px-2.5 py-0.5 text-[10px] font-black uppercase ${prioCls}`}>
                          {t.priority || 'Normal'}
                        </span>
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <input
                          type="date"
                          disabled={!canEditTasks}
                          value={t.dueDate || ''}
                          onChange={(e) => onUpdateTaskDueDate(t.id, e.target.value)}
                          className={`px-2 py-1 text-xs font-mono border disabled:opacity-60 ${
                            isOver
                              ? 'border-rose-400 text-rose-600 font-bold bg-rose-50/60 dark:bg-rose-950/30'
                              : 'border-slate-200 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100'
                          }`}
                        />
                      </td>
                      <td className="p-3.5 text-right whitespace-nowrap">
                        {canDelete ? (
                          <button
                            type="button"
                            onClick={() => onDeleteTask(t.id)}
                            className="px-2.5 py-1 border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 font-bold cursor-pointer"
                          >
                            Delete
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    No tasks match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
