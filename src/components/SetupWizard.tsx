import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Download,
  Lock,
  MapPin,
  Moon,
  Plus,
  Rocket,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { CRMSettings, CRMUser, MapProvider, UserRole } from '../types/crm';
import { mergeRolePolicies } from '../data/crmData';

export interface SetupWizardResult {
  workspaceName: string;
  workspaceSubtitle: string;
  customLogo: string;
  darkMode: boolean;
  adminPasscode?: string;
  requirePasscodeForAdmin: boolean;
  users: CRMUser[];
  suppliers: string[];
  mapProvider: MapProvider;
  mapApiKey: string;
  mapStyle: string;
  mapCustomUrl: string;
}

interface SetupWizardProps {
  mode: 'onboarding' | 'modal';
  settings: CRMSettings;
  darkMode: boolean;
  isCloudD1?: boolean;
  hasAdminPasscode?: boolean;
  usesEnvPasscode?: boolean;
  onComplete: (result: SetupWizardResult) => Promise<void> | void;
  onImportBackupRaw?: (rawJson: string) => Promise<{ ok: boolean; error?: string }>;
  onSkipOrClose: () => void;
}

const STEPS = [
  { id: 1, label: 'Customer', icon: Building2 },
  { id: 2, label: 'Security', icon: ShieldCheck },
  { id: 3, label: 'Team', icon: Users },
  { id: 4, label: 'Suppliers & Map', icon: MapPin },
  { id: 5, label: 'Finish', icon: Rocket },
] as const;

const ROLES: UserRole[] = ['Admin', 'Manager', 'Sales Rep', 'Receptionist'];

