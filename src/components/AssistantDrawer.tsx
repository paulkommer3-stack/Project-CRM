import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckSquare,
  Download,
  FileBarChart2,
  HelpCircle,
  Mail,
  Phone,
  Printer,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AssistantMessage,
  AssistantSuggestedAction,
  CRMContact,
  CRMRecord,
  CRMSettings,
  CRMTask,
  CRMUser,
  RecordType,
  ReportOrientation,
  RolePermissionProfile,
  TabId,
  TailoredReportConfig,
} from '../types/crm';
import {
  formatStageDisplay,
  formatZAR,
  getProjectCallOffMetrics,
  getStageLabel,
  getTodayISODate,
  isProjectOverdue,
} from '../data/crmData';
import {
  buildTailoredReportCsv,
  buildTailoredReportPrintHtml,
  evaluateTailoredReport,
  isReportSearchIntent,
  parseReportSearchIntent,
} from '../utils/assistantReports';

interface AssistantDrawerProps {
  open: boolean;
  initialPrompt: string | null;
  currentUser: CRMUser;
  perms: RolePermissionProfile;
  settings: CRMSettings;
  visibleActiveRecords: CRMRecord[];
  visibleAllRecords: CRMRecord[];
  visibleTasks: CRMTask[];
  contacts: CRMContact[];
  reportOrientation: ReportOrientation;
  onClose: () => void;
  onGenerateTasks: () => number;
  onOpenRecord: (id: string, type: RecordType) => void;
  onSwitchTab: (tabId: TabId) => void;
  onPrintHTML: (html: string, orientation: ReportOrientation) => void;
  onToast: (msg: string) => void;
}

const getSafeMailtoHref = (rawEmail?: string): string | null => {
  const email = String(rawEmail || '').trim();
  if (!email || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) return null;
  return `mailto:${email}`;
};

const getSafeTelHref = (rawPhone?: string): string | null => {
  const cleaned = String(rawPhone || '')
    .trim()
    .replace(/[^\d+\-()\s]/g, '');
  if (!cleaned || !/\d{5,}/.test(cleaned)) return null;
  return `tel:${cleaned.replace(/\s+/g, '')}`;
};

