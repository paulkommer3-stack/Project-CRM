import React from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckSquare,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  MapPin,
  Moon,
  Plus,
  Sliders,
  Sparkles,
  Sun,
  Target,
  Users,
} from 'lucide-react';
import type { CRMUser, RecordType, RolePermissionProfile, TabId } from '../types/crm';

interface WelcomeScreenProps {
  currentUser: CRMUser;
  perms: RolePermissionProfile;
  workspaceName?: string;
  customLogo: string;
  darkMode: boolean;
  isMobileOrTablet: boolean;
  leadCount: number;
  projectCount: number;
  overdueCount: number;
  openTasksCount: number;
  urgentTasksCount: number;
  contactsCount: number;
  defaultTab: TabId;
  onToggleTheme: () => void;
  onSwitchTab: (tabId: TabId) => void;
  onOpenNewRecord: (type: RecordType) => void;
  onOpenAssistant: (prompt?: string) => void;
  onContinue: () => void;
  onLogout: () => void;
}

interface SuggestionItem {
  id: string;
  title: string;
  description: string;
  actionLabel: string;
  meta: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

const TAB_LABELS: Record<TabId, string> = {
  dashboard: 'Dashboard',
  leads: 'Leads Pipeline',
  projects: 'Active Projects',
  tasks: 'Tasks',
  map: 'Site Map',
  contacts: 'Contacts',
  reports: 'Reports',
  archive: 'Archive',
  settings: 'Settings',
};

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  currentUser,
  perms,
  workspaceName = 'Contract CRM',
  customLogo,
  darkMode,
  isMobileOrTablet,
  leadCount,
  projectCount,
  overdueCount,
  openTasksCount,
  urgentTasksCount,
  contactsCount,
  defaultTab,
  onToggleTheme,
  onSwitchTab,
  onOpenNewRecord,
  onOpenAssistant,
  onContinue,
  onLogout,
}) => {
  const firstName = currentUser.name.trim().split(/\s+/)[0] || currentUser.name;
  const greeting = getTimeGreeting();
  const todayLabel = new Date().toLocaleDateString('en-ZA', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const navigateAndDismiss = (tab: TabId) => {
    onSwitchTab(tab);
    onContinue();
  };

  const openRecordAndDismiss = (type: RecordType) => {
    onSwitchTab(type === 'lead' && perms.viewLeads ? 'leads' : perms.viewProjects ? 'projects' : defaultTab);
    onContinue();
    onOpenNewRecord(type);
  };

  const launchAssistantAndDismiss = (prompt?: string) => {
    onContinue();
    onOpenAssistant(prompt);
  };

  const suggestions: SuggestionItem[] = [];

  if (perms.viewProjects) {
    suggestions.push({
      id: 'projects',
      title: overdueCount > 0 ? 'Review Overdue Supply Call-Offs' : 'Track Active WIP Projects',
      description:
        overdueCount > 0
          ? `${overdueCount} active WIP ${overdueCount === 1 ? 'project has' : 'projects have'} passed target supply dates and need follow-up.`
          : `Monitor ${projectCount} active contracts across WIP supply schedules, call-offs, and suppliers.`,
      actionLabel: overdueCount > 0 ? 'Inspect Overdue Projects' : 'Open Projects Board',
      meta: `${projectCount} active · ${overdueCount} overdue`,
      icon: <Briefcase className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      onSelect: () => navigateAndDismiss('projects'),
    });
  }

  if (perms.viewLeads) {
    suggestions.push({
      id: 'leads',
      title: 'Advance Specification & Tender Leads',
      description: `Review ${leadCount} active opportunities across Spec, Tender, and Negotiation stages.`,
      actionLabel: 'Open Leads Pipeline',
      meta: `${leadCount} active leads`,
      icon: <Target className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      onSelect: () => navigateAndDismiss('leads'),
    });
  }

  if (perms.createRecords && (perms.viewLeads || perms.viewProjects)) {
    const createType: RecordType = perms.viewLeads ? 'lead' : 'project';
    suggestions.push({
      id: 'capture',
      title: createType === 'lead' ? 'Capture New Lead or Tender' : 'Log New Contract Project',
      description:
        createType === 'lead'
          ? 'Register a new Western Cape specification enquiry with supplier, target date, and site coordinates.'
          : 'Create a new active contract record and schedule its supply milestones.',
      actionLabel: createType === 'lead' ? 'New Lead Entry' : 'New Project Entry',
      meta: 'Quick entry form',
      icon: <Plus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      onSelect: () => openRecordAndDismiss(createType),
    });
  }

  if (perms.viewTasks) {
    suggestions.push({
      id: 'tasks',
      title: 'Clear Today’s Follow-Up Tasks',
      description:
        urgentTasksCount > 0
          ? `${urgentTasksCount} urgent or high-priority ${urgentTasksCount === 1 ? 'task awaits' : 'tasks await'} attention out of ${openTasksCount} open.`
          : `Stay on top of ${openTasksCount} open action items across your team workflow.`,
      actionLabel: 'Open Task List',
      meta: `${openTasksCount} open${urgentTasksCount > 0 ? ` · ${urgentTasksCount} priority` : ''}`,
      icon: <CheckSquare className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      onSelect: () => navigateAndDismiss('tasks'),
    });
  }

  if (perms.viewMap) {
    suggestions.push({
      id: 'map',
      title: 'Inspect Western Cape Site Map',
      description: 'View geolocated leads and active supply sites across Cape Town and regional hubs.',
      actionLabel: 'Open Site Map',
      meta: 'Interactive geo view',
      icon: <MapPin className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
      onSelect: () => navigateAndDismiss('map'),
    });
  }

  if (perms.viewReports) {
    suggestions.push({
      id: 'reports',
      title: 'Generate & Print Pipeline Reports',
      description: 'Export CSV ledgers or prepare landscape/portrait management printouts for review.',
      actionLabel: 'Open Reports',
      meta: perms.printReports ? 'Print & CSV ready' : 'Executive summary',
      icon: <FileSpreadsheet className="w-4 h-4 text-slate-700 dark:text-slate-300" />,
      onSelect: () => navigateAndDismiss('reports'),
    });
  }

  if (perms.viewContacts && suggestions.length < 6) {
    suggestions.push({
      id: 'contacts',
      title: 'Browse Client & Architect Directory',
      description: `Look up ${contactsCount} saved main contractors, quantity surveyors, and specifiers.`,
      actionLabel: 'Open Contacts',
      meta: `${contactsCount} saved contacts`,
      icon: <Users className="w-4 h-4 text-slate-700 dark:text-slate-300" />,
      onSelect: () => navigateAndDismiss('contacts'),
    });
  }

  if (currentUser.role === 'Admin' && perms.viewSettings && !isMobileOrTablet) {
    suggestions.push({
      id: 'settings',
      title: 'Manage Team Roles & Suppliers',
      description: 'Configure team access policies, passcodes, custom branding, and supplier lists.',
      actionLabel: 'Open Settings',
      meta: 'Admin desktop only',
      icon: <Sliders className="w-4 h-4 text-slate-700 dark:text-slate-300" />,
      onSelect: () => navigateAndDismiss('settings'),
    });
  }

  const displayedSuggestions = suggestions.slice(0, 6);

  const snapshotMetrics = [
    perms.viewLeads && {
      label: 'Active Leads',
      value: leadCount,
      tone: 'text-slate-900 dark:text-white',
      onClick: () => navigateAndDismiss('leads'),
    },
    perms.viewProjects && {
      label: 'Active Projects',
      value: projectCount,
      tone: 'text-slate-900 dark:text-white',
      onClick: () => navigateAndDismiss('projects'),
    },
    perms.viewProjects && {
      label: 'Overdue Supply',
      value: overdueCount,
      tone: overdueCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400',
      onClick: () => navigateAndDismiss('projects'),
    },
    perms.viewTasks && {
      label: 'Open Tasks',
      value: openTasksCount,
      tone: 'text-slate-900 dark:text-white',
      onClick: () => navigateAndDismiss('tasks'),
    },
  ].filter(Boolean) as Array<{
    label: string;
    value: number;
    tone: string;
    onClick: () => void;
  }>;

  const assistantPrompts: Array<{ label: string; prompt: string }> = [];
  if (overdueCount > 0) {
    assistantPrompts.push({
      label: `Overdue WIP call-offs (${overdueCount})`,
      prompt: 'Overdue WIP call-offs',
    });
  }
  if (leadCount > 0) {
    assistantPrompts.push({
      label: 'Priority closing negotiations',
      prompt: 'Priority closing negotiations',
    });
  }
  if (perms.viewTasks && openTasksCount > 0) {
    assistantPrompts.push({
      label: `Open & overdue tasks (${openTasksCount})`,
      prompt: 'Show open and overdue tasks',
    });
  }
  if (perms.viewReports) {
    assistantPrompts.push({
      label: 'This month supply report',
      prompt: 'This month supply report',
    });
  }
  if (perms.canSeeFinancials && leadCount > 0 && assistantPrompts.length < 4) {
    assistantPrompts.push({
      label: 'Weighted leads forecast',
      prompt: 'Weighted leads forecast',
    });
  }
  if (assistantPrompts.length < 3) {
    assistantPrompts.push({
      label: 'Active pipeline summary',
      prompt: 'Give me a full database summary',
    });
  }

  return (
    <div
      id="welcome-screen"
      className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex flex-col"
    >
      {/* Top Bar */}
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {customLogo && (
              <img
                src={customLogo}
                alt="Workspace Logo"
                style={{ maxHeight: '36px', width: 'auto' }}
                className="object-contain shrink-0"
              />
            )}
            <span className="font-black text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              {workspaceName || 'Contract CRM'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2.5 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title={darkMode ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-2 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 dark:hover:bg-rose-950/40 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Switch User</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Welcome Canvas */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 space-y-8">
        {/* Hero Greeting */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{todayLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{currentUser.role}</span>
              {currentUser.position && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{currentUser.position}</span>
                </>
              )}
            </div>

            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-white text-balance">
              {greeting}, {firstName}.
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Welcome to {workspaceName || 'Contract CRM'}. Pick a suggested workflow below to jump
              right in, or go straight to your {TAB_LABELS[defaultTab].toLowerCase()}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onContinue}
              className="w-full sm:w-auto px-5 py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Open {TAB_LABELS[defaultTab]}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        {/* Live Snapshot Metrics */}
        {snapshotMetrics.length > 0 && (
          <section
            aria-label="Workspace Snapshot"
            className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-2 ${
              snapshotMetrics.length >= 4
                ? 'lg:grid-cols-4'
                : snapshotMetrics.length === 3
                ? 'lg:grid-cols-3'
                : 'lg:grid-cols-2'
            } divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800`}
          >
            {snapshotMetrics.map((metric) => (
              <button
                key={metric.label}
                type="button"
                onClick={metric.onClick}
                className="p-5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer group"
              >
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {metric.label}
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className={`text-2xl sm:text-3xl font-black tabular-nums ${metric.tone}`}>
                    {metric.value}
                  </span>
                  <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                    View
                  </span>
                </div>
              </button>
            ))}
          </section>
        )}

        {/* Quick-Access Suggestions */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Suggested Quick Actions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tailored shortcuts for your role and current pipeline activity.
              </p>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Financial values start blurred for privacy
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayedSuggestions.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onSelect}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 dark:hover:border-indigo-500 p-5 text-left transition-colors flex flex-col justify-between gap-5 cursor-pointer group"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0">
                      {item.icon}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {item.meta}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  <span className="whitespace-nowrap">{item.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Assistant Prompt Bar (shown when permitted) */}
        {perms.assistantLevel !== 'none' && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Launch Local CRM Assistant
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Run an instant briefing on priority deals, overdue deliveries, or pipeline totals.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {assistantPrompts.slice(0, 4).map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => launchAssistantAndDismiss(item.prompt)}
                  className="px-3.5 py-2 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
