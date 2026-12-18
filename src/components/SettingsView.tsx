import React, { useState } from 'react';
import { Lock, Rocket, RotateCcw, ShieldCheck, Upload, X } from 'lucide-react';
import type {
  AssistantLevel,
  CRMSettings,
  CRMUser,
  EditScope,
  MapProvider,
  RolePermissionProfile,
  TabId,
  UserRole,
  ViewScope,
} from '../types/crm';
import {
  DEFAULT_ROLE_PERMISSIONS,
  getActiveTileConfig,
  getRolePermissions,
  type BackupSummary,
} from '../data/crmData';

interface SettingsViewProps {
  currentUser: CRMUser;
  perms: RolePermissionProfile;
  settings: CRMSettings;
  isCloudD1?: boolean;
  usesEnvPasscode?: boolean;
  onAddUser: (user: Omit<CRMUser, 'id'>) => void;
  onUpdateUserField: (userId: string, field: 'name' | 'position', value: string) => void;
  onChangeUserRole: (userId: string, role: UserRole) => void;
  onRemoveUser: (userId: string) => void;
  onUpdateAdminPasscode: (val: string) => void;
  onTogglePasscodeRequired: (required: boolean) => void;
  onUpdateRolePermission: <K extends keyof RolePermissionProfile>(
    role: UserRole,
    key: K,
    value: RolePermissionProfile[K]
  ) => void;
  onResetRolePermissions: () => void;
  onSaveMapSettings: (
    patch: Partial<Pick<CRMSettings, 'mapProvider' | 'mapApiKey' | 'mapStyle' | 'mapCustomUrl'>>,
    openMapAfter: boolean
  ) => void;
  onUpdateLogo: (logo: string) => void;
  onAddSupplier: (name: string) => void;
  onRemoveSupplier: (name: string) => void;
  onExportJSON: () => void;
  onImportBackup: (
    rawJson: string,
    adminPasscode: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onPreviewBackup?: (rawJson: string) => { ok: true; summary: BackupSummary } | { ok: false; error: string };
  onOpenSetupWizard?: () => void;
  onSwitchTab: (tab: TabId) => void;
}

const ROLES: UserRole[] = ['Admin', 'Manager', 'Sales Rep', 'Receptionist'];

type PermissionRowDef =
  | {
      kind: 'bool';
      key: {
        [K in keyof RolePermissionProfile]: RolePermissionProfile[K] extends boolean ? K : never;
      }[keyof RolePermissionProfile];
      label: string;
      hint: string;
      lockAdmin?: boolean;
    }
  | {
      kind: 'select';
      key: 'assistantLevel' | 'recordViewScope' | 'taskViewScope' | 'editScope';
      label: string;
      hint: string;
      options: Array<{ value: string; label: string }>;
    };

const PERMISSION_SECTIONS: Array<{
  title: string;
  accent: string;
  rows: PermissionRowDef[];
}> = [
  {
    title: '1. View & Visibility Controls',
    accent: 'text-indigo-600 dark:text-indigo-400',
    rows: [
      { kind: 'bool', key: 'viewDashboard', label: 'Dashboard & KPIs', hint: 'Access Executive Dashboard & charts' },
      { kind: 'bool', key: 'viewLeads', label: 'Leads Pipeline', hint: 'Access Spec, Tender & Negotiation tabs' },
      { kind: 'bool', key: 'viewProjects', label: 'Projects & Order Book', hint: 'Access WIP & Supplied projects' },
      { kind: 'bool', key: 'viewTasks', label: 'Tasks & Follow-Ups', hint: 'Access Tasks workspace' },
      { kind: 'bool', key: 'viewMap', label: 'Site Map', hint: 'Access interactive Western Cape map' },
      { kind: 'bool', key: 'viewContacts', label: 'Contacts Directory', hint: 'Access Architects, QS & Contractors' },
      { kind: 'bool', key: 'viewReports', label: 'Reports Screen', hint: 'Access Executive Reports & Analytics' },
      { kind: 'bool', key: 'viewArchive', label: 'Workspace Archive', hint: 'Access Completed & Lost archive' },
      {
        kind: 'bool',
        key: 'viewSettings',
        label: 'Settings & Governance',
        hint: 'Desktop Admin access only (disabled on mobile & tablet)',
        lockAdmin: true,
      },
      {
        kind: 'select',
        key: 'assistantLevel',
        label: 'Local Assistant Tier',
        hint: 'Controls Assistant Drawer visibility & task tools',
        options: [
          { value: 'advanced', label: 'Advanced' },
          { value: 'basic', label: 'Basic' },
          { value: 'none', label: 'None' },
        ],
      },
      {
        kind: 'select',
        key: 'recordViewScope',
        label: 'Record Visibility Scope',
        hint: 'See entire team pipeline or own assigned deals only',
        options: [
          { value: 'all', label: 'All Team' },
          { value: 'own', label: 'Own Only' },
        ],
      },
      {
        kind: 'select',
        key: 'taskViewScope',
        label: 'Task Visibility Scope',
        hint: 'See all team tasks or own assigned tasks only',
        options: [
          { value: 'all', label: 'All Team' },
          { value: 'own', label: 'Own Only' },
        ],
      },
      {
        kind: 'bool',
        key: 'viewArchivedInReports',
        label: 'View Lost / Archived in Reports',
        hint: 'Enable Lost/Archived filter & Admin Audit preset',
      },
      {
        kind: 'bool',
        key: 'canSeeFinancials',
        label: 'View ZAR Values Unblurred',
        hint: 'Unlocks financial figures & privacy toggle',
      },
    ],
  },
  {
    title: '2. Edit & Workflow Actions',
    accent: 'text-emerald-600 dark:text-emerald-400',
    rows: [
      { kind: 'bool', key: 'createRecords', label: 'Create Leads & Projects', hint: 'Capture new deals & projects' },
      {
        kind: 'select',
        key: 'editScope',
        label: 'Edit Record Scope',
        hint: 'Edit all deals, own deals only, or read-only',
        options: [
          { value: 'all', label: 'All Deals' },
          { value: 'own', label: 'Own Only' },
          { value: 'none', label: 'Read-Only' },
        ],
      },
      {
        kind: 'bool',
        key: 'editCallOffs',
        label: 'Edit Call-Offs & Del Notes',
        hint: 'Add/edit call-off schedules & delivery notes',
      },
      {
        kind: 'bool',
        key: 'reassignConsultant',
        label: 'Reassign Consultant',
        hint: 'Change deal owner / consultant on existing records',
      },
      {
        kind: 'bool',
        key: 'convertLeadToProject',
        label: 'Convert Lead to WIP Project',
        hint: 'Promote Lead records to WIP Projects',
      },
      {
        kind: 'bool',
        key: 'archiveAndCompleteRecords',
        label: 'Complete, Archive & Restore',
        hint: 'Mark Completed/Lost, archive, or restore records',
      },
      {
        kind: 'bool',
        key: 'editMapPins',
        label: 'Reposition Site Map Pins',
        hint: 'Drag pins on Site Map to update coordinates',
      },
      {
        kind: 'bool',
        key: 'createAndEditTasks',
        label: 'Create & Complete Tasks',
        hint: 'Add tasks, mark done, and adjust due dates',
      },
      {
        kind: 'bool',
        key: 'assignTasksToTeam',
        label: 'Assign Tasks to Any User',
        hint: 'Delegate tasks to other team members',
      },
      { kind: 'bool', key: 'deleteTasks', label: 'Delete Tasks', hint: 'Remove tasks from Tasks & Dashboard' },
      { kind: 'bool', key: 'manageContacts', label: 'Add Directory Contacts', hint: 'Create new stakeholder entries' },
      { kind: 'bool', key: 'deleteContacts', label: 'Delete Contacts', hint: 'Remove contacts from directory' },
      {
        kind: 'bool',
        key: 'manageSettingsAndUsers',
        label: 'Manage Users, Roles & Settings',
        hint: 'Admin only — edit team roster, permissions, suppliers, logo & map API',
        lockAdmin: true,
      },
    ],
  },
  {
    title: '3. Print & Export Privileges',
    accent: 'text-purple-600 dark:text-purple-400',
    rows: [
      {
        kind: 'bool',
        key: 'printReports',
        label: 'Print / Save PDF Reports',
        hint: 'Use Print / Save PDF on Executive Reports screen',
      },
      {
        kind: 'bool',
        key: 'printAllConsultantsReports',
        label: 'Print Team-Wide Reports',
        hint: 'Include all reps in Reports (off = locked to own data)',
      },
      {
        kind: 'bool',
        key: 'printProjectPdfs',
        label: 'Print Project Progress / Hand-Over PDFs',
        hint: 'Generate Progress & Hand-Over reports from Project modal',
      },
      {
        kind: 'bool',
        key: 'downloadPrintableHtml',
        label: 'Download Printable HTML',
        hint: 'Export standalone printable HTML from Print Preview',
      },
      {
        kind: 'bool',
        key: 'exportCsv',
        label: 'Export CSV Spreadsheets',
        hint: 'Download CSV files from Reports screen',
      },
      {
        kind: 'bool',
        key: 'exportJsonBackup',
        label: 'Export JSON Workspace Backup',
        hint: 'Download full workspace JSON archive in Settings',
      },
    ],
  },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  perms,
  settings,
  isCloudD1 = false,
  usesEnvPasscode = false,
  onAddUser,
  onUpdateUserField,
  onChangeUserRole,
  onRemoveUser,
  onUpdateAdminPasscode,
  onTogglePasscodeRequired,
  onUpdateRolePermission,
  onResetRolePermissions,
  onSaveMapSettings,
  onUpdateLogo,
  onAddSupplier,
  onRemoveSupplier,
  onExportJSON,
  onImportBackup,
  onPreviewBackup,
  onOpenSetupWizard,
}) => {
  const canManage = perms.manageSettingsAndUsers;
  const canImportBackup = canManage && currentUser.role === 'Admin';
  const [newUserName, setNewUserName] = useState('');
  const [newUserPos, setNewUserPos] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('Sales Rep');

  const [mapProvider, setMapProvider] = useState<MapProvider>(settings.mapProvider || 'osm');
  const [mapStyle, setMapStyle] = useState(settings.mapStyle || 'streets-v12');
  const [mapApiKey, setMapApiKey] = useState(settings.mapApiKey || '');
  const [mapCustomUrl, setMapCustomUrl] = useState(settings.mapCustomUrl || '');
  const [showMapKey, setShowMapKey] = useState(false);

  const [newSupplier, setNewSupplier] = useState('');
  const [nextPasscode, setNextPasscode] = useState('');

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importRawJson, setImportRawJson] = useState('');
  const [importSummary, setImportSummary] = useState<BackupSummary | null>(null);
  const [importPasscode, setImportPasscode] = useState('');
  const [importError, setImportError] = useState('');
  const [importingBackup, setImportingBackup] = useState(false);

  const tileCfg = getActiveTileConfig(settings);

  const handleAddUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !newUserName.trim()) return;
    onAddUser({
      name: newUserName.trim(),
      role: newUserRole,
      position: newUserPos.trim() || 'Specification Consultant',
    });
    setNewUserName('');
    setNewUserPos('');
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canManage) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        onUpdateLogo(ev.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddSupplierSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !newSupplier.trim()) return;
    onAddSupplier(newSupplier.trim());
    setNewSupplier('');
  };

  const openImportModal = () => {
    if (!canImportBackup) return;
    setImportFileName('');
    setImportRawJson('');
    setImportSummary(null);
    setImportPasscode('');
    setImportError('');
    setImportingBackup(false);
    setImportModalOpen(true);
  };

  const closeImportModal = () => {
    if (importingBackup) return;
    setImportModalOpen(false);
    setImportPasscode('');
    setImportError('');
  };

  const handleBackupFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canImportBackup) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportFileName(file.name);
    setImportRawJson('');
    setImportSummary(null);
    setImportError('');

    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = typeof ev.target?.result === 'string' ? ev.target.result : '';
      if (onPreviewBackup) {
        const preview = onPreviewBackup(content);
        if (!preview.ok) {
          setImportError(preview.error);
          return;
        }
        setImportRawJson(content);
        setImportSummary(preview.summary);
        return;
      }
      try {
        const parsed = JSON.parse(content) as Record<string, unknown>;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          setImportError('Selected file is not a valid Contract CRM backup.');
          return;
        }
        const hasSection =
          Array.isArray(parsed.projects) ||
          Array.isArray(parsed.contacts) ||
          Array.isArray(parsed.tasks) ||
          (parsed.settings && typeof parsed.settings === 'object' && !Array.isArray(parsed.settings));
        if (!hasSection) {
          setImportError('Backup file does not contain CRM records, contacts, tasks, or settings.');
          return;
        }
        const settingsObj =
          parsed.settings && typeof parsed.settings === 'object' && !Array.isArray(parsed.settings)
            ? (parsed.settings as Record<string, unknown>)
            : null;
        setImportRawJson(content);
        setImportSummary({
          recordsCount: Array.isArray(parsed.projects) ? parsed.projects.length : 0,
          contactsCount: Array.isArray(parsed.contacts) ? parsed.contacts.length : 0,
          tasksCount: Array.isArray(parsed.tasks) ? parsed.tasks.length : 0,
          notificationsCount: Array.isArray(parsed.notifications) ? parsed.notifications.length : 0,
          suppliersCount:
            settingsObj && Array.isArray(settingsObj.suppliers) ? settingsObj.suppliers.length : 0,
          usersCount: settingsObj && Array.isArray(settingsObj.users) ? settingsObj.users.length : 0,
          demoItemsRemovedCount: 0,
        });
      } catch {
        setImportError('Selected file is not valid JSON.');
      }
    };
    reader.onerror = () => {
      setImportError('Unable to read the selected backup file.');
    };
    reader.readAsText(file);
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canImportBackup || importingBackup) return;
    if (!importRawJson) {
      setImportError('Please select a valid JSON backup file.');
      return;
    }
    if (!importPasscode.trim()) {
      setImportError('Administrator passcode is required to import a backup.');
      return;
    }
    setImportingBackup(true);
    setImportError('');
    try {
      const res = await onImportBackup(importRawJson, importPasscode);
      if (!res.ok) {
        setImportError(res.error || 'Unable to restore backup.');
        return;
      }
      setImportModalOpen(false);
      setImportPasscode('');
      setImportRawJson('');
      setImportSummary(null);
      setImportFileName('');
    } finally {
      setImportingBackup(false);
    }
  };

  const countEnabledForRole = (role: UserRole) => {
    const p = getRolePermissions(settings, role);
    const viewCount = [
      p.viewDashboard,
      p.viewLeads,
      p.viewProjects,
      p.viewTasks,
      p.viewMap,
      p.viewContacts,
      p.viewReports,
      p.viewArchive,
      p.viewSettings,
      p.viewArchivedInReports,
      p.canSeeFinancials,
    ].filter(Boolean).length;
    const editCount = [
      p.createRecords,
      p.editScope !== 'none',
      p.editCallOffs,
      p.reassignConsultant,
      p.convertLeadToProject,
      p.archiveAndCompleteRecords,
      p.editMapPins,
      p.createAndEditTasks,
      p.assignTasksToTeam,
      p.deleteTasks,
      p.manageContacts,
      p.deleteContacts,
      p.manageSettingsAndUsers,
    ].filter(Boolean).length;
    const printCount = [
      p.printReports,
      p.printAllConsultantsReports,
      p.printProjectPdfs,
      p.downloadPrintableHtml,
      p.exportCsv,
      p.exportJsonBackup,
    ].filter(Boolean).length;
    return { viewCount, editCount, printCount, p };
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            Workspace Settings &amp; Governance
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Customize role View, Edit, and Print privileges, team roster, map API keys, branding,
            suppliers, and backups
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {canImportBackup && onOpenSetupWizard && (
            <button
              type="button"
              onClick={onOpenSetupWizard}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>Customer Setup Wizard</span>
            </button>
          )}
          {!canManage && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-bold">
              <Lock className="w-3.5 h-3.5" />
              Read-Only Settings View
            </span>
          )}
        </div>
      </div>

      {/* FULL-WIDTH ROLE CUSTOMIZATION MATRIX */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Role Permissions Customization Matrix (View · Edit · Print)
              </h2>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Changes apply immediately across navigation, pipelines, modals, map pins, tasks,
              contacts, and printable reports.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={onResetRolePermissions}
              className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 w-fit cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Role Defaults</span>
            </button>
          )}
        </div>

        {/* Role Live Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {ROLES.map((role) => {
            const { viewCount, editCount, printCount, p } = countEnabledForRole(role);
            return (
              <div
                key={role}
                className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-900 dark:text-white">{role}</span>
                  <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
                    {p.assistantLevel}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 text-[10px] font-mono tabular-nums text-slate-500">
                  <div>
                    View: <strong className="text-slate-900 dark:text-white">{viewCount}/11</strong>
                  </div>
                  <div>
                    Edit: <strong className="text-emerald-600">{editCount}/13</strong>
                  </div>
                  <div>
                    Print: <strong className="text-purple-600">{printCount}/6</strong>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Granular Matrix Table */}
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-[11px] font-black uppercase tracking-wider text-slate-500">
                <th className="p-3 min-w-[240px]">Permission / Capability</th>
                {ROLES.map((role) => (
                  <th key={role} className="p-3 text-center min-w-[115px]">
                    {role}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {PERMISSION_SECTIONS.map((sec) => (
                <React.Fragment key={sec.title}>
                  <tr className="bg-slate-100/80 dark:bg-slate-800/40">
                    <td
                      colSpan={5}
                      className={`px-3 py-2 text-[11px] font-black uppercase tracking-wider ${sec.accent}`}
                    >
                      {sec.title}
                    </td>
                  </tr>
                  {sec.rows.map((row) => (
                    <tr key={row.key} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                      <td className="p-3">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {row.label}
                        </div>
                        <div className="text-[11px] text-slate-400">{row.hint}</div>
                      </td>
                      {ROLES.map((role) => {
                        const rolePerms = getRolePermissions(settings, role);
                        const isLockedAdminOnly = row.kind === 'bool' && Boolean(row.lockAdmin);
                        const disabled = !canManage || isLockedAdminOnly;

                        if (row.kind === 'select') {
                          const currentVal = String(rolePerms[row.key]);
                          return (
                            <td key={role} className="p-2.5 text-center">
                              <select
                                value={currentVal}
                                disabled={disabled}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  if (row.key === 'assistantLevel') {
                                    onUpdateRolePermission(role, 'assistantLevel', v as AssistantLevel);
                                  } else if (row.key === 'editScope') {
                                    onUpdateRolePermission(role, 'editScope', v as EditScope);
                                  } else {
                                    onUpdateRolePermission(role, row.key, v as ViewScope);
                                  }
                                }}
                                className="px-2 py-1 text-[11px] font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                              >
                                {row.options.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                          );
                        }

                        const checked = Boolean(rolePerms[row.key]);
                        const defaultVal = Boolean(DEFAULT_ROLE_PERMISSIONS[role][row.key]);
                        const isCustomized = checked !== defaultVal;

                        return (
                          <td key={role} className="p-2.5 text-center">
                            <label
                              className={`inline-flex items-center justify-center gap-1 ${
                                disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                              }`}
                              title={
                                isLockedAdminOnly
                                  ? role === 'Admin'
                                    ? 'Locked on Admin to prevent self-lockout from Settings'
                                    : 'Restricted strictly to logged-in Admin users'
                                  : undefined
                              }
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={disabled}
                                onChange={(e) =>
                                  onUpdateRolePermission(role, row.key, e.target.checked)
                                }
                                className="w-4 h-4 text-indigo-600 cursor-pointer disabled:cursor-not-allowed"
                              />
                              {isCustomized && (
                                <span
                                  className="w-1.5 h-1.5 bg-amber-500 inline-block"
                                  title="Modified from default"
                                />
                              )}
                            </label>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Team Members & Passcode Policies */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider text-indigo-600">
              Team Members &amp; Sign-In Security
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Assign team members to roles and configure optional Admin / Manager passcode rules
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Team Roster &amp; Assigned Roles
              </span>
              <span className="text-[10px] text-slate-400">
                {canManage ? 'Editable' : 'Locked'}
              </span>
            </div>

            {canManage && (
              <form onSubmit={handleAddUserSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="Full Name"
                  className="sm:col-span-4 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={newUserPos}
                  onChange={(e) => setNewUserPos(e.target.value)}
                  placeholder="Job Title"
                  className="sm:col-span-4 px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                  className="sm:col-span-2 px-2 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold"
                >
                  <option value="Sales Rep">Sales Rep</option>
                  <option value="Manager">Manager</option>
                  <option value="Receptionist">Receptionist</option>
                  <option value="Admin">Admin</option>
                </select>
                <button
                  type="submit"
                  className="sm:col-span-2 py-1.5 px-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  Add
                </button>
              </form>
            )}

            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {settings.users.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 flex-1 min-w-0">
                    <input
                      type="text"
                      defaultValue={u.name}
                      disabled={!canManage}
                      onBlur={(e) => {
                        if (e.target.value.trim() && e.target.value.trim() !== u.name) {
                          onUpdateUserField(u.id, 'name', e.target.value.trim());
                        }
                      }}
                      className="px-2 py-1 text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                    <input
                      type="text"
                      defaultValue={u.position || ''}
                      disabled={!canManage}
                      onBlur={(e) => {
                        if (e.target.value.trim() !== (u.position || '')) {
                          onUpdateUserField(u.id, 'position', e.target.value.trim());
                        }
                      }}
                      className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      value={u.role}
                      disabled={!canManage}
                      onChange={(e) => onChangeUserRole(u.id, e.target.value as UserRole)}
                      className="px-2 py-1 text-[11px] font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    >
                      <option value="Admin">Admin</option>
                      <option value="Manager">Manager</option>
                      <option value="Sales Rep">Sales Rep</option>
                      <option value="Receptionist">Receptionist</option>
                    </select>
                    {canManage && settings.users.length > 1 && u.id !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => onRemoveUser(u.id)}
                        className="px-2 py-1 text-rose-600 hover:bg-rose-50 font-bold cursor-pointer"
                      >
                        &times;
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold">Require Passcode for Manager Sign-In</div>
                <div className="text-[11px] text-slate-400">
                  Admin sign-in always requires passcode; toggle requirement for Managers
                </div>
              </div>
              <input
                type="checkbox"
                disabled={!canManage}
                checked={Boolean(settings.rolePolicies?.requirePasscodeForAdmin)}
                onChange={(e) => onTogglePasscodeRequired(e.target.checked)}
                className="w-4 h-4 text-indigo-600 disabled:opacity-60"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold">Admin / Manager Sign-In Passcode</div>
                <div className="text-[11px] text-slate-400">
                  {usesEnvPasscode
                    ? 'Managed via Cloudflare ADMIN_PASSCODE Worker secret'
                    : 'Required to sign in as Admin and unlock Settings'}
                </div>
              </div>
              {isCloudD1 ? (
                usesEnvPasscode ? (
                  <span className="text-[11px] font-bold text-slate-500 px-2.5 py-1 border border-slate-200 dark:border-slate-700">
                    Env Secret Active
                  </span>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!canManage || nextPasscode.trim().length < 4) return;
                      onUpdateAdminPasscode(nextPasscode.trim());
                      setNextPasscode('');
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="password"
                      disabled={!canManage}
                      value={nextPasscode}
                      onChange={(e) => setNextPasscode(e.target.value)}
                      placeholder="New passcode"
                      className="w-28 px-3 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-60"
                    />
                    <button
                      type="submit"
                      disabled={!canManage || nextPasscode.trim().length < 4}
                      className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      Save
                    </button>
                  </form>
                )
              ) : (
                <input
                  type="text"
                  disabled={!canManage}
                  defaultValue={settings.adminPasscode || '2026'}
                  onBlur={(e) => onUpdateAdminPasscode(e.target.value)}
                  className="w-28 px-3 py-1.5 text-xs font-mono font-bold border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center disabled:opacity-60"
                />
              )}
            </div>
          </div>
        </div>

        {/* Map API, Custom Logo, Suppliers & Data Management */}
        <div className="space-y-6">
          {/* Map Provider & API Key */}
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-indigo-600">
                Map Provider &amp; API Key
              </h3>
              <span className="px-2 py-0.5 text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                {tileCfg.label} Active
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Select your map tile provider and enter your API key/access token to apply custom map
              tiles immediately.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                  Map Tile Provider
                </label>
                <select
                  value={mapProvider}
                  disabled={!canManage}
                  onChange={(e) => setMapProvider(e.target.value as MapProvider)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold disabled:opacity-60"
                >
                  <option value="osm">OpenStreetMap (Standard)</option>
                  <option value="carto_light">CartoDB Positron (Light)</option>
                  <option value="carto_dark">CartoDB Dark Matter</option>
                  <option value="esri_sat">Esri World Imagery (Satellite)</option>
                  <option value="mapbox">Mapbox Tiles (API Token)</option>
                  <option value="google">Google Maps Tiles (API Key)</option>
                  <option value="custom">Custom XYZ Tile URL + API Key</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                  Mapbox Style / Layer
                </label>
                <select
                  value={mapStyle}
                  disabled={!canManage}
                  onChange={(e) => setMapStyle(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-60"
                >
                  <option value="streets-v12">Streets (v12)</option>
                  <option value="light-v11">Light Minimal (v11)</option>
                  <option value="dark-v11">Dark Slate (v11)</option>
                  <option value="satellite-streets-v12">Satellite Streets (v12)</option>
                  <option value="outdoors-v12">Outdoors / Topographic (v12)</option>
                </select>
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                  Map API Key / Access Token
                </label>
                <div className="flex gap-2">
                  <input
                    type={showMapKey ? 'text' : 'password'}
                    disabled={!canManage}
                    value={mapApiKey}
                    onChange={(e) => setMapApiKey(e.target.value)}
                    placeholder="Paste your Mapbox, Google Maps, or tile provider API key..."
                    className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowMapKey((s) => !s)}
                    className="px-3 py-2 border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {showMapKey ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              {mapProvider === 'custom' && (
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                    Custom XYZ Tile Template URL
                  </label>
                  <input
                    type="url"
                    disabled={!canManage}
                    value={mapCustomUrl}
                    onChange={(e) => setMapCustomUrl(e.target.value)}
                    placeholder="https://tile.example.com/{z}/{x}/{y}.png?apikey={apikey}"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-60"
                  />
                </div>
              )}
            </div>

            {canManage && (
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onSaveMapSettings({ mapProvider, mapApiKey, mapStyle, mapCustomUrl }, false)
                  }
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  Save &amp; Apply API Key
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSaveMapSettings({ mapProvider, mapApiKey, mapStyle, mapCustomUrl }, true)
                  }
                  className="px-3.5 py-2 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-xs font-bold cursor-pointer"
                >
                  Apply &amp; Open Map
                </button>
              </div>
            )}
          </div>

          {/* Custom Logo */}
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-indigo-600">
              Custom Workspace Logo
            </h3>
            <p className="text-[11px] text-slate-500">
              Upload a company logo (PNG, JPG, SVG) or paste an image URL. Displays up to{' '}
              <span className="font-bold">max-height: 200px</span> across the workspace and PDF
              headers.
            </p>
            {canManage && (
              <>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="text-xs file:mr-3 file:py-2 file:px-3 file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateLogo('')}
                    className="px-3 py-1.5 border border-rose-200 text-rose-600 text-xs font-bold hover:bg-rose-50 w-fit cursor-pointer"
                  >
                    Remove Logo
                  </button>
                </div>
                <input
                  type="url"
                  value={settings.customLogo || ''}
                  onChange={(e) => onUpdateLogo(e.target.value)}
                  placeholder="Or paste logo image URL (https://...)"
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </>
            )}
            {settings.customLogo && (
              <div className="p-4 border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-center">
                <img
                  src={settings.customLogo}
                  alt="Custom Workspace Logo"
                  style={{ maxHeight: '200px', width: 'auto' }}
                  className="object-contain"
                />
              </div>
            )}
          </div>

          {/* Approved Suppliers */}
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-indigo-600">
              Approved Specification Suppliers
            </h3>
            {canManage && (
              <form onSubmit={handleAddSupplierSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={newSupplier}
                  onChange={(e) => setNewSupplier(e.target.value)}
                  placeholder="Add manufacturer / supplier..."
                  className="flex-1 px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                >
                  Add
                </button>
              </form>
            )}
            <div className="flex flex-wrap gap-2">
              {settings.suppliers.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                >
                  <span>{s}</span>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => onRemoveSupplier(s)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      &times;
                    </button>
                  )}
                </span>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              Active specification suppliers appear in lead, project, and reporting filters.
            </p>
          </div>

          {/* Data Export & Administrator Backup Restore */}
          {(perms.exportJsonBackup || canImportBackup) && (
            <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                Data Management
              </h3>
              <div className="flex flex-wrap gap-2">
                {perms.exportJsonBackup && (
                  <button
                    type="button"
                    onClick={onExportJSON}
                    className="px-3.5 py-2 border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Export JSON Backup
                  </button>
                )}
                {canImportBackup && (
                  <button
                    type="button"
                    onClick={openImportModal}
                    className="px-3.5 py-2 border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-950/70 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Import Backup</span>
                  </button>
                )}
              </div>
              {canImportBackup && (
                <p className="text-[11px] text-slate-400">
                  Restoring a JSON backup requires Administrator passcode verification.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Import Backup Modal (Admin Passcode Protected) */}
      {importModalOpen && canImportBackup && (
        <div
          id="import-backup-modal"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Upload className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Import Workspace Backup
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Administrator passcode required to restore CRM data
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeImportModal}
                disabled={importingBackup}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Close import backup dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleImportSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="import-backup-file"
                  className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  Backup File (.json)
                </label>
                <input
                  id="import-backup-file"
                  type="file"
                  accept="application/json,.json"
                  disabled={importingBackup}
                  onChange={handleBackupFileSelected}
                  className="w-full text-xs text-slate-700 dark:text-slate-200 file:mr-3 file:py-2 file:px-3 file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 dark:file:bg-indigo-950/60 dark:file:text-indigo-300 hover:file:bg-indigo-100 cursor-pointer"
                />
              </div>

              {importSummary && (
                <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {importFileName}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>
                      <strong>{importSummary.recordsCount}</strong> Records
                    </span>
                    <span>
                      <strong>{importSummary.contactsCount}</strong> Contacts
                    </span>
                    <span>
                      <strong>{importSummary.tasksCount}</strong> Tasks
                    </span>
                    <span>
                      <strong>{importSummary.suppliersCount}</strong> Suppliers
                    </span>
                    <span>
                      <strong>{importSummary.usersCount}</strong> Team Users
                    </span>
                  </div>
                  {importSummary.demoItemsRemovedCount > 0 && (
                    <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 pt-1">
                      {importSummary.demoItemsRemovedCount} legacy demo{' '}
                      {importSummary.demoItemsRemovedCount === 1 ? 'item' : 'items'} will be
                      automatically excluded on import.
                    </p>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="import-backup-admin-passcode"
                  className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  Administrator Passcode
                </label>
                <input
                  id="import-backup-admin-passcode"
                  type="password"
                  value={importPasscode}
                  disabled={importingBackup}
                  onChange={(e) => {
                    setImportPasscode(e.target.value);
                    setImportError('');
                  }}
                  placeholder="Enter Administrator passcode"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-2">
                Restoring a backup replaces your current leads, projects, contacts, tasks, and
                workspace settings.
              </p>

              {importError && (
                <p className="text-xs font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2">
                  {importError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeImportModal}
                  disabled={importingBackup}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={importingBackup || !importRawJson || !importPasscode.trim()}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{importingBackup ? 'Verifying & Restoring...' : 'Verify & Import Backup'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
