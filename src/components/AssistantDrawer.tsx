import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Sparkles, X } from 'lucide-react';
import type {
  AssistantMessage,
  CRMRecord,
  CRMUser,
  RecordType,
  RolePermissionProfile,
} from '../types/crm';
import { formatStageDisplay, formatZAR, isProjectOverdue } from '../data/crmData';

interface AssistantDrawerProps {
  open: boolean;
  initialPrompt: string | null;
  currentUser: CRMUser;
  perms: RolePermissionProfile;
  visibleActiveRecords: CRMRecord[];
  onClose: () => void;
  onGenerateTasks: () => number;
  onOpenRecord: (id: string, type: RecordType) => void;
  onToast: (msg: string) => void;
}

export const AssistantDrawer: React.FC<AssistantDrawerProps> = ({
  open,
  initialPrompt,
  currentUser,
  perms,
  visibleActiveRecords,
  onClose,
  onGenerateTasks,
  onOpenRecord,
  onToast,
}) => {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  const isBasicAssistant = perms.assistantLevel !== 'advanced';
  const canCreateTasks = perms.createAndEditTasks;

  const makeGreeting = (): AssistantMessage => ({
    id: 'greet_' + Date.now(),
    sender: 'assistant',
    kind: 'greeting',
  });

  const handleQuery = (prompt: string, baseMessages?: AssistantMessage[]) => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    const userMsg: AssistantMessage = {
      id: 'u_' + Date.now(),
      sender: 'user',
      kind: 'text',
      text: trimmed,
    };

    const lower = trimmed.toLowerCase();
    let replyMsg: AssistantMessage;

    if (lower.includes('overdue')) {
      const overdue = visibleActiveRecords.filter(isProjectOverdue);
      replyMsg = {
        id: 'a_' + (Date.now() + 1),
        sender: 'assistant',
        kind: 'overdue',
        items: overdue.slice(0, 6),
        recordCount: overdue.length,
      };
    } else if (lower.includes('task')) {
      if (!canCreateTasks) {
        replyMsg = {
          id: 'a_' + (Date.now() + 1),
          sender: 'assistant',
          kind: 'text',
          text: 'Task creation is disabled for your role.',
        };
      } else {
        const added = onGenerateTasks();
        replyMsg = {
          id: 'a_' + (Date.now() + 1),
          sender: 'assistant',
          kind: 'tasks_created',
          tasksAdded: added,
        };
      }
    } else if (lower.includes('follow') || lower.includes('negotiat') || lower.includes('priority')) {
      const hot = visibleActiveRecords.filter(
        (r) => r.type === 'lead' && formatStageDisplay(r.stage) === 'Negotiating'
      );
      replyMsg = {
        id: 'a_' + (Date.now() + 1),
        sender: 'assistant',
        kind: 'summary',
        text: `Priority Closing Negotiations (${hot.length})`,
        items: hot.slice(0, 6),
        recordCount: hot.length,
        totalValue: hot.reduce((s, r) => s + (Number(r.value) || 0), 0),
      };
    } else {
      const totalVal = visibleActiveRecords.reduce((s, r) => s + (Number(r.value) || 0), 0);
      replyMsg = {
        id: 'a_' + (Date.now() + 1),
        sender: 'assistant',
        kind: 'summary',
        text: `Active Pipeline Summary (${visibleActiveRecords.length} records)`,
        recordCount: visibleActiveRecords.length,
        totalValue: totalVal,
      };
    }

    setMessages((prev) => [...(baseMessages ?? prev), userMsg, replyMsg]);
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

  return (
    <div
      id="assistant-drawer"
      className="fixed inset-y-0 right-0 z-50 w-full sm:w-[420px] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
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
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleQuery('Give me a full database summary')}
                    className="px-2.5 py-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 font-bold cursor-pointer"
                  >
                    Database Summary
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuery('Overdue WIP call-offs')}
                    className="px-2.5 py-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 font-bold cursor-pointer"
                  >
                    Overdue Call-Offs
                  </button>
                  {canCreateTasks && (
                    <button
                      type="button"
                      onClick={() => handleQuery('Auto-generate priority follow-up tasks')}
                      className="px-2.5 py-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 font-bold cursor-pointer"
                    >
                      Create Follow-Up Tasks
                    </button>
                  )}
                </div>
              </div>
            );
          }

          if (m.kind === 'overdue') {
            return (
              <div
                key={m.id}
                className="p-3.5 bg-slate-100 dark:bg-slate-800 mr-4 border border-slate-200/70 dark:border-slate-700/70"
              >
                <div className="font-bold text-rose-600">
                  Overdue WIP Call-Offs ({m.recordCount ?? 0})
                </div>
                <ul className="mt-1.5 space-y-1">
                  {m.items && m.items.length > 0 ? (
                    m.items.map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => onOpenRecord(r.id, r.type)}
                          className="text-left hover:underline cursor-pointer"
                        >
                          <strong>{r.ref}</strong>: {r.name} ({r.targetDate})
                        </button>
                      </li>
                    ))
                  ) : (
                    <li>None overdue</li>
                  )}
                </ul>
              </div>
            );
          }

          if (m.kind === 'tasks_created') {
            return (
              <div
                key={m.id}
                className="p-3.5 bg-slate-100 dark:bg-slate-800 mr-4 border border-slate-200/70 dark:border-slate-700/70"
              >
                <div className="font-bold text-emerald-600">
                  Created {m.tasksAdded ?? 0} follow-up task(s).
                </div>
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
                <p>
                  Total Value:{' '}
                  <strong className="font-mono sensitive-value tabular-nums">
                    {formatZAR(m.totalValue)}
                  </strong>
                </p>
              )}
              {m.items && m.items.length > 0 && (
                <ul className="space-y-1 pt-1 border-t border-slate-200 dark:border-slate-700">
                  {m.items.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => onOpenRecord(r.id, r.type)}
                        className="text-left hover:underline cursor-pointer"
                      >
                        <strong>{r.ref}</strong>: {r.name} ·{' '}
                        <span className="font-mono sensitive-value">{formatZAR(r.value)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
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
          placeholder="Ask Assistant or tailor a report..."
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
