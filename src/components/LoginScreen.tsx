import React, { useState, useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import type { CRMUser } from '../types/crm';

interface LoginScreenProps {
  users: CRMUser[];
  requirePasscodeForAdmin: boolean;
  adminPasscode: string;
  customLogo: string;
  onLogin: (userId: string) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  users,
  requirePasscodeForAdmin,
  adminPasscode,
  customLogo,
  onLogin,
}) => {
  const [selectedUserId, setSelectedUserId] = useState<string>(users[0]?.id || '');
  const [passcode, setPasscode] = useState('');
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    if (needsPasscode) {
      const expected = adminPasscode || '2026';
      if (passcode.trim() !== expected) {
        setError(isAdminRole ? 'Incorrect Admin passcode.' : 'Incorrect Manager passcode.');
        return;
      }
    }

    setError('');
    setPasscode('');
    onLogin(selectedUser.id);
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
            Contract CRM
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Architectural &amp; Construction Specification Pipeline
          </p>
        </div>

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
            <div>
              <label
                htmlFor="login-passcode"
                className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
              >
                {isAdminRole ? 'Admin Passcode (Required)' : 'Manager Passcode'}
              </label>
              <input
                type="password"
                id="login-passcode"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Default: 2026"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Default passcode is <span className="font-mono font-bold">2026</span> (configurable in
                Settings).
              </p>
            </div>
          )}

          {error && (
            <p className="text-xs font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Sign In to Workspace</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
          <span>Offline Local-First Engine</span>
          <span>FY2025 – FY2028 Ready</span>
        </div>
      </div>
    </div>
  );
};