export const AssistantDrawer: React.FC<AssistantDrawerProps> = ({
  open,
  initialPrompt,
  currentUser,
  perms,
  settings,
  visibleActiveRecords,
  visibleAllRecords,
  visibleTasks,
  contacts,
  reportOrientation,
  onClose,
  onGenerateTasks,
  onOpenRecord,
  onSwitchTab,
  onPrintHTML,
  onToast,
}) => {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const idSeqRef = useRef(0);
  const nextId = (prefix: string) => {
    idSeqRef.current += 1;
    return `${prefix}_${Date.now()}_${idSeqRef.current}`;
  };

  const today = getTodayISODate();
  const isBasicAssistant = perms.assistantLevel !== 'advanced';
  const canCreateTasks = perms.createAndEditTasks;
  const canSeeFinancials = perms.canSeeFinancials;

  const liveStats = useMemo(() => {
    const overdueRecords = visibleActiveRecords
      .filter(isProjectOverdue)
      .sort((a, b) => String(a.targetDate || '').localeCompare(String(b.targetDate || '')));
    const leads = visibleActiveRecords.filter((r) => r.type === 'lead');
    const negotiatingLeads = leads
      .filter((r) => formatStageDisplay(r.stage) === 'Negotiating')
      .sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
    const wipProjects = visibleActiveRecords.filter(
      (r) => r.type === 'project' && formatStageDisplay(r.stage) === 'WIP'
    );
    const suppliedProjects = visibleActiveRecords.filter(
      (r) => r.type === 'project' && formatStageDisplay(r.stage) === 'Supplied'
    );
    const openTasks = visibleTasks.filter((t) => !t.done);
    const overdueTasks = openTasks.filter((t) => Boolean(t.dueDate && t.dueDate < today));

    const supplierCounts = new Map<string, number>();
    visibleActiveRecords.forEach((r) => {
      if (!r.supplier) return;
      supplierCounts.set(r.supplier, (supplierCounts.get(r.supplier) || 0) + 1);
    });
    const topSupplier = [...supplierCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';

    return {
      overdueRecords,
      leads,
      negotiatingLeads,
      wipProjects,
      suppliedProjects,
      openTasks,
      overdueTasks,
      topSupplier,
    };
  }, [visibleActiveRecords, visibleTasks, today]);

  const buildGreetingSuggestions = (): AssistantSuggestedAction[] => {
    const items: AssistantSuggestedAction[] = [];

    if (liveStats.overdueRecords.length > 0) {
      items.push({
        id: 'sg_overdue',
        label: `Overdue WIP call-offs (${liveStats.overdueRecords.length})`,
        prompt: 'Overdue WIP call-offs',
        tone: 'danger',
      });
    }

    if (liveStats.negotiatingLeads.length > 0) {
      items.push({
        id: 'sg_negotiating',
        label: `Closing negotiations (${liveStats.negotiatingLeads.length})`,
        prompt: 'Priority closing negotiations',
        tone: 'primary',
      });
    }

    if (perms.viewTasks && liveStats.openTasks.length > 0) {
      items.push({
        id: 'sg_tasks',
        label:
          liveStats.overdueTasks.length > 0
            ? `Overdue & open tasks (${liveStats.overdueTasks.length}/${liveStats.openTasks.length})`
            : `Open tasks (${liveStats.openTasks.length})`,
        prompt: 'Show open and overdue tasks',
      });
    }

    if (perms.viewReports) {
      items.push({
        id: 'sg_month_supply',
        label: 'This month supply report',
        prompt: 'This month supply report',
      });
    }

    if (perms.canSeeFinancials && liveStats.leads.length > 0) {
      items.push({
        id: 'sg_weighted',
        label: 'Weighted leads forecast',
        prompt: 'Weighted leads forecast',
      });
    }

    if (!isBasicAssistant && perms.printAllConsultantsReports) {
      items.push({
        id: 'sg_rep_stats',
        label: 'Sales rep performance',
        prompt: 'Sales rep performance report',
      });
    } else if (liveStats.topSupplier) {
      items.push({
        id: 'sg_supplier',
        label: `${liveStats.topSupplier} report`,
        prompt: `${liveStats.topSupplier} supply report`,
      });
    }

    if (canCreateTasks && items.length < 6) {
      items.push({
        id: 'sg_create_tasks',
        label: 'Auto-generate follow-up tasks',
        prompt: 'Auto-generate priority follow-up tasks',
        tone: 'emerald',
      });
    }

    if (items.length < 5) {
      items.push({
        id: 'sg_summary',
        label: 'Full pipeline summary',
        prompt: 'Give me a full database summary',
      });
    }

    return items.slice(0, 6);
  };

  const makeGreeting = (): AssistantMessage => ({
    id: nextId('greet'),
    sender: 'assistant',
    kind: 'greeting',
    text: `Active snapshot: ${liveStats.leads.length} leads, ${liveStats.wipProjects.length} WIP projects, ${liveStats.overdueRecords.length} overdue, ${liveStats.openTasks.length} open tasks.`,
    hint: 'Pick a suggested prompt below or ask about a month (e.g. "October 2026 supply"), supplier, rep, project ref, or contact.',
    followUps: buildGreetingSuggestions(),
  });

  const buildReportFollowUps = (
    config: TailoredReportConfig,
    recordCount: number
  ): AssistantSuggestedAction[] => {
    const actions: AssistantSuggestedAction[] = [];

    if (perms.printReports && recordCount > 0) {
      actions.push({
        id: 'fu_print',
        label: 'Print / PDF Preview',
        action: 'print_report',
        tone: 'primary',
      });
    }
    if (perms.exportCsv && recordCount > 0) {
      actions.push({
        id: 'fu_csv',
        label: 'Export CSV',
        action: 'export_csv',
      });
    }

    if (config.focus === 'overdue') {
      if (canCreateTasks) {
        actions.push({
          id: 'fu_gen_tasks',
          label: 'Create follow-up tasks',
          action: 'generate_tasks',
          tone: 'emerald',
        });
      }
      if (perms.viewProjects) {
        actions.push({ id: 'fu_projects', label: 'Open Projects tab', action: 'open_projects' });
      }
    } else if (config.focus === 'supply') {
      actions.push({
        id: 'fu_next_month',
        label: 'Next month supply report',
        prompt: 'Next month supply report',
      });
      if (liveStats.overdueRecords.length > 0) {
        actions.push({
          id: 'fu_overdue',
          label: `Overdue WIP call-offs (${liveStats.overdueRecords.length})`,
          prompt: 'Overdue WIP call-offs',
          tone: 'danger',
        });
      }
    } else if (config.focus === 'weighted_leads') {
      actions.push({
        id: 'fu_neg',
        label: `Closing negotiations (${liveStats.negotiatingLeads.length})`,
        prompt: 'Priority closing negotiations',
      });
      actions.push({
        id: 'fu_supply',
        label: 'This month supply report',
        prompt: 'This month supply report',
      });
    } else if (config.focus === 'tasks') {
      if (perms.viewTasks) {
        actions.push({ id: 'fu_open_tasks', label: 'Open Tasks tab', action: 'open_tasks' });
      }
      if (canCreateTasks) {
        actions.push({
          id: 'fu_gen_tasks',
          label: 'Create follow-up tasks',
          action: 'generate_tasks',
        });
      }
    } else {
      actions.push({
        id: 'fu_weighted',
        label: 'Weighted leads forecast',
        prompt: 'Weighted leads forecast',
      });
      if (perms.viewReports) {
        actions.push({ id: 'fu_reports_tab', label: 'Open Reports tab', action: 'open_reports' });
      }
    }

    return actions.slice(0, 5);
  };

  const reportCtx = {
    currentUser,
    perms,
    settings,
    visibleAllRecords,
    visibleTasks,
  };

  const handlePrintTailoredReport = (config: TailoredReportConfig) => {
    if (!perms.printReports) {
      onToast('Printing reports is disabled for your role.');
      return;
    }
    const html = buildTailoredReportPrintHtml(config, reportCtx);
    onPrintHTML(html, reportOrientation);
  };

  const handleExportTailoredCsv = (config: TailoredReportConfig) => {
    if (!perms.exportCsv) {
      onToast('CSV export is disabled for your role.');
      return;
    }
    const { filename, csv } = buildTailoredReportCsv(config, reportCtx);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast(`Exported ${filename}`);
  };

  const buildHelpMessage = (introText?: string): AssistantMessage => {
    const prompts: AssistantSuggestedAction[] = [
      {
        id: 'h_overdue',
        label: 'Overdue WIP call-offs',
        prompt: 'Overdue WIP call-offs',
      },
      {
        id: 'h_neg',
        label: 'Priority closing negotiations',
        prompt: 'Priority closing negotiations',
      },
      {
        id: 'h_tasks',
        label: 'Open & overdue tasks',
        prompt: 'Show open and overdue tasks',
      },
      {
        id: 'h_supply',
        label: 'This month supply report',
        prompt: 'This month supply report',
      },
      {
        id: 'h_weighted',
        label: 'Weighted leads forecast',
        prompt: 'Weighted leads forecast',
      },
      {
        id: 'h_summary',
        label: 'Full pipeline summary',
        prompt: 'Give me a full database summary',
      },
    ];
    if (perms.viewContacts && contacts.length > 0) {
      prompts.push({
        id: 'h_contacts',
        label: 'Architects & QS contacts',
        prompt: 'Show architect and QS contacts',
      });
    }
    return {
      id: nextId('a'),
      sender: 'assistant',
      kind: 'help',
      text: introText || 'Here is what I can help you look up or prepare:',
      hint: 'You can search by project ref, client, supplier (e.g. Hulamin, Swartland), month ("October 2026 supply"), contact name, or request printable reports.',
      followUps: prompts.slice(0, 6),
    };
  };

  const handleQuery = (prompt: string, baseMessages?: AssistantMessage[]) => {
    const trimmed = prompt.trim();
    if (!trimmed) return;

    const userMsg: AssistantMessage = {
      id: nextId('u'),
      sender: 'user',
      kind: 'text',
      text: trimmed,
    };

    const lower = trimmed.toLowerCase();
    let replyMsg: AssistantMessage;

    const wantsTaskCreation =
      /\b(auto-generate|generate|create|add|make)\b.*\btasks?\b/i.test(lower) ||
      lower === 'create follow-up tasks';
    const wantsTasksReport = /\btasks?\s+report\b|\breport.*\btasks?\b/i.test(lower);
    const wantsTasksOverview = /\btasks?\b|\bto[- ]?do\b/i.test(lower) && !wantsTaskCreation && !wantsTasksReport;
    const wantsHelp = /\b(help|what can you|commands|examples|capabilities)\b/i.test(lower);
    const wantsOverdueOnly =
      /\boverdue\b/i.test(lower) &&
      !/\breport\b|\btasks?\b|\bcsv\b|\bprint\b/i.test(lower);
    const wantsClosingNegotiations =
      (/\b(closing|priority|hot)\b.*\bnegotiat/i.test(lower) ||
        /\bfollow[- ]?ups?\b/i.test(lower) ||
        lower === 'priority closing negotiations') &&
      !/\breport\b|\btasks?\b/i.test(lower);
    const wantsContacts =
      perms.viewContacts &&
      (/\b(contacts?|directory|architects?|qs|quantity\s*surveyor|phone|email|call)\b/i.test(
        lower
      ) ||
        contacts.some(
          (c) =>
            (c.name && lower.includes(c.name.toLowerCase())) ||
            (c.company && lower.includes(c.company.toLowerCase()))
        )) &&
      !/\breport\b/i.test(lower);

    if (wantsHelp) {
      replyMsg = buildHelpMessage();
    } else if (wantsTaskCreation) {
      if (!canCreateTasks) {
        replyMsg = {
          id: nextId('a'),
          sender: 'assistant',
          kind: 'text',
          text: 'Task creation is disabled for your role.',
          hint: 'You can still inspect overdue WIP projects or closing negotiations.',
          followUps: [
            { id: 'fu_ov', label: 'Overdue WIP call-offs', prompt: 'Overdue WIP call-offs' },
            {
              id: 'fu_neg',
              label: 'Closing negotiations',
              prompt: 'Priority closing negotiations',
            },
            { id: 'fu_sum', label: 'Pipeline summary', prompt: 'Give me a full database summary' },
          ],
        };
      } else {
        const added = onGenerateTasks();
        const followUps: AssistantSuggestedAction[] = [];
        if (perms.viewTasks) {
          followUps.push({
            id: 'fu_show_tasks',
            label: `Review open tasks (${liveStats.openTasks.length + added})`,
            prompt: 'Show open and overdue tasks',
            tone: 'primary',
          });
          followUps.push({
            id: 'fu_open_tasks_tab',
            label: 'Open Tasks tab',
            action: 'open_tasks',
          });
        }
        if (liveStats.overdueRecords.length > 0) {
          followUps.push({
            id: 'fu_overdue',
            label: `Inspect overdue WIPs (${liveStats.overdueRecords.length})`,
            prompt: 'Overdue WIP call-offs',
          });
        }
        followUps.push({
          id: 'fu_neg',
          label: 'Closing negotiations',
          prompt: 'Priority closing negotiations',
        });

        replyMsg = {
          id: nextId('a'),
          sender: 'assistant',
          kind: 'tasks_created',
          tasksAdded: added,
          text:
            added > 0
              ? `Created ${added} high-priority follow-up task${added === 1 ? '' : 's'} for today.`
              : 'All priority follow-up tasks already exist in your open task queue.',
          hint:
            added > 0
              ? 'New tasks were sourced from overdue WIP call-offs and closing negotiations.'
              : 'Review or complete existing tasks before generating new duplicates.',
          tasks:
            added === 0
              ? [...liveStats.overdueTasks, ...liveStats.openTasks]
                  .filter((t, idx, arr) => arr.findIndex((x) => x.id === t.id) === idx)
                  .slice(0, 4)
              : undefined,
          followUps: followUps.slice(0, 4),
        };
      }
    } else if (wantsTasksOverview) {
      const sortedTasks = [...liveStats.openTasks].sort((a, b) => {
        const aOver = a.dueDate && a.dueDate < today ? 0 : 1;
        const bOver = b.dueDate && b.dueDate < today ? 0 : 1;
        if (aOver !== bOver) return aOver - bOver;
        return String(a.dueDate || '9999-12-31').localeCompare(String(b.dueDate || '9999-12-31'));
      });

      const followUps: AssistantSuggestedAction[] = [];
      if (canCreateTasks) {
        followUps.push({
          id: 'fu_gen',
          label: 'Auto-generate priority tasks',
          action: 'generate_tasks',
          tone: 'emerald',
        });
      }
      if (perms.viewReports) {
        followUps.push({
          id: 'fu_task_rep',
          label: 'Tasks report (Print / CSV)',
          prompt: 'Open and overdue tasks report',
          tone: 'primary',
        });
      }
      if (perms.viewTasks) {
        followUps.push({ id: 'fu_tab', label: 'Open Tasks tab', action: 'open_tasks' });
      }
      if (liveStats.overdueRecords.length > 0) {
        followUps.push({
          id: 'fu_ov_wips',
          label: `Overdue WIPs (${liveStats.overdueRecords.length})`,
          prompt: 'Overdue WIP call-offs',
        });
      }

      replyMsg = {
        id: nextId('a'),
        sender: 'assistant',
        kind: 'tasks_overview',
        text: `${liveStats.openTasks.length} Open Task${liveStats.openTasks.length === 1 ? '' : 's'} (${liveStats.overdueTasks.length} Overdue)`,
        hint:
          liveStats.overdueTasks.length > 0
            ? 'Clear overdue items first or open the Tasks tab to update due dates.'
            : 'No tasks are overdue today — your follow-up schedule is on track.',
        tasks: sortedTasks.slice(0, 6),
        followUps: followUps.slice(0, 4),
      };
    } else if (wantsOverdueOnly) {
      const overdue = liveStats.overdueRecords;
      const atRiskBalance = overdue.reduce((s, r) => {
        const co = getProjectCallOffMetrics(r);
        return s + (co.enabled ? co.balance : Number(r.value) || 0);
      }, 0);

      const followUps: AssistantSuggestedAction[] = [];
      if (canCreateTasks && overdue.length > 0) {
        followUps.push({
          id: 'fu_gen_ov',
          label: 'Create follow-up tasks',
          action: 'generate_tasks',
          tone: 'emerald',
        });
      }
      if (perms.viewReports) {
        followUps.push({
          id: 'fu_ov_report',
          label: 'Overdue WIP report (Print / CSV)',
          prompt: 'Overdue WIP report',
          tone: 'primary',
        });
      }
      if (perms.viewProjects) {
        followUps.push({ id: 'fu_proj', label: 'Open Projects tab', action: 'open_projects' });
      }
      followUps.push({
        id: 'fu_neg',
        label: `Closing negotiations (${liveStats.negotiatingLeads.length})`,
        prompt: 'Priority closing negotiations',
      });

      replyMsg = {
        id: nextId('a'),
        sender: 'assistant',
        kind: 'overdue',
        text: `Overdue WIP Call-Offs (${overdue.length})`,
        items: overdue.slice(0, 6),
        recordCount: overdue.length,
        totalValue: atRiskBalance,
        hint:
          overdue.length > 0
            ? 'Click any project above to update its call-off schedule or target date.'
            : 'All active WIP projects are within their scheduled target dates.',
        followUps: followUps.slice(0, 4),
      };
    } else if (wantsClosingNegotiations) {
      const hot = liveStats.negotiatingLeads;
      const totalVal = hot.reduce((s, r) => s + (Number(r.value) || 0), 0);
      const weightedVal = hot.reduce(
        (s, r) => s + (Number(r.value) || 0) * ((Number(r.probability) || 0) / 100),
        0
      );

      const followUps: AssistantSuggestedAction[] = [];
      if (canCreateTasks && hot.length > 0) {
        followUps.push({
          id: 'fu_gen_hot',
          label: 'Create follow-up tasks',
          action: 'generate_tasks',
          tone: 'emerald',
        });
      }
      if (perms.viewReports) {
        followUps.push({
          id: 'fu_weighted',
          label: 'Weighted leads forecast',
          prompt: 'Weighted leads forecast',
          tone: 'primary',
        });
        followUps.push({
          id: 'fu_tender',
          label: 'Tender stage report',
          prompt: 'Tender leads report',
        });
      }
      if (perms.viewLeads) {
        followUps.push({ id: 'fu_leads', label: 'Open Leads Pipeline', action: 'open_leads' });
      }

      replyMsg = {
        id: nextId('a'),
        sender: 'assistant',
        kind: 'summary',
        text: `Priority Closing Negotiations (${hot.length})`,
        items: hot.slice(0, 6),
        recordCount: hot.length,
        totalValue: totalVal,
        weightedValue: weightedVal,
        hint:
          hot.length > 0
            ? 'Focus on highest-value negotiations above; click a record to convert to WIP when awarded.'
            : 'No leads are currently in Negotiating stage — inspect Tender leads next.',
        followUps: followUps.slice(0, 4),
      };
    } else if (wantsContacts) {
      const stop = new Set([
        'contact',
        'contacts',
        'directory',
        'architect',
        'architects',
        'qs',
        'show',
        'find',
        'lookup',
        'look',
        'up',
        'for',
        'and',
        'the',
        'email',
        'phone',
        'call',
      ]);
      const tokens = lower
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && !stop.has(t));

      const matchedContacts =
        tokens.length === 0
          ? contacts
          : contacts.filter((c) => {
              const hay = `${c.name} ${c.company} ${c.role} ${c.email} ${c.phone}`.toLowerCase();
              return tokens.every((tok) => hay.includes(tok));
            });

      const followUps: AssistantSuggestedAction[] = [];
      if (perms.viewContacts) {
        followUps.push({
          id: 'fu_open_cnt',
          label: 'Open Contacts tab',
          action: 'open_contacts',
          tone: 'primary',
        });
      }
      followUps.push({
        id: 'fu_neg',
        label: 'Closing negotiations',
        prompt: 'Priority closing negotiations',
      });
      if (perms.viewReports) {
        followUps.push({
          id: 'fu_supply',
          label: 'This month supply report',
          prompt: 'This month supply report',
        });
      }

      replyMsg = {
        id: nextId('a'),
        sender: 'assistant',
        kind: 'contacts',
        text:
          tokens.length > 0
            ? `Matching Contacts (${matchedContacts.length})`
            : `Stakeholder Directory (${matchedContacts.length})`,
        contacts: matchedContacts.slice(0, 6),
        hint:
          matchedContacts.length > 0
            ? 'Tap an email or phone number to reach out directly.'
            : 'No saved contact matched that search — open the Contacts tab to add one.',
        followUps,
      };
    } else if (isReportSearchIntent(trimmed, settings, visibleAllRecords)) {
      const { config, scopeNotes } = parseReportSearchIntent(trimmed, reportCtx);
      const report = evaluateTailoredReport(config, scopeNotes, reportCtx);

      replyMsg = {
        id: nextId('a'),
        sender: 'assistant',
        kind: 'report',
        report,
        hint:
          report.recordCount > 0
            ? 'Click any row to open the record, or print / export this tailored slice.'
            : 'No records matched those exact filters — try broadening the month, supplier, or stage.',
        followUps: buildReportFollowUps(config, report.recordCount),
      };
    } else if (
      /\b(summary|overview|database|pipeline|status|briefing|dashboard)\b/i.test(lower)
    ) {
      const totalVal = visibleActiveRecords.reduce((s, r) => s + (Number(r.value) || 0), 0);
      const leadVal = liveStats.leads.reduce((s, r) => s + (Number(r.value) || 0), 0);
      const wipVal = liveStats.wipProjects.reduce((s, r) => s + (Number(r.value) || 0), 0);

      const followUps: AssistantSuggestedAction[] = [];
      if (liveStats.overdueRecords.length > 0) {
        followUps.push({
          id: 'fu_ov',
          label: `Overdue WIPs (${liveStats.overdueRecords.length})`,
          prompt: 'Overdue WIP call-offs',
          tone: 'danger',
        });
      }
      if (liveStats.negotiatingLeads.length > 0) {
        followUps.push({
          id: 'fu_neg',
          label: `Closing negotiations (${liveStats.negotiatingLeads.length})`,
          prompt: 'Priority closing negotiations',
          tone: 'primary',
        });
      }
      if (perms.viewReports) {
        followUps.push({
          id: 'fu_supply',
          label: 'This month supply report',
          prompt: 'This month supply report',
        });
        if (perms.canSeeFinancials) {
          followUps.push({
            id: 'fu_weighted',
            label: 'Weighted leads forecast',
            prompt: 'Weighted leads forecast',
          });
        }
      }
      if (liveStats.topSupplier) {
        followUps.push({
          id: 'fu_sup',
          label: `${liveStats.topSupplier} report`,
          prompt: `${liveStats.topSupplier} supply report`,
        });
      }

      replyMsg = {
        id: nextId('a'),
        sender: 'assistant',
        kind: 'summary',
        text: `Active Pipeline Summary (${visibleActiveRecords.length} records)`,
        totalValue: totalVal,
        weightedValue: leadVal,
        recordCount: visibleActiveRecords.length,
        items: [...liveStats.overdueRecords, ...liveStats.negotiatingLeads].slice(0, 5),
        hint: `${liveStats.leads.length} active leads (${
          canSeeFinancials ? formatZAR(leadVal) : 'Restricted'
        }) · ${liveStats.wipProjects.length} WIP (${
          canSeeFinancials ? formatZAR(wipVal) : 'Restricted'
        }) · ${liveStats.suppliedProjects.length} Supplied · ${liveStats.openTasks.length} open tasks.`,
        followUps: followUps.slice(0, 5),
      };
    } else {
      // Direct record search by keyword (ref, name, client, location, supplier, rep)
      const tokens = lower
        .replace(/[^a-z0-9\s-]/gi, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 2 && !['find', 'show', 'search', 'for', 'the', 'what', 'who', 'where'].includes(t));

      const matched =
        tokens.length > 0
          ? visibleActiveRecords.filter((r) => {
              const hay = `${r.ref} ${r.name} ${r.client} ${r.location} ${r.supplier} ${r.rep} ${getStageLabel(
                r.stage
              )} ${r.notes}`.toLowerCase();
              return tokens.every((tok) => hay.includes(tok));
            })
          : [];

      if (matched.length > 0) {
        const totalVal = matched.reduce((s, r) => s + (Number(r.value) || 0), 0);
        const followUps: AssistantSuggestedAction[] = [
          {
            id: 'fu_rep_query',
            label: 'Generate printable report for this',
            prompt: `${trimmed} report`,
            tone: 'primary',
          },
          {
            id: 'fu_summary',
            label: 'Full pipeline summary',
            prompt: 'Give me a full database summary',
          },
        ];
        if (canCreateTasks) {
          followUps.push({
            id: 'fu_tasks',
            label: 'Auto-generate follow-up tasks',
            action: 'generate_tasks',
          });
        }
        replyMsg = {
          id: nextId('a'),
          sender: 'assistant',
          kind: 'summary',
          text: `Matching Active Records (${matched.length})`,
          items: matched.slice(0, 6),
          recordCount: matched.length,
          totalValue: totalVal,
          hint: 'Click a matching record to view call-offs, notes, or stage controls.',
          followUps,
        };
      } else {
        replyMsg = buildHelpMessage(
          `I couldn't find a specific match for "${trimmed}". Try one of these quick actions:`
        );
      }
    }

    setMessages((prev) => [...(baseMessages ?? prev), userMsg, replyMsg]);
  };

  const handleFollowUpAction = (
    item: AssistantSuggestedAction,
    reportConfig?: TailoredReportConfig
  ) => {
    if (item.action === 'print_report' && reportConfig) {
      handlePrintTailoredReport(reportConfig);
      return;
    }
    if (item.action === 'export_csv' && reportConfig) {
      handleExportTailoredCsv(reportConfig);
      return;
    }
    if (item.action === 'generate_tasks') {
      handleQuery('Auto-generate priority follow-up tasks');
      return;
    }
    if (item.action === 'open_tasks') {
      onSwitchTab('tasks');
      onClose();
      return;
    }
    if (item.action === 'open_reports') {
      onSwitchTab('reports');
      onClose();
      return;
    }
    if (item.action === 'open_leads') {
      onSwitchTab('leads');
      onClose();
      return;
    }
    if (item.action === 'open_projects') {
      onSwitchTab('projects');
      onClose();
      return;
    }
    if (item.action === 'open_contacts') {
      onSwitchTab('contacts');
      onClose();
      return;
    }
    if (item.prompt) {
      handleQuery(item.prompt);
    }
  };

  useEffect(() => {
    if (open) {
      const greet = makeGreeting();
      if (initialPrompt) {
        handleQuery(initialPrompt, [greet]);
      } else {
        setMessages([greet]);
      }
    }
  }, [open, initialPrompt]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    handleQuery(input);
    setInput('');
  };

  const handleReset = () => {
    setMessages([makeGreeting()]);
    onToast('Assistant conversation reset');
  };

  const renderFollowUps = (
    followUps?: AssistantSuggestedAction[],
    reportConfig?: TailoredReportConfig,
    label = 'Suggested follow-ups'
  ) => {
    if (!followUps || followUps.length === 0) return null;
    return (
      <div className="pt-2 mt-2 border-t border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
        <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
          {label}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {followUps.map((fu) => {
            const toneClass =
              fu.tone === 'primary'
                ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60'
                : fu.tone === 'danger'
                ? 'border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60'
                : fu.tone === 'emerald'
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                : 'border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-100 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300';

            return (
              <button
                key={fu.id}
                type="button"
                onClick={() => handleFollowUpAction(fu, reportConfig)}
                className={`px-2.5 py-1 border text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${toneClass}`}
              >
                <span>{fu.label}</span>
                <ArrowRight className="w-2.5 h-2.5 opacity-70" />
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      id="assistant-drawer"
      className="fixed inset-y-0 right-0 z-50 w-full sm:w-[440px] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
    >
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-indigo-600 text-white">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-5 h-5" />
          <div>
            <div className="text-sm font-black">Contract Local Assistant</div>
            <div className="text-[10px] uppercase tracking-wider text-indigo-200">
              {isBasicAssistant
                ? 'Basic Assistant · Own FY Deals & Tasks'
                : 'Advanced Assistant · Multi-FY & Team Analytics'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleReset}
            className="px-2.5 py-1.5 bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
            title="Reset Assistant Conversation"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-white/15 cursor-pointer"
            title="Close Assistant"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div ref={listRef} className="flex-1 p-4 overflow-y-auto space-y-3 text-xs">
        {messages.map((m) => {
          if (m.sender === 'user') {
            return (
              <div key={m.id} className="p-3 bg-indigo-600 text-white ml-8 font-medium">
                {m.text}
              </div>
            );
          }

          if (m.kind === 'greeting') {
            return (
              <div
                key={m.id}
                className="p-3.5 bg-slate-100 dark:bg-slate-800 space-y-2 border border-slate-200/80 dark:border-slate-700/80"
              >
                <div className="font-black text-slate-900 dark:text-white">
                  Welcome, {currentUser.name}. How can I assist you today?
                </div>
                {m.text && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                    {m.text}
                  </p>
                )}
                {m.hint && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.hint}</p>
                )}
                {renderFollowUps(m.followUps, undefined, 'Suggested prompts')}
              </div>
            );
          }

          if (m.kind === 'help') {
            return (
              <div
                key={m.id}
                className="p-3.5 bg-slate-100 dark:bg-slate-800 mr-4 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5"
              >
                <div className="font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>{m.text}</span>
                </div>
                {m.hint && <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.hint}</p>}
                {renderFollowUps(m.followUps, undefined, 'Try one of these')}
              </div>
            );
          }

          if (m.kind === 'overdue') {
            return (
              <div
                key={m.id}
                className="p-3.5 bg-slate-100 dark:bg-slate-800 mr-4 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-rose-600">
                    {m.text || `Overdue WIP Call-Offs (${m.recordCount ?? 0})`}
                  </div>
                  {typeof m.totalValue === 'number' && (m.recordCount ?? 0) > 0 && (
                    <span className="font-mono text-[11px] font-bold text-rose-600 sensitive-value tabular-nums">
                      {canSeeFinancials ? formatZAR(m.totalValue) : 'Restricted'}
                    </span>
                  )}
                </div>
                <ul className="space-y-1.5 pt-1">
                  {m.items && m.items.length > 0 ? (
                    m.items.map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => onOpenRecord(r.id, r.type)}
                          className="text-left hover:underline cursor-pointer w-full"
                        >
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            <strong>{r.ref}</strong>: {r.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {r.supplier} · Target {r.targetDate} · {r.rep}
                          </div>
                        </button>
                      </li>
                    ))
                  ) : (
                    <li className="text-emerald-600 font-medium">None overdue today.</li>
                  )}
                </ul>
                {m.hint && <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.hint}</p>}
                {renderFollowUps(m.followUps)}
              </div>
            );
          }

          if (m.kind === 'tasks_created' || m.kind === 'tasks_overview') {
            return (
              <div
                key={m.id}
                className="p-3.5 bg-slate-100 dark:bg-slate-800 mr-4 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5"
              >
                <div
                  className={`font-bold flex items-center gap-1.5 ${
                    m.kind === 'tasks_created' && (m.tasksAdded ?? 0) > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-indigo-600 dark:text-indigo-400'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                  <span>{m.text}</span>
                </div>
                {m.hint && <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.hint}</p>}
                {m.tasks && m.tasks.length > 0 && (
                  <ul className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-700">
                    {m.tasks.map((t) => {
                      const isOver = !t.done && Boolean(t.dueDate && t.dueDate < today);
                      return (
                        <li key={t.id} className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-slate-800 dark:text-slate-100 truncate">
                              {t.text}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {t.assignee || 'Unassigned'} · {t.priority}
                            </div>
                          </div>
                          <span
                            className={`font-mono text-[10px] font-bold shrink-0 ${
                              isOver ? 'text-rose-600' : 'text-slate-500'
                            }`}
                          >
                            {isOver ? `Overdue (${t.dueDate})` : t.dueDate || 'No date'}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {renderFollowUps(m.followUps)}
              </div>
            );
          }

          if (m.kind === 'contacts') {
            return (
              <div
                key={m.id}
                className="p-3.5 bg-slate-100 dark:bg-slate-800 mr-4 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5"
              >
                <div className="font-bold text-indigo-600 dark:text-indigo-400">{m.text}</div>
                {m.contacts && m.contacts.length > 0 && (
                  <ul className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-700">
                    {m.contacts.map((c) => {
                      const mailHref = getSafeMailtoHref(c.email);
                      const telHref = getSafeTelHref(c.phone);
                      return (
                        <li key={c.id} className="space-y-0.5">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {c.name}{' '}
                            <span className="font-normal text-[11px] text-indigo-600 dark:text-indigo-400">
                              · {c.role || 'Stakeholder'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                            <Building2 className="w-3 h-3 shrink-0 text-slate-400" />
                            <span>{c.company}</span>
                          </div>
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                            {mailHref && (
                              <a
                                href={mailHref}
                                className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-indigo-600"
                              >
                                <Mail className="w-3 h-3" />
                                <span className="break-all">{c.email}</span>
                              </a>
                            )}
                            {telHref && (
                              <a
                                href={telHref}
                                className="inline-flex items-center gap-1 font-mono text-slate-600 dark:text-slate-300 hover:text-indigo-600"
                              >
                                <Phone className="w-3 h-3" />
                                <span>{c.phone}</span>
                              </a>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {m.hint && <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.hint}</p>}
                {renderFollowUps(m.followUps)}
              </div>
            );
          }

          if (m.kind === 'report' && m.report) {
            const rpt = m.report;
            return (
              <div
                key={m.id}
                className="p-3.5 bg-slate-100 dark:bg-slate-800 mr-4 border border-slate-200/70 dark:border-slate-700/70 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                      <FileBarChart2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{rpt.config.title}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {rpt.appliedFilters.length > 0
                        ? rpt.appliedFilters.join(' · ')
                        : rpt.config.subtitle}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {perms.printReports && rpt.recordCount > 0 && (
                      <button
                        type="button"
                        onClick={() => handlePrintTailoredReport(rpt.config)}
                        title="Print / Preview Report"
                        className="p-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 hover:border-indigo-500 text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {perms.exportCsv && rpt.recordCount > 0 && (
                      <button
                        type="button"
                        onClick={() => handleExportTailoredCsv(rpt.config)}
                        title="Export CSV"
                        className="p-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 hover:border-indigo-500 text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {rpt.scopeNotes.length > 0 && (
                  <div className="p-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200">
                    {rpt.scopeNotes.join(' ')}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                      {rpt.primaryMetricLabel}
                    </div>
                    <div className="font-mono font-black text-slate-900 dark:text-white sensitive-value tabular-nums">
                      {rpt.config.preset === 'tasks'
                        ? rpt.primaryMetricValue
                        : canSeeFinancials
                        ? formatZAR(rpt.primaryMetricValue)
                        : 'Restricted'}
                    </div>
                  </div>
                  <div className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                      {rpt.secondaryMetricLabel || 'Matched Records'}
                    </div>
                    <div className="font-mono font-black text-slate-900 dark:text-white sensitive-value tabular-nums">
                      {rpt.config.preset === 'tasks'
                        ? rpt.secondaryMetricValue ?? 0
                        : typeof rpt.secondaryMetricValue === 'number'
                        ? canSeeFinancials
                          ? formatZAR(rpt.secondaryMetricValue)
                          : 'Restricted'
                        : rpt.recordCount}
                    </div>
                  </div>
                </div>

                {rpt.items.length > 0 && (
                  <ul className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-700">
                    {rpt.items.slice(0, 6).map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onOpenRecord(item.id, item.type)}
                          className="w-full text-left hover:underline cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white truncate">
                              <strong>{item.ref}</strong>: {item.title}
                            </span>
                            <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200 sensitive-value shrink-0 tabular-nums">
                              {canSeeFinancials
                                ? formatZAR(
                                    typeof item.periodValue === 'number'
                                      ? item.periodValue
                                      : item.value
                                  )
                                : 'Restricted'}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {item.stageLabel} · {item.date}
                            {item.callOffSummary ? ` · ${item.callOffSummary}` : ''}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {rpt.matchedTaskPreview && rpt.matchedTaskPreview.length > 0 && (
                  <ul className="space-y-1 pt-1 border-t border-slate-200 dark:border-slate-700">
                    {rpt.matchedTaskPreview.map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate font-medium">{t.text}</span>
                        <span className="font-mono text-[10px] text-slate-500 shrink-0">
                          {t.status} · {t.dueDate}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {m.hint && <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.hint}</p>}
                {renderFollowUps(m.followUps, rpt.config)}
              </div>
            );
          }

          return (
            <div
              key={m.id}
              className="p-3.5 bg-slate-100 dark:bg-slate-800 mr-4 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5"
            >
              <div className="font-bold text-indigo-600 dark:text-indigo-400">{m.text}</div>
              {typeof m.totalValue === 'number' && (
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <p>
                    Total Value:{' '}
                    <strong className="font-mono sensitive-value tabular-nums">
                      {canSeeFinancials ? formatZAR(m.totalValue) : 'Restricted'}
                    </strong>
                  </p>
                  {typeof m.weightedValue === 'number' && m.weightedValue > 0 && (
                    <p className="text-slate-600 dark:text-slate-300">
                      {m.text?.includes('Negotiations') ? 'Weighted:' : 'Leads Book:'}{' '}
                      <strong className="font-mono sensitive-value tabular-nums">
                        {canSeeFinancials ? formatZAR(m.weightedValue) : 'Restricted'}
                      </strong>
                    </p>
                  )}
                </div>
              )}
              {m.items && m.items.length > 0 && (
                <ul className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-700">
                  {m.items.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => onOpenRecord(r.id, r.type)}
                        className="w-full text-left hover:underline cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">
                            <strong>{r.ref}</strong>: {r.name}
                          </span>
                          <span className="font-mono text-[11px] font-bold sensitive-value shrink-0 tabular-nums">
                            {canSeeFinancials ? formatZAR(r.value) : 'Restricted'}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {getStageLabel(r.stage)} · {r.client} · {r.targetDate}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {m.hint && <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.hint}</p>}
              {renderFollowUps(m.followUps)}
            </div>
          );
        })}
      </div>

      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about deals, overdue WIPs, contacts, or reports..."
          className="flex-1 px-3.5 py-2.5 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button
          type="submit"
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
        >
          Ask
        </button>
      </form>
    </div>
  );
};

