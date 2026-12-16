import React, { useMemo, useState } from 'react';
import type { CRMRecord, RolePermissionProfile } from '../types/crm';
import { formatZAR, getStageLabel } from '../data/crmData';

interface ArchiveViewProps {
  perms: RolePermissionProfile;
  visibleAllRecords: CRMRecord[];
  onRestoreRecord: (id: string) => void;
}

export const ArchiveView: React.FC<ArchiveViewProps> = ({
  perms,
  visibleAllRecords,
  onRestoreRecord,
}) => {
  const [search, setSearch] = useState('');
  const canRestore = perms.archiveAndCompleteRecords;

  const items = useMemo(() => {
    const q = search.toLowerCase().trim();
    return visibleAllRecords.filter(
      (r) =>
        r.archived &&
        (!q || `${r.ref} ${r.name} ${r.client} ${r.rep} ${r.stage}`.toLowerCase().includes(q))
    );
  }, [visibleAllRecords, search]);

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            Workspace Archive
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Completed projects and Lost opportunities are automatically archived here
          </p>
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search archived records..."
          className="w-full sm:w-72 px-3.5 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        />
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-black uppercase tracking-wider text-slate-500">
                <th className="p-3.5">Ref #</th>
                <th className="p-3.5">Project &amp; Client</th>
                <th className="p-3.5">Archive Status</th>
                <th className="p-3.5">Consultant</th>
                <th className="p-3.5 text-right">Value (ZAR)</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {items.length > 0 ? (
                items.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="p-3.5 font-mono font-bold whitespace-nowrap">{r.ref}</td>
                    <td className="p-3.5">
                      <div className="font-bold">{r.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {r.client} · {r.location}
                      </div>
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span className="px-2.5 py-0.5 text-[10px] font-black uppercase bg-slate-200 text-slate-800">
                        {getStageLabel(r.stage)}
                      </span>
                    </td>
                    <td className="p-3.5">{r.rep}</td>
                    <td className="p-3.5 text-right font-mono font-bold whitespace-nowrap sensitive-value tabular-nums">
                      {formatZAR(r.value)}
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      {canRestore ? (
                        <button
                          type="button"
                          onClick={() => onRestoreRecord(r.id)}
                          className="px-3 py-1.5 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 font-bold cursor-pointer"
                        >
                          Restore
                        </button>
                      ) : (
                        <span className="text-slate-400">Locked</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    No archived records found.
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
