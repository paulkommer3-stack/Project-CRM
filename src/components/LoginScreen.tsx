import React, { useState, useEffect } from 'react';
import { ArrowRight, Rocket } from 'lucide-react';
import type { CRMUser } from '../types/crm';

interface LoginScreenProps {
  users: CRMUser[];
  workspaceName?: string;
  workspaceSubtitle?: string;
  requirePasscodeForAdmin: boolean;
  adminPasscode: string;
  customLogo: string;
  isCloudD1?: boolean;
  hasAdminPasscode?: boolean;
  usesEnvPasscode?: boolean;
  d1ConfigError?: string;
  showSetupWizardButton?: boolean;
  onOpenSetupWizard?: () => void;
  onLogin: (
    userId: string,
    passcode?: string,
    isInitialClaim?: boolean
  ) => Promise<string | void> | void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  users,
  workspaceName = 'Contract CRM',
  workspaceSubtitle = 'Commercial Specification & Contract Pipeline',
  requirePasscodeForAdmin,
  adminPasscode,
  customLogo,
  isCloudD1 = false,
  hasAdminPasscode = true,
  usesEnvPasscode = false,
  d1ConfigError = '',
  showSetupWizardButton = false,
  onOpenSetupWizard,
  onLogin,
}) => {
  const [selectedUserId, setSelectedUserId] = useState<string>(users[0]?.id || '');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!users.some((u) => u.id === selectedUserId)) {
      setSelectedUserId(users[0]?.id || '');
    }
  }, [users, selectedUserId]);

  const selectedUser = users.find((u) => u.id === selectedUserId) || users[0];
  const isAdminRole = selectedUser?.role === 'Admin';
  const needsPasscode =
    Boolean(isAdminRole) ||
    (Boolean(requirePasscodeForAdmin) && selectedUser?.role === 'Manager');
  const needsInitialClaim = Boolean(
    isCloudD1 && needsPasscode && !hasAdminPasscode && !usesEnvPasscode
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser || submitting) return;

    if (isCloudD1) {
      if (needsInitialClaim) {
        if (passcode.trim().length < 4) {
          setError('Choose an Admin passcode with at least 4 characters.');
          return;
        }
        if (passcode.trim() !== confirmPasscode.trim()) {
          setError('Passcodes do not match.');
          return;
        }
      }
      setSubmitting(true);
      setError('');
      try {
        const errMsg = await onLogin(selectedUser.id, passcode.trim(), needsInitialClaim);
        if (errMsg) {
          setError(errMsg);
          return;
        }
        setPasscode('');
        setConfirmPasscode('');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (needsPasscode) {
      const expected = adminPasscode || '2026';
      if (passcode.trim() !== expected) {
        setError(isAdminRole ? 'Incorrect Admin passcode.' : 'Incorrect Manager passcode.');
        return;
      }
    }

    setError('');
    setPasscode('');
    await onLogin(selectedUser.id);
  };

  return (
    <div
      id="login-screen"
      className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-slate-100 via-slate-50 to-indigo-50/40 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div id="login-logo-container" className="flex justify-center">
            {customLogo ? (
              <img
                src={customLogo}
                alt="Workspace Logo"
                style={{ maxHeight: '200px', width: 'auto' }}
                className="mx-auto object-contain"
              />
            ) : (
              <div className="w-12 h-12 bg-indigo-600 text-white flex items-center justify-center font-black text-xl shadow-md">
                C
              </div>
            )}
          </div>
          <h1 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
            {workspaceName || 'Contract CRM'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {workspaceSubtitle || 'Commercial Specification & Contract Pipeline'}
          </p>
        </div>

        {d1ConfigError && (
          <div className="text-xs font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3 py-2.5">
            {d1ConfigError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-user-select"
              className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
            >
              Select Team Member
            </label>
            <select
              id="login-user-select"
              value={selectedUserId}
              onChange={(e) => {
                setSelectedUserId(e.target.value);
                setError('');
              }}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} — {u.role} ({u.position || ''})
                </option>
              ))}
            </select>
          </div>

          {needsPasscode && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="login-passcode"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  {needsInitialClaim
                    ? 'Set Initial Admin Passcode'
                    : isAdminRole
                    ? 'Admin Passcode (Required)'
                    : 'Manager Passcode'}
                </label>
                <input
                  type="password"
                  id="login-passcode"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder={needsInitialClaim ? 'Minimum 4 characters' : 'Enter passcode'}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {!isCloudD1 && (
                  <p className="text-[11px] text-slate-400 mt-1">
                    Default passcode is <span className="font-mono font-bold">2026</span>{' '}
                    (configurable in Settings).
                  </p>
                )}
                {needsInitialClaim && (
                  <p className="text-[11px] text-slate-400 mt-1">
                    First-time workspace setup: choose an Admin passcode stored securely in
                    Cloudflare D1.
                  </p>
                )}
              </div>

              {needsInitialClaim && (
                <div>
                  <label
                    htmlFor="login-passcode-confirm"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
                  >
                    Confirm Initial Passcode
                  </label>
                  <input
                    type="password"
                    id="login-passcode-confirm"
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="Re-enter passcode"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="text-xs font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-sm shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>
              {submitting
                ? 'Signing In...'
                : needsInitialClaim
                ? 'Save Passcode & Sign In'
                : 'Sign In to Workspace'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {showSetupWizardButton && onOpenSetupWizard && (
          <button
            type="button"
            onClick={onOpenSetupWizard}
            className="w-full py-2.5 px-4 border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>Launch Customer Setup Wizard</span>
          </button>
        )}

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
          <span>{isCloudD1 ? 'Cloudflare D1 Edge Sync' : 'Offline Local-First Engine'}</span>
          <span>FY2025 – FY2028 Ready</span>
        </div>
      </div>
    </div>
  );
};

