import React, { useEffect, useState } from 'react';
import { ClipboardCheck, FileBarChart2, X } from 'lucide-react';
import type {
  CRMRecord,
  CRMSettings,
  CRMUser,
  ProjectCallOff,
  RecordType,
  ReportOrientation,
  RolePermissionProfile,
} from '../types/crm';
import {
  escapeHTML,
  formatStageDisplay,
  formatZAR,
  generateNextSystemRef,
  getEarliestCallOffDate,
  getProjectCallOffMetrics,
  getStageLabel,
  getStageProbability,
  getTodayISODate,
} from '../data/crmData';

interface RecordModalProps {
  open: boolean;
  record: CRMRecord | null;
  defaultType: RecordType;
  allRecords: CRMRecord[];
  currentUser: CRMUser;
  perms: RolePermissionProfile;
  settings: CRMSettings;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    ref: string;
    type: RecordType;
    stage: string;
    name: string;
    client: string;
    value: number;
    probability: number;
    targetDate: string;
    supplier: string;
    rep: string;
    location: string;
    callOffsEnabled: boolean;
    callOffs: ProjectCallOff[];
    notes: string;
  }) => void;
  onConvertLead: (id: string) => void;
  onCompleteProject: (id: string) => void;
  onToggleArchive: (id: string) => void;
  onPrintHTML: (html: string, orientation: ReportOrientation) => void;
  onToast: (msg: string) => void;
}