export const SetupWizard: React.FC<SetupWizardProps> = ({
  mode,
  settings,
  darkMode: initialDarkMode,
  isCloudD1 = false,
  hasAdminPasscode = false,
  usesEnvPasscode = false,
  onComplete,
  onImportBackupRaw,
  onSkipOrClose,
}) => {
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Branding
  const [workspaceName, setWorkspaceName] = useState(settings.workspaceName || 'Contract CRM');
  const [workspaceSubtitle, setWorkspaceSubtitle] = useState(
    settings.workspaceSubtitle || 'Commercial Specification & Contract Pipeline'
  );
  const [customLogo, setCustomLogo] = useState(settings.customLogo || '');
  const [darkMode, setDarkMode] = useState(initialDarkMode);

  // Step 2: Primary Admin & Security
  const initialPrimaryAdmin = useMemo(
    () => settings.users.find((u) => u.role === 'Admin') || settings.users[0],
    [settings.users]
  );
  const [primaryAdminId] = useState(initialPrimaryAdmin?.id || 'u_admin');
  const [adminName, setAdminName] = useState(initialPrimaryAdmin?.name || 'Administrator');
  const [adminPosition, setAdminPosition] = useState(
    initialPrimaryAdmin?.position || 'System Administrator'
  );
  const [adminPasscode, setAdminPasscode] = useState(
    isCloudD1 ? '' : settings.adminPasscode || '2026'
  );
  const [requirePasscodeForAdmin, setRequirePasscodeForAdmin] = useState(
    Boolean(settings.rolePolicies?.requirePasscodeForAdmin ?? true)
  );

  // Step 3: Additional Team Members
  const [users, setUsers] = useState<CRMUser[]>(() =>
    settings.users.length > 0
      ? settings.users.map((u) => ({ ...u }))
      : [
          {
            id: 'u_admin',
            name: 'Administrator',
            role: 'Admin',
            position: 'System Administrator',
          },
        ]
  );
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<UserRole>('Sales Rep');
  const [newMemberPos, setNewMemberPos] = useState('');

  // Step 4: Suppliers & Map
  const [suppliers, setSuppliers] = useState<string[]>(() =>
    Array.isArray(settings.suppliers) ? [...settings.suppliers] : []
  );
  const [newSupplier, setNewSupplier] = useState('');
  const [mapProvider, setMapProvider] = useState<MapProvider>(settings.mapProvider || 'osm');
  const [mapStyle, setMapStyle] = useState(settings.mapStyle || 'streets-v12');
  const [mapApiKey, setMapApiKey] = useState(settings.mapApiKey || '');
  const [mapCustomUrl, setMapCustomUrl] = useState(settings.mapCustomUrl || '');

  // Step 5: Optional Backup Import
  const [backupFileName, setBackupFileName] = useState('');
  const [importingBackup, setImportingBackup] = useState(false);

  const canEditPasscode = !usesEnvPasscode && (!isCloudD1 || mode === 'modal' || !hasAdminPasscode);

  const mergedUsers = useMemo(() => {
    const cleanAdminName = adminName.trim() || 'Administrator';
    const cleanAdminPos = adminPosition.trim() || 'System Administrator';
    const list = users.map((u) =>
      u.id === primaryAdminId
        ? { ...u, name: cleanAdminName, role: 'Admin' as UserRole, position: cleanAdminPos }
        : u
    );
    if (!list.some((u) => u.id === primaryAdminId)) {
      list.unshift({
        id: primaryAdminId,
        name: cleanAdminName,
        role: 'Admin',
        position: cleanAdminPos,
      });
    }
    return list;
  }, [users, primaryAdminId, adminName, adminPosition]);

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        setCustomLogo(ev.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddTeamMember = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newMemberName.trim();
    if (!cleanName) return;
    if (mergedUsers.some((u) => u.name.trim().toLowerCase() === cleanName.toLowerCase())) {
      setError(`Team member "${cleanName}" already exists.`);
      return;
    }
    setError('');
    setUsers((prev) => [
      ...prev,
      {
        id: 'u_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        name: cleanName,
        role: newMemberRole,
        position: newMemberPos.trim() || 'Specification Consultant',
      },
    ]);
    setNewMemberName('');
    setNewMemberPos('');
  };

  const handleRemoveTeamMember = (id: string) => {
    if (id === primaryAdminId) return;
    setUsers((prev) => prev.filter((u) => u.id !== id));
  };

  const handleChangeMemberRole = (id: string, role: UserRole) => {
    if (id === primaryAdminId) return;
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u)));
  };

  const handleAddSuppliers = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const entries = newSupplier
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (entries.length === 0) return;
    setSuppliers((prev) => {
      const existingLower = new Set(prev.map((s) => s.toLowerCase()));
      const next = [...prev];
      entries.forEach((item) => {
        if (!existingLower.has(item.toLowerCase())) {
          existingLower.add(item.toLowerCase());
          next.push(item);
        }
      });
      return next;
    });
    setNewSupplier('');
  };

  const handleRemoveSupplier = (name: string) => {
    setSuppliers((prev) => prev.filter((s) => s !== name));
  };

  const validateStep = (targetStep: number): boolean => {
    setError('');
    if (targetStep === 1) {
      if (!workspaceName.trim()) {
        setError('Please enter a customer or workspace name.');
        return false;
      }
    }
    if (targetStep === 2) {
      if (!adminName.trim()) {
        setError('Administrator name is required.');
        return false;
      }
      if (canEditPasscode) {
        const trimmed = adminPasscode.trim();
        if (isCloudD1 && !hasAdminPasscode && trimmed.length < 4) {
          setError('Choose an initial Administrator passcode (minimum 4 characters).');
          return false;
        }
        if (trimmed && trimmed.length < 4) {
          setError('Administrator passcode must be at least 4 characters.');
          return false;
        }
        if (!isCloudD1 && trimmed.length < 4) {
          setError('Administrator passcode must be at least 4 characters.');
          return false;
        }
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(5, s + 1));
  };

  const buildWizardResult = (): SetupWizardResult => ({
    workspaceName: workspaceName.trim() || 'Contract CRM',
    workspaceSubtitle:
      workspaceSubtitle.trim() || 'Commercial Specification & Contract Pipeline',
    customLogo: customLogo.trim(),
    darkMode,
    adminPasscode: canEditPasscode ? adminPasscode.trim() : undefined,
    requirePasscodeForAdmin,
    users: mergedUsers,
    suppliers,
    mapProvider,
    mapApiKey: mapApiKey.trim(),
    mapStyle,
    mapCustomUrl: mapCustomUrl.trim(),
  });

  const handleDownloadTemplate = () => {
    const res = buildWizardResult();
    const templatePayload = {
      darkMode: res.darkMode,
      privacyBlur: true,
      reportOrientation: 'portrait',
      projects: [],
      contacts: [],
      tasks: [],
      notifications: [],
      settings: {
        workspaceName: res.workspaceName,
        workspaceSubtitle: res.workspaceSubtitle,
        setupCompleted: true,
        suppliers: res.suppliers,
        users: res.users,
        adminPasscode: '',
        customLogo: res.customLogo,
        mapProvider: res.mapProvider,
        mapApiKey: res.mapApiKey,
        mapStyle: res.mapStyle,
        mapCustomUrl: res.mapCustomUrl,
        rolePolicies: mergeRolePolicies({
          ...settings.rolePolicies,
          requirePasscodeForAdmin: res.requirePasscodeForAdmin,
        }),
      },
    };
    const blob = new Blob([JSON.stringify(templatePayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = res.workspaceName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'crm';
    a.download = `${slug}_setup_template.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportTemplateOrBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!onImportBackupRaw) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupFileName(file.name);
    setError('');
    setImportingBackup(true);

    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const text = typeof ev.target?.result === 'string' ? ev.target.result : '';
        const res = await onImportBackupRaw(text);
        if (!res.ok) {
          setError(res.error || 'Unable to import backup file.');
        }
      } finally {
        setImportingBackup(false);
      }
    };
    reader.onerror = () => {
      setImportingBackup(false);
      setError('Unable to read the selected file.');
    };
    reader.readAsText(file);
  };

  const handleFinish = async () => {
    if (!validateStep(1) || !validateStep(2)) return;
    setSaving(true);
    setError('');
    try {
      await onComplete(buildWizardResult());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save setup configuration.');
    } finally {
      setSaving(false);
    }
  };

  const wrapperClass =
    mode === 'onboarding'
      ? 'min-h-screen flex items-center justify-center p-4 sm:p-6 bg-gradient-to-br from-slate-100 via-slate-50 to-indigo-50/40 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950'
      : 'fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto';

  return (
    <div id="setup-wizard" className={wrapperClass}>
      <div className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {customLogo ? (
              <img
                src={customLogo}
                alt="Customer Logo"
                style={{ maxHeight: '40px', width: 'auto' }}
                className="object-contain shrink-0"
              />
            ) : (
              <div className="w-10 h-10 bg-indigo-600 text-white flex items-center justify-center font-black text-base shrink-0">
                <Rocket className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                Customer Setup Wizard · Step {step} of {STEPS.length}
              </div>
              <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                Configure {workspaceName.trim() || 'Contract CRM'}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkipOrClose}
            disabled={saving || importingBackup}
            className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            {mode === 'onboarding' ? (
              <span>Skip to Sign In</span>
            ) : (
              <>
                <X className="w-3.5 h-3.5" />
                <span>Close</span>
              </>
            )}
          </button>
        </div>

        {/* Step Progress Strip */}
        <div className="grid grid-cols-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const completed = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id < step || validateStep(step)) {
                    setStep(s.id);
                  }
                }}
                className={`p-3 flex flex-col sm:flex-row items-center justify-center gap-1.5 text-[11px] font-bold border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900'
                    : completed
                    ? 'border-emerald-500 text-emerald-700 dark:text-emerald-400'
                    : 'border-transparent text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                {completed ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Icon className="w-3.5 h-3.5 shrink-0" />}
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* Step Body */}
        <div className="p-5 sm:p-6 space-y-5 max-h-[68vh] overflow-y-auto">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  1. Customer &amp; Workspace Branding
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Personalize the CRM title, subtitle, logo, and theme for your customer.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                    Customer / Workspace Name
                  </label>
                  <input
                    type="text"
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    placeholder="e.g. Apex Building Systems CRM"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                    Pipeline Subtitle / Region
                  </label>
                  <input
                    type="text"
                    value={workspaceSubtitle}
                    onChange={(e) => setWorkspaceSubtitle(e.target.value)}
                    placeholder="e.g. Commercial Specification & Contract Pipeline"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Customer Logo (Optional)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFile}
                    className="text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3 file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 dark:file:bg-indigo-950/60 dark:file:text-indigo-300 hover:file:bg-indigo-100 cursor-pointer"
                  />
                  {customLogo && (
                    <button
                      type="button"
                      onClick={() => setCustomLogo('')}
                      className="px-3 py-1.5 border border-rose-200 text-rose-600 text-xs font-bold hover:bg-rose-50 w-fit cursor-pointer"
                    >
                      Remove Logo
                    </button>
                  )}
                </div>
                <input
                  type="url"
                  value={customLogo}
                  onChange={(e) => setCustomLogo(e.target.value)}
                  placeholder="Or paste logo image URL (https://...)"
                  className="w-full px-3.5 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
                {customLogo && (
                  <div className="p-3 border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex justify-center">
                    <img
                      src={customLogo}
                      alt="Logo Preview"
                      style={{ maxHeight: '110px', width: 'auto' }}
                      className="object-contain"
                    />
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-between p-3.5 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Default Appearance Theme
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Choose Light or Dark theme for this workspace
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDarkMode((v) => !v)}
                  className="px-3.5 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  {darkMode ? <Moon className="w-3.5 h-3.5 text-indigo-400" /> : <Sun className="w-3.5 h-3.5 text-amber-500" />}
                  <span>{darkMode ? 'Dark Mode' : 'Light Mode'}</span>
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  2. Administrator Account &amp; Passcode
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure the primary Administrator profile and sign-in passcode protection.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                    Administrator Name
                  </label>
                  <input
                    type="text"
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="e.g. Sarah Jenkins"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                    Title / Position
                  </label>
                  <input
                    type="text"
                    value={adminPosition}
                    onChange={(e) => setAdminPosition(e.target.value)}
                    placeholder="e.g. Managing Director"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="p-4 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Administrator Passcode</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {usesEnvPasscode
                        ? 'Managed via Cloudflare ADMIN_PASSCODE environment secret.'
                        : isCloudD1 && hasAdminPasscode
                        ? mode === 'modal'
                          ? 'Leave blank to keep existing passcode, or enter a new passcode (4+ chars).'
                          : 'Passcode is already configured in Cloudflare D1.'
                        : 'Required for Admin sign-in, Settings, and Backup Imports (minimum 4 characters).'}
                    </div>
                  </div>
                  {canEditPasscode && (
                    <input
                      type="password"
                      value={adminPasscode}
                      onChange={(e) => setAdminPasscode(e.target.value)}
                      placeholder={
                        isCloudD1 && hasAdminPasscode ? 'Leave blank to keep' : 'Minimum 4 characters'
                      }
                      className="w-full sm:w-48 px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  )}
                </div>

                <label className="pt-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Require Passcode for Manager Sign-In
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Prompt Managers for the workspace passcode when signing in
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={requirePasscodeForAdmin}
                    onChange={(e) => setRequirePasscodeForAdmin(e.target.checked)}
                    className="w-4 h-4 text-indigo-600"
                  />
                </label>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  3. Customer Team Roster
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Add the customer&apos;s managers, sales reps, and coordinators. You can adjust
                  permissions anytime in Settings.
                </p>
              </div>

              <form onSubmit={handleAddTeamMember} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder="Full name..."
                  className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="text"
                  value={newMemberPos}
                  onChange={(e) => setNewMemberPos(e.target.value)}
                  placeholder="Job title / role label..."
                  className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <select
                  value={newMemberRole}
                  onChange={(e) => setNewMemberRole(e.target.value as UserRole)}
                  className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Member</span>
                </button>
              </form>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800">
                {mergedUsers.map((u) => {
                  const isPrimary = u.id === primaryAdminId;
                  return (
                    <div
                      key={u.id}
                      className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-slate-900"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>{u.name}</span>
                          {isPrimary && (
                            <span className="px-1.5 py-0.5 text-[10px] font-black uppercase bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                              Primary Admin
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">{u.position}</div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          value={u.role}
                          disabled={isPrimary}
                          onChange={(e) => handleChangeMemberRole(u.id, e.target.value as UserRole)}
                          className="px-2.5 py-1 text-xs font-bold border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-60"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                        {!isPrimary && (
                          <button
                            type="button"
                            onClick={() => handleRemoveTeamMember(u.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Remove team member"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  4. Suppliers &amp; Map Configuration
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Add the customer&apos;s manufacturers or suppliers and pick the Site Map provider.
                </p>
              </div>

              <div className="p-4 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="text-xs font-black uppercase tracking-wider text-indigo-600">
                  Approved Suppliers / Product Lines
                </div>
                <form onSubmit={handleAddSuppliers} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newSupplier}
                    onChange={(e) => setNewSupplier(e.target.value)}
                    placeholder="Add supplier name (or comma-separated list)..."
                    className="flex-1 px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Supplier</span>
                  </button>
                </form>

                {suppliers.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {suppliers.map((s) => (
                      <span
                        key={s}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                      >
                        <span>{s}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSupplier(s)}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          aria-label={`Remove ${s}`}
                        >
                          &times;
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    No suppliers added yet. You can add them now or later in Workspace Settings.
                  </p>
                )}
              </div>

              <div className="p-4 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="text-xs font-black uppercase tracking-wider text-indigo-600">
                  Site Map Tile Provider
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                      Provider
                    </label>
                    <select
                      value={mapProvider}
                      onChange={(e) => setMapProvider(e.target.value as MapProvider)}
                      className="w-full px-3 py-2 text-xs font-bold border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    >
                      <option value="osm">OpenStreetMap (Standard / Free)</option>
                      <option value="carto_light">CartoDB Positron (Light)</option>
                      <option value="carto_dark">CartoDB Dark Matter</option>
                      <option value="esri_sat">Esri World Imagery (Satellite)</option>
                      <option value="mapbox">Mapbox Tiles (API Token)</option>
                      <option value="google">Google Maps Tiles (API Key)</option>
                      <option value="custom">Custom XYZ Tile URL</option>
                    </select>
                  </div>

                  {mapProvider === 'mapbox' && (
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                        Mapbox Style
                      </label>
                      <select
                        value={mapStyle}
                        onChange={(e) => setMapStyle(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <option value="streets-v12">Streets (v12)</option>
                        <option value="light-v11">Light Minimal (v11)</option>
                        <option value="dark-v11">Dark Slate (v11)</option>
                        <option value="satellite-streets-v12">Satellite Streets (v12)</option>
                      </select>
                    </div>
                  )}

                  {(mapProvider === 'mapbox' || mapProvider === 'google' || mapProvider === 'custom') && (
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                        API Key / Access Token
                      </label>
                      <input
                        type="password"
                        value={mapApiKey}
                        onChange={(e) => setMapApiKey(e.target.value)}
                        placeholder="Paste provider API key or token..."
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                  )}

                  {mapProvider === 'custom' && (
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                        Custom XYZ Tile URL
                      </label>
                      <input
                        type="url"
                        value={mapCustomUrl}
                        onChange={(e) => setMapCustomUrl(e.target.value)}
                        placeholder="https://tile.example.com/{z}/{x}/{y}.png?apikey={apikey}"
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  5. Review &amp; Launch Workspace
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Confirm the customer configuration below, export a reusable setup template, or
                  import a clean backup file.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Workspace
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white mt-1 truncate">
                    {workspaceName.trim() || 'Contract CRM'}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Primary Admin
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white mt-1 truncate">
                    {adminName.trim() || 'Administrator'}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Team Members
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {mergedUsers.length} configured
                  </div>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Suppliers
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {suppliers.length} configured
                  </div>
                </div>
              </div>

              <div className="p-4 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Developer &amp; Migration Tools
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="px-3.5 py-2 border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Customer Setup Template (.json)</span>
                  </button>

                  {onImportBackupRaw && (
                    <label className="px-3.5 py-2 border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-950/70 inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {importingBackup
                          ? 'Importing...'
                          : backupFileName
                          ? `Loaded: ${backupFileName}`
                          : 'Import Customer Backup / Template (.json)'}
                      </span>
                      <input
                        type="file"
                        accept="application/json,.json"
                        disabled={importingBackup}
                        onChange={handleImportTemplateOrBackup}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  Any legacy demo records, contacts, or tasks inside an older backup file are
                  automatically removed on import.
                </p>
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2">
              {error}
            </p>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-5 sm:p-6 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={step === 1 || saving || importingBackup}
            onClick={() => {
              setError('');
              setStep((s) => Math.max(1, s - 1));
            }}
            className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Next Step</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              disabled={saving || importingBackup}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Saving Setup...' : 'Complete Setup & Launch CRM'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
