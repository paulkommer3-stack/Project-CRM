import React, { useMemo, useState } from 'react';
import type { CRMContact, RolePermissionProfile } from '../types/crm';

interface ContactsViewProps {
  perms: RolePermissionProfile;
  contacts: CRMContact[];
  onAddContact: (contact: Omit<CRMContact, 'id'>) => void;
  onDeleteContact: (id: string) => void;
}

export const ContactsView: React.FC<ContactsViewProps> = ({
  perms,
  contacts,
  onAddContact,
  onDeleteContact,
}) => {
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  const canManage = perms.manageContacts;
  const canDelete = perms.deleteContacts;

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return contacts.filter(
      (c) => !q || `${c.name} ${c.company} ${c.role} ${c.email} ${c.phone}`.toLowerCase().includes(q)
    );
  }, [contacts, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !name.trim() || !company.trim()) return;
    onAddContact({
      name: name.trim(),
      company: company.trim(),
      role: role.trim() || 'Architect / Buyer',
      email: email.trim(),
      phone: phone.trim(),
    });
    setName('');
    setCompany('');
    setRole('');
    setEmail('');
    setPhone('');
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            Architects, QS &amp; Contractor Directory
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Western Cape specification stakeholders &amp; commercial buyers
          </p>
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search contacts, firms, roles..."
          className="w-full sm:w-72 px-3.5 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        />
      </div>

      {canManage && (
        <form
          onSubmit={handleSubmit}
          className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5"
        >
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full Name"
            className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            required
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Practice / Company"
            className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="Role (e.g. Architect / QS)"
            className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone (+27...)"
            className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
          >
            Add Contact
          </button>
        </form>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-black uppercase tracking-wider text-slate-500">
                <th className="p-3.5">Contact &amp; Role</th>
                <th className="p-3.5">Firm / Practice</th>
                <th className="p-3.5">Email &amp; Phone</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filtered.length > 0 ? (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="p-3.5">
                      <div className="font-bold text-slate-900 dark:text-white">{c.name}</div>
                      <div className="text-[11px] text-indigo-600 font-semibold">
                        {c.role || 'Stakeholder'}
                      </div>
                    </td>
                    <td className="p-3.5 font-medium">{c.company}</td>
                    <td className="p-3.5">
                      <div>{c.email || '—'}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{c.phone || ''}</div>
                    </td>
                    <td className="p-3.5 text-right">
                      {canDelete ? (
                        <button
                          type="button"
                          onClick={() => onDeleteContact(c.id)}
                          className="px-2.5 py-1 border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 font-bold cursor-pointer"
                        >
                          Delete
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-slate-400">
                    No contacts match your search.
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