export const RecordModal: React.FC<RecordModalProps> = ({
  open,
  record,
  defaultType,
  allRecords,
  currentUser,
  perms,
  settings,
  onClose,
  onSave,
  onConvertLead,
  onCompleteProject,
  onToggleArchive,
  onPrintHTML,
  onToast,
}) => {
  const type: RecordType = record ? record.type : defaultType;
  const editable = record
    ? perms.editScope === 'all' || (perms.editScope === 'own' && record.rep === currentUser.name)
    : perms.createRecords;
  const canEditCallOffs = editable && perms.editCallOffs;
  const canReassign = editable && perms.reassignConsultant;
  const canConvert = editable && perms.convertLeadToProject;
  const canArchiveOrComplete = editable && perms.archiveAndCompleteRecords;
  const canPrintProject = perms.printProjectPdfs;

  const consultants = settings.users.filter((u) => u.role !== 'Receptionist');
  const systemRef = record ? record.ref : generateNextSystemRef(allRecords, type);

  const [stage, setStage] = useState<string>('Spec');
  const [name, setName] = useState('');
  const [client, setClient] = useState('');
  const [value, setValue] = useState<number>(950000);
  const [targetDate, setTargetDate] = useState(getTodayISODate());
  const [supplier, setSupplier] = useState(settings.suppliers[0] || '');
  const [rep, setRep] = useState(currentUser.name);
  const [location, setLocation] = useState('Cape Town CBD');
  const [notes, setNotes] = useState('');

  const [callOffsEnabled, setCallOffsEnabled] = useState(false);
  const [callOffsDraft, setCallOffsDraft] = useState<ProjectCallOff[]>([]);
  const [coRef, setCoRef] = useState('');
  const [coDate, setCoDate] = useState(getTodayISODate());
  const [coValue, setCoValue] = useState('');
  const [coDelNr, setCoDelNr] = useState('');

  useEffect(() => {
    if (!open) return;
    const initType: RecordType = record ? record.type : defaultType;
    const initRef = record ? record.ref : generateNextSystemRef(allRecords, initType);
    const initStage = record
      ? formatStageDisplay(record.stage)
      : initType === 'project'
      ? 'WIP'
      : 'Spec';

    setStage(initStage);
    setName(record ? record.name : '');
    setClient(record ? record.client : '');
    setValue(record ? record.value : 950000);
    setTargetDate(record ? record.targetDate : getTodayISODate());
    setSupplier(record ? record.supplier : settings.suppliers[0] || '');
    setRep(record ? record.rep : currentUser.name || consultants[0]?.name || '');
    setLocation(record ? record.location : 'Cape Town CBD');
    setNotes(record ? record.notes || '' : '');

    const draft =
      record && Array.isArray(record.callOffs) ? record.callOffs.map((c) => ({ ...c })) : [];
    setCallOffsEnabled(Boolean(record && record.callOffsEnabled));
    setCallOffsDraft(draft);
    setCoRef(`${initRef}-0${draft.length + 1}`);
    setCoDate(record ? record.targetDate : getTodayISODate());
    setCoValue('');
    setCoDelNr('');
  }, [open, record, defaultType]);

  if (!open) return null;

  const probability = getStageProbability(stage);
  const isCallOffScheduleActive = type === 'project' && callOffsEnabled;
  const scheduledCallOffDate = isCallOffScheduleActive ? getEarliestCallOffDate(callOffsDraft) : '';
  const effectiveDate = scheduledCallOffDate || targetDate;

  const callOffMetrics = getProjectCallOffMetrics({
    value,
    callOffsEnabled: isCallOffScheduleActive,
    callOffs: callOffsDraft,
    stage,
    type,
  });

  const handleAddCallOff = () => {
    const val = Number(coValue) || 0;
    if (val <= 0) {
      onToast('Enter a valid call-off ZAR value.');
      return;
    }
    const nextRef = coRef.trim() || `${systemRef}-0${callOffsDraft.length + 1}`;
    const delNote = coDelNr.trim();
    const nextList = [
      ...callOffsDraft,
      {
        id: 'co_' + Date.now(),
        ref: nextRef,
        date: coDate || getTodayISODate(),
        value: val,
        delNoteNr: delNote,
      },
    ];
    setCallOffsDraft(nextList);
    setCoRef(`${systemRef}-0${nextList.length + 1}`);
    setCoValue('');
    setCoDelNr('');
    onToast(
      delNote
        ? `Call-off ${nextRef} added & deducted via Del Note ${delNote}`
        : `Call-off ${nextRef} scheduled`
    );
  };

  const handleUpdateCallOffField = (
    index: number,
    field: keyof Pick<ProjectCallOff, 'ref' | 'date' | 'value' | 'delNoteNr'>,
    rawVal: string
  ) => {
    setCallOffsDraft((prev) =>
      prev.map((co, i) => {
        if (i !== index) return co;
        if (field === 'value') {
          return { ...co, value: Math.max(0, Number(rawVal) || 0) };
        }
        return { ...co, [field]: rawVal };
      })
    );
  };

  const handleRemoveCallOff = (index: number) => {
    setCallOffsDraft((prev) => prev.filter((_, i) => i !== index));
  };

  const handleTailoredReport = (reportKind: 'progress' | 'handover') => {
    if (!canPrintProject) {
      onToast('Project PDF reports are disabled for your role.');
      return;
    }
    const tranches = isCallOffScheduleActive ? callOffsDraft : [];
    const isHandover = reportKind === 'handover';
    const logoSrc = (settings.customLogo || '').trim();
    const moneyStr = (v: number | string | undefined) =>
      perms.canSeeFinancials ? formatZAR(v) : 'Restricted';

    const callOffsTableHTML = tranches.length
      ? `
        <table style="margin-top:10px;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th>Ref</th>
              <th>Call-off date</th>
              <th>Del Note</th>
              <th style="text-align:right;">Value (ZAR)</th>
            </tr>
          </thead>
          <tbody>
            ${tranches
              .map(
                (c) => `
              <tr>
                <td style="font-family:monospace;font-weight:700;">${escapeHTML(c.ref)}</td>
                <td style="font-family:monospace;">${escapeHTML(c.date || '—')}</td>
                <td style="font-family:monospace;">${escapeHTML(c.delNoteNr?.trim() || 'Pending')}</td>
                <td style="text-align:right;font-family:monospace;font-weight:700;">${moneyStr(c.value)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `
      : `<div style="margin-top:8px;padding:10px;border:1px solid #cbd5e1;font-size:11px;color:#475569;">${
          isHandover
            ? 'Full contract scope delivered and verified on site.'
            : 'No phased call-off tranches logged yet; scheduled against primary supply date.'
        }</div>`;

    const handoverSignoffHTML = isHandover
      ? `
        <div style="margin-top:18px;border:1px solid #0f172a;padding:12px;">
          <div style="font-size:12px;font-weight:900;text-transform:uppercase;margin-bottom:8px;">Site Hand-Over &amp; Practical Completion Verification</div>
          <ul style="margin:0 0 14px 18px;padding:0;font-size:11px;line-height:1.6;">
            <li>All specified <strong>${escapeHTML(supplier)}</strong> materials delivered to <strong>${escapeHTML(location)}</strong> in accordance with approved architectural schedules.</li>
            <li>Delivery notes, acoustic/fire compliance data sheets, and manufacturer warranty documentation issued to <strong>${escapeHTML(client)}</strong>.</li>
            <li>Site inspection completed with zero outstanding snag items preventing practical hand-over.</li>
          </ul>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:24px;font-size:11px;">
            <div>
              <div style="border-bottom:1px solid #0f172a;height:28px;"></div>
              <div style="margin-top:4px;font-weight:800;">Specification Consultant: ${escapeHTML(rep)}</div>
              <div style="color:#475569;">Date: ${escapeHTML(getTodayISODate())}</div>
            </div>
            <div>
              <div style="border-bottom:1px solid #0f172a;height:28px;"></div>
              <div style="margin-top:4px;font-weight:800;">Client / Principal Agent Sign-Off (${escapeHTML(client)})</div>
              <div style="color:#475569;">Name, Designation &amp; Date</div>
            </div>
          </div>
        </div>
      `
      : '';

    const html = `
      <div style="margin-bottom:14px;border-bottom:2px solid #0f172a;padding-bottom:10px;display:flex;justify-content:space-between;align-items:flex-end;">
        <div>
          ${logoSrc ? `<img src="${escapeHTML(logoSrc)}" alt="Logo" style="max-height:64px;width:auto;margin-bottom:6px;" />` : ''}
          <div style="font-size:18px;font-weight:900;text-transform:uppercase;">${
            isHandover ? 'Project Hand-Over Certificate' : 'Contract Progress & Supply Report'
          }</div>
          <div style="font-size:11px;font-weight:700;color:#475569;">Contract CRM · ${escapeHTML(systemRef)} — ${escapeHTML(name)}</div>
        </div>
        <div style="text-align:right;font-size:10px;">
          <div><strong>Date Issued:</strong> ${escapeHTML(getTodayISODate())}</div>
          <div><strong>Stage:</strong> ${escapeHTML(getStageLabel(stage))}</div>
        </div>
      </div>

      <table>
        <tbody>
          <tr>
            <td style="width:22%;background:#f8fafc;font-weight:800;">Project Reference</td>
            <td style="width:28%;font-family:monospace;font-weight:700;">${escapeHTML(systemRef)}</td>
            <td style="width:22%;background:#f8fafc;font-weight:800;">Client / Developer</td>
            <td style="width:28%;">${escapeHTML(client)}</td>
          </tr>
          <tr>
            <td style="background:#f8fafc;font-weight:800;">Site Location</td>
            <td>${escapeHTML(location)}</td>
            <td style="background:#f8fafc;font-weight:800;">Primary Supplier</td>
            <td>${escapeHTML(supplier)}</td>
          </tr>
          <tr>
            <td style="background:#f8fafc;font-weight:800;">Consultant</td>
            <td>${escapeHTML(rep)}</td>
            <td style="background:#f8fafc;font-weight:800;">Supply Date</td>
            <td style="font-family:monospace;">${escapeHTML(effectiveDate)}</td>
          </tr>
          <tr>
            <td style="background:#f8fafc;font-weight:800;">Contract Value</td>
            <td style="font-family:monospace;font-weight:800;">${moneyStr(value)}</td>
            <td style="background:#f8fafc;font-weight:800;">Secured Revenue</td>
            <td style="font-family:monospace;font-weight:800;">${moneyStr(callOffMetrics.securedRevenue)}</td>
          </tr>
          <tr>
            <td style="background:#f8fafc;font-weight:800;">Balance Value</td>
            <td colspan="3" style="font-family:monospace;font-weight:800;">${
              !perms.canSeeFinancials
                ? 'Restricted'
                : isCallOffScheduleActive
                ? formatZAR(callOffMetrics.balance)
                : stage === 'Supplied' || stage === 'Completed'
                ? 'R 0'
                : formatZAR(value)
            }</td>
          </tr>
        </tbody>
      </table>

      <div style="margin-top:12px;">
        <div style="font-size:11px;font-weight:900;text-transform:uppercase;color:#0f172a;">Specification &amp; Scope Notes</div>
        <div style="margin-top:4px;padding:8px;border:1px solid #cbd5e1;font-size:11px;">${escapeHTML(
          notes || 'Standard architectural specification package.'
        )}</div>
      </div>

      <div style="margin-top:14px;">
        <div style="font-size:11px;font-weight:900;text-transform:uppercase;color:#0f172a;">Call-Off &amp; Delivery Schedule</div>
        ${callOffsTableHTML}
      </div>

      ${handoverSignoffHTML}
    `;

    onPrintHTML(html, 'portrait');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable) {
      onToast('Your role does not allow editing this record.');
      return;
    }
    onSave({
      id: record?.id,
      ref: systemRef,
      type,
      stage,
      name: name.trim(),
      client: client.trim(),
      value: Number(value) || 0,
      probability,
      targetDate: effectiveDate,
      supplier,
      rep,
      location: location.trim() || 'Cape Town CBD',
      callOffsEnabled: isCallOffScheduleActive,
      callOffs: isCallOffScheduleActive ? callOffsDraft : [],
      notes: notes.trim(),
    });
  };

  return (
    <div
      id="record-modal"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600">
              {type === 'project' ? 'Project / Order Book' : 'Sales Pipeline Lead'}
            </span>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              {record
                ? `${record.ref} — ${record.name}`
                : type === 'project'
                ? 'Create New Project'
                : 'Capture New Lead'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[78vh] overflow-y-auto text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                Reference #{' '}
                <span className="text-[10px] font-normal normal-case text-slate-400">
                  (System Generated)
                </span>
              </label>
              <input
                type="text"
                readOnly
                value={systemRef}
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-mono font-bold cursor-not-allowed select-all"
              />
            </div>
            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                Stage
              </label>
              <select
                value={stage}
                disabled={!editable}
                onChange={(e) => setStage(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold disabled:opacity-60"
              >
                {type === 'lead' ? (
                  <>
                    <option value="Spec">Spec</option>
                    <option value="Tender">Tender</option>
                    <option value="Negotiating">Negotiation</option>
                    {canArchiveOrComplete && <option value="Lost">Lost (Auto-Archive)</option>}
                  </>
                ) : (
                  <>
                    <option value="WIP">WIP (Active Supply)</option>
                    <option value="Supplied">Recently Supplied</option>
                    {canArchiveOrComplete && <option value="Completed">Completed (Auto-Archive)</option>}
                  </>
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                Project Name
              </label>
              <input
                type="text"
                required
                disabled={!editable}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                Client / Developer
              </label>
              <input
                type="text"
                required
                disabled={!editable}
                value={client}
                onChange={(e) => setClient(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                Value (ZAR)
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                required
                disabled={!editable}
                value={value}
                onChange={(e) => setValue(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono font-bold disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                Probability (%){' '}
                <span className="text-[10px] font-normal normal-case text-slate-400">
                  (Auto by Stage)
                </span>
              </label>
              <input
                type="number"
                readOnly
                value={probability}
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-mono font-bold cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                {type === 'project' ? 'Supply Date' : 'Target Date'}{' '}
                {isCallOffScheduleActive && (
                  <span className="text-[10px] font-normal normal-case text-indigo-600 dark:text-indigo-400">
                    (Call-Off Schedule)
                  </span>
                )}
              </label>
              <input
                type="date"
                required
                readOnly={isCallOffScheduleActive}
                disabled={!editable && !isCallOffScheduleActive}
                value={effectiveDate}
                onChange={(e) => setTargetDate(e.target.value)}
                title={
                  isCallOffScheduleActive
                    ? 'Controlled by the Call-Off Schedule below'
                    : undefined
                }
                className={
                  isCallOffScheduleActive
                    ? 'w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-mono font-bold cursor-not-allowed'
                    : 'w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60'
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                Supplier
              </label>
              <select
                value={supplier}
                disabled={!editable}
                onChange={(e) => setSupplier(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
              >
                {settings.suppliers.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                Consultant
              </label>
              <select
                value={rep}
                disabled={!canReassign && (Boolean(record) || !perms.reassignConsultant)}
                onChange={(e) => setRep(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
              >
                {consultants.map((u) => (
                  <option key={u.id} value={u.name}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                Suburb / Area
              </label>
              <input
                type="text"
                disabled={!editable}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Century City"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
              />
            </div>
          </div>

          {/* Project Call-Offs & Partial Supply Tracking */}
          {type === 'project' && (
            <div className="p-4 border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Project Call-Off Schedule
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Tick to bind supply date to the call-off schedule; fill in Del Note to deduct
                    value and report secured revenue
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEditCallOffs}
                    checked={callOffsEnabled}
                    onChange={(e) => setCallOffsEnabled(e.target.checked)}
                    className="w-4 h-4 text-indigo-600"
                  />
                  <span>Enable Call-Offs</span>
                </label>
              </div>

              {callOffsEnabled && (
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Main Total
                      </div>
                      <div className="text-xs font-mono font-black mt-0.5 sensitive-value tabular-nums">
                        {formatZAR(value)}
                      </div>
                    </div>
                    <div className="p-2 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700">
                      <div className="text-[10px] font-bold uppercase text-emerald-600">
                        Secured Revenue
                      </div>
                      <div className="text-xs font-mono font-black text-emerald-600 mt-0.5 sensitive-value tabular-nums">
                        {formatZAR(callOffMetrics.securedRevenue)}
                      </div>
                    </div>
                    <div className="p-2 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700">
                      <div className="text-[10px] font-bold uppercase text-amber-600">
                        Balance Value
                      </div>
                      <div className="text-xs font-mono font-black text-amber-600 mt-0.5 sensitive-value tabular-nums">
                        {formatZAR(callOffMetrics.balance)}
                      </div>
                    </div>
                  </div>

                  {canEditCallOffs && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                          Ref
                        </label>
                        <input
                          type="text"
                          value={coRef}
                          onChange={(e) => setCoRef(e.target.value)}
                          placeholder="CO-01"
                          className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                          Call-off date
                        </label>
                        <input
                          type="date"
                          value={coDate}
                          onChange={(e) => setCoDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                          Value
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={coValue}
                          onChange={(e) => setCoValue(e.target.value)}
                          placeholder="250000"
                          className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                          Del Note
                        </label>
                        <input
                          type="text"
                          value={coDelNr}
                          onChange={(e) => setCoDelNr(e.target.value)}
                          placeholder="Optional until delivered"
                          className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <button
                          type="button"
                          onClick={handleAddCallOff}
                          className="w-full py-1.5 px-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[10px] font-black uppercase text-slate-500">
                          <th className="p-2">Ref</th>
                          <th className="p-2">Call-off date</th>
                          <th className="p-2 text-right">Value</th>
                          <th className="p-2">Del Note</th>
                          <th className="p-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {callOffsDraft.length > 0 ? (
                          callOffsDraft.map((co, idx) => {
                            const hasDelNote = Boolean(String(co.delNoteNr || '').trim());
                            return (
                              <tr key={co.id}>
                                <td className="p-1.5 font-mono font-bold">
                                  {canEditCallOffs ? (
                                    <input
                                      type="text"
                                      value={co.ref}
                                      onChange={(e) =>
                                        handleUpdateCallOffField(idx, 'ref', e.target.value)
                                      }
                                      className="w-24 px-1.5 py-1 text-[11px] font-mono font-bold border border-slate-200 dark:border-slate-700 bg-transparent"
                                    />
                                  ) : (
                                    co.ref
                                  )}
                                </td>
                                <td className="p-1.5 font-mono">
                                  {canEditCallOffs ? (
                                    <input
                                      type="date"
                                      value={co.date || ''}
                                      onChange={(e) =>
                                        handleUpdateCallOffField(idx, 'date', e.target.value)
                                      }
                                      className="px-1.5 py-1 text-[11px] font-mono border border-slate-200 dark:border-slate-700 bg-transparent"
                                    />
                                  ) : (
                                    co.date || '—'
                                  )}
                                </td>
                                <td className="p-1.5 text-right font-mono font-bold sensitive-value tabular-nums">
                                  {canEditCallOffs ? (
                                    <input
                                      type="number"
                                      min={0}
                                      step={1000}
                                      value={co.value}
                                      onChange={(e) =>
                                        handleUpdateCallOffField(idx, 'value', e.target.value)
                                      }
                                      className="w-24 px-1.5 py-1 text-right text-[11px] font-mono font-bold border border-slate-200 dark:border-slate-700 bg-transparent"
                                    />
                                  ) : (
                                    formatZAR(co.value)
                                  )}
                                </td>
                                <td className="p-1.5 font-mono">
                                  {canEditCallOffs ? (
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="text"
                                        value={co.delNoteNr || ''}
                                        placeholder="Enter Del Note..."
                                        onChange={(e) =>
                                          handleUpdateCallOffField(idx, 'delNoteNr', e.target.value)
                                        }
                                        className={`w-28 px-1.5 py-1 text-[11px] font-mono border ${
                                          hasDelNote
                                            ? 'border-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/30 font-bold text-emerald-700 dark:text-emerald-300'
                                            : 'border-slate-200 dark:border-slate-700 bg-transparent'
                                        }`}
                                      />
                                      <span
                                        className={`text-[9px] font-sans font-black uppercase ${
                                          hasDelNote ? 'text-emerald-600' : 'text-slate-400'
                                        }`}
                                      >
                                        {hasDelNote ? 'Secured' : 'Scheduled'}
                                      </span>
                                    </div>
                                  ) : (
                                    co.delNoteNr || 'Pending'
                                  )}
                                </td>
                                <td className="p-2 text-right">
                                  {canEditCallOffs ? (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveCallOff(idx)}
                                      className="text-rose-600 hover:underline font-bold cursor-pointer"
                                    >
                                      Remove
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
                            <td colSpan={5} className="p-3 text-center text-slate-400">
                              No call-offs scheduled yet. Add a call-off above to populate the
                              supply schedule.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
              Specification &amp; Commercial Notes
            </label>
            <textarea
              rows={2}
              disabled={!editable}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {record && record.type === 'lead' && !record.archived && canConvert && (
                <button
                  type="button"
                  onClick={() => onConvertLead(record.id)}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  Convert Lead to WIP Project
                </button>
              )}
              {record && record.type === 'project' && canPrintProject && (
                <>
                  <button
                    type="button"
                    onClick={() => handleTailoredReport('progress')}
                    className="px-3 py-2 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileBarChart2 className="w-3.5 h-3.5" />
                    <span>Progress Report</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTailoredReport('handover')}
                    className="px-3 py-2 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span>Hand-over Report</span>
                  </button>
                </>
              )}
              {record && record.type === 'project' && !record.archived && canArchiveOrComplete && (
                <button
                  type="button"
                  onClick={() => onCompleteProject(record.id)}
                  className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                >
                  Complete &amp; Archive Project
                </button>
              )}
              {record && record.type === 'lead' && canArchiveOrComplete && (
                <button
                  type="button"
                  onClick={() => onToggleArchive(record.id)}
                  className="px-3.5 py-2 border border-slate-300 dark:border-slate-700 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {record.archived ? 'Restore from Archive' : 'Archive Record'}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
              >
                Cancel
              </button>
              {editable && (
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                >
                  Save Record
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
