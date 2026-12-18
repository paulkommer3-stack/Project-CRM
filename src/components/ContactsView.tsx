import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Briefcase,
  Building2,
  Check,
  Edit3,
  Mail,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  CRMContact,
  CRMRecord,
  CRMUser,
  RecordType,
  RolePermissionProfile,
} from '../types/crm';
import { formatStageDisplay, getStageLabel } from '../data/crmData';

type ContactSortKey = 'name' | 'company' | 'email' | 'projects';

interface ContactsViewProps {
  perms: RolePermissionProfile;
  contacts: CRMContact[];
  users: CRMUser[];
  records: CRMRecord[];
  onAddContact: (contact: Omit<CRMContact, 'id'>, linkedProjectIds?: string[]) => void;
  onUpdateContact: (contact: CRMContact, linkedProjectIds?: string[]) => void;
  onDeleteContact: (id: string) => void;
  onOpenRecord?: (id: string | null, type: RecordType) => void;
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

export const ContactsView: React.FC<ContactsViewProps> = ({
  perms,
  contacts,
  users,
  records,
  onAddContact,
  onUpdateContact,
  onDeleteContact,
  onOpenRecord,
}) => {
  const [search, setSearch] = useState('');
  const [salesRepFilter, setSalesRepFilter] = useState('ALL');
  const [sortConfig, setSortConfig] = useState<{
    key: ContactSortKey;
    dir: 'asc' | 'desc';
  } | null>(null);
  const [mobileFormOpen, setMobileFormOpen] = useState(false);

  // Add Contact form state
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [newSalesReps, setNewSalesReps] = useState<string[]>([]);
  const [newProjectIds, setNewProjectIds] = useState<string[]>([]);
  const [newProjectSearch, setNewProjectSearch] = useState('');
  const [showAddLinks, setShowAddLinks] = useState(false);

  // Edit Contact & Links modal state
  const [editingContact, setEditingContact] = useState<CRMContact | null>(null);
  const [editName, setEditName] = useState('');
  const [editCompany, setEditCompany] = useState('');
  const [editRole, setEditRole] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editSalesReps, setEditSalesReps] = useState<string[]>([]);
  const [pendingEditSalesRep, setPendingEditSalesRep] = useState('');

  const canManage = perms.manageContacts;
  const canDelete = perms.deleteContacts;

  // Sales team members (exclude Receptionist, include Admin/Manager/Sales Rep)
  const salesPeople = useMemo(
    () => users.filter((u) => u.role !== 'Receptionist'),
    [users]
  );

  // ONLY Associated Projects (type === 'project') are ever logged to a contact; leads are excluded
  const allProjectsOnly = useMemo(
    () => records.filter((r) => r.type === 'project'),
    [records]
  );

  const associatedProjectsByContact = useMemo(() => {
    const map = new Map<string, CRMRecord[]>();
    for (const proj of allProjectsOnly) {
      if (!Array.isArray(proj.contactIds) || proj.contactIds.length === 0) continue;
      for (const cid of proj.contactIds) {
        const list = map.get(cid);
        if (list) list.push(proj);
        else map.set(cid, [proj]);
      }
    }
    return map;
  }, [allProjectsOnly]);

  const toggleSort = (key: ContactSortKey) => {
    setSortConfig((prev) => {
      if (!prev || prev.key !== key) return { key, dir: 'asc' };
      if (prev.dir === 'asc') return { key, dir: 'desc' };
      return null;
    });
  };

  const renderSortIcon = (key: ContactSortKey) => {
    if (sortConfig?.key === key) {
      return sortConfig.dir === 'asc' ? (
        <ArrowUp className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
      ) : (
        <ArrowDown className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
      );
    }
    return <ArrowUpDown className="w-3 h-3 opacity-40 shrink-0" />;
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();

    const list = contacts.filter((c) => {
      const reps = Array.isArray(c.salesReps) ? c.salesReps : [];
      if (salesRepFilter !== 'ALL') {
        if (salesRepFilter === 'UNASSIGNED') {
          if (reps.length > 0) return false;
        } else if (!reps.includes(salesRepFilter)) {
          return false;
        }
      }
      if (!q) return true;
      const linkedProjs = associatedProjectsByContact.get(c.id) || [];
      const projText = linkedProjs.map((p) => `${p.ref} ${p.name}`).join(' ');
      return `${c.name} ${c.company} ${c.role} ${c.email} ${c.phone} ${reps.join(' ')} ${projText}`
        .toLowerCase()
        .includes(q);
    });

    if (!sortConfig) return list;
    const factor = sortConfig.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortConfig.key) {
        case 'name':
          return String(a.name || '').localeCompare(String(b.name || '')) * factor;
        case 'company':
          return String(a.company || '').localeCompare(String(b.company || '')) * factor;
        case 'email':
          return String(a.email || '').localeCompare(String(b.email || '')) * factor;
        case 'projects': {
          const aCount = (associatedProjectsByContact.get(a.id) || []).length;
          const bCount = (associatedProjectsByContact.get(b.id) || []).length;
          return (aCount - bCount) * factor;
        }
        default:
          return 0;
      }
    });
  }, [contacts, search, salesRepFilter, sortConfig, associatedProjectsByContact]);

  const toggleInList = (setter: React.Dispatch<React.SetStateAction<string[]>>, value: string) => {
    setter((prev) => (prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !name.trim() || !company.trim()) return;
    onAddContact(
      {
        name: name.trim(),
        company: company.trim(),
        role: role.trim() || 'Architect / Buyer',
        email: email.trim(),
        phone: phone.trim(),
        salesReps: newSalesReps,
      },
      newProjectIds
    );
    setName('');
    setCompany('');
    setRole('');
    setEmail('');
    setPhone('');
    setNewSalesReps([]);
    setNewProjectIds([]);
    setNewProjectSearch('');
    setShowAddLinks(false);
    setMobileFormOpen(false);
  };

  const openEditModal = (contact: CRMContact) => {
    if (!canManage) return;
    setEditingContact(contact);
    setEditName(contact.name);
    setEditCompany(contact.company);
    setEditRole(contact.role);
    setEditEmail(contact.email);
    setEditPhone(contact.phone);
    setEditSalesReps(Array.isArray(contact.salesReps) ? [...contact.salesReps] : []);
    setPendingEditSalesRep('');
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !editingContact || !editName.trim() || !editCompany.trim()) return;
    onUpdateContact({
      id: editingContact.id,
      name: editName.trim(),
      company: editCompany.trim(),
      role: editRole.trim() || 'Architect / Buyer',
      email: editEmail.trim(),
      phone: editPhone.trim(),
      salesReps: editSalesReps,
    });
    setEditingContact(null);
  };

  const filteredAddProjects = useMemo(() => {
    const q = newProjectSearch.trim().toLowerCase();
    if (!q) return allProjectsOnly;
    return allProjectsOnly.filter((p) =>
      `${p.ref} ${p.name} ${p.client} ${p.rep}`.toLowerCase().includes(q)
    );
  }, [allProjectsOnly, newProjectSearch]);

  const linkedEditProjects = useMemo(
    () => (editingContact ? associatedProjectsByContact.get(editingContact.id) || [] : []),
    [editingContact, associatedProjectsByContact]
  );

  const availableEditSalesPeople = useMemo(
    () => salesPeople.filter((u) => !editSalesReps.includes(u.name)),
    [salesPeople, editSalesReps]
  );

  const mobileSortValue = sortConfig ? `${sortConfig.key}:${sortConfig.dir}` : 'DEFAULT';

  const handleMobileSortChange = (val: string) => {
    if (val === 'DEFAULT') {
      setSortConfig(null);
      return;
    }
    const [key, dir] = val.split(':') as [ContactSortKey, 'asc' | 'desc'];
    setSortConfig({ key, dir });
  };

  return (
    <section className="space-y-4 sm:space-y-6 min-w-0">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            Architects, QS &amp; Contractor Directory
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Specification stakeholders, assigned sales reps &amp; associated projects ({filtered.length})
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search contacts, sales reps, projects..."
            className="w-full md:w-64 lg:w-72 px-3.5 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <select
            aria-label="Filter by linked sales person"
            value={salesRepFilter}
            onChange={(e) => setSalesRepFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            <option value="ALL">All Sales People</option>
            <option value="UNASSIGNED">Unassigned</option>
            {salesPeople.map((u) => (
              <option key={u.id} value={u.name}>
                {u.name}
              </option>
            ))}
          </select>
          {canManage && (
            <button
              type="button"
              onClick={() => setMobileFormOpen((v) => !v)}
              className="sm:hidden px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {mobileFormOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{mobileFormOpen ? 'Close Form' : 'Add Contact'}</span>
            </button>
          )}
        </div>
      </div>

      {canManage && (
        <form
          onSubmit={handleSubmit}
          className={`${
            mobileFormOpen ? 'block' : 'hidden sm:block'
          } p-3.5 sm:p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full Name"
              className="w-full min-w-0 px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              required
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Practice / Company"
              className="w-full min-w-0 px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Role (e.g. Architect / QS)"
              className="w-full min-w-0 px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full min-w-0 px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone (+27...)"
              className="w-full min-w-0 px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="w-full px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Add Contact
            </button>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1 flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Sales People:</span>
              </span>
              {salesPeople.map((u) => {
                const selected = newSalesReps.includes(u.name);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => toggleInList(setNewSalesReps, u.name)}
                    className={`px-2 py-1 text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                      selected
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                    <span>{u.name}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowAddLinks((v) => !v)}
              className="px-2.5 py-1 text-[11px] font-bold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer flex items-center gap-1"
            >
              <Briefcase className="w-3 h-3 text-emerald-600" />
              <span>
                {showAddLinks
                  ? 'Hide Projects'
                  : `Associate Projects (${newProjectIds.length})`}
              </span>
            </button>
          </div>

          {showAddLinks && (
            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Link Associated Projects ({newProjectIds.length} selected)
                </span>
                <span className="text-[10px] text-slate-400">
                  Only projects are logged to contacts
                </span>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2 pointer-events-none" />
                <input
                  type="text"
                  value={newProjectSearch}
                  onChange={(e) => setNewProjectSearch(e.target.value)}
                  placeholder="Search projects by PRJ ref, name, or client..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="max-h-36 overflow-y-auto border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAddProjects.length > 0 ? (
                  filteredAddProjects.slice(0, 40).map((p) => {
                    const checked = newProjectIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleInList(setNewProjectIds, p.id)}
                        className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] cursor-pointer ${
                          checked
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-4 h-4 border flex items-center justify-center shrink-0 ${
                              checked
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                          <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                            {p.ref}
                          </span>
                          <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                            {p.name}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {getStageLabel(p.stage)}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="p-3 text-center text-[11px] text-slate-400">
                    No matching projects found.
                  </div>
                )}
              </div>
            </div>
          )}
        </form>
      )}

      {/* Mobile Sort Bar + Card List (< 768px) */}
      <div className="md:hidden space-y-3">
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
            {filtered.length} Contact{filtered.length === 1 ? '' : 's'}
          </span>
          <select
            aria-label="Sort contacts"
            value={mobileSortValue}
            onChange={(e) => handleMobileSortChange(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium"
          >
            <option value="DEFAULT">Sort: Default</option>
            <option value="name:asc">Name (A–Z)</option>
            <option value="name:desc">Name (Z–A)</option>
            <option value="company:asc">Firm (A–Z)</option>
            <option value="company:desc">Firm (Z–A)</option>
            <option value="email:asc">Email (A–Z)</option>
            <option value="email:desc">Email (Z–A)</option>
            <option value="projects:desc">Most Projects</option>
            <option value="projects:asc">Fewest Projects</option>
          </select>
        </div>

        {filtered.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filtered.map((c) => {
              const mailHref = getSafeMailtoHref(c.email);
              const telHref = getSafeTelHref(c.phone);
              const reps = Array.isArray(c.salesReps) ? c.salesReps : [];
              const linkedProjects = associatedProjectsByContact.get(c.id) || [];

              return (
                <div
                  key={c.id}
                  className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-3 min-w-0"
                >
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                        {c.name}
                      </div>
                      <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 truncate mt-0.5">
                        {c.role || 'Stakeholder'}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 mt-1.5 min-w-0">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{c.company}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          aria-label={`Edit & link ${c.name}`}
                          title="Edit contact & links"
                          className="p-1.5 border border-indigo-200 dark:border-indigo-900 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDeleteContact(c.id)}
                          aria-label={`Delete ${c.name}`}
                          title="Delete contact"
                          className="p-1.5 border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Linked Sales People */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Linked Sales People
                    </div>
                    {reps.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {reps.map((repName) => (
                          <span
                            key={repName}
                            className="px-1.5 py-0.5 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-[10px] font-bold text-indigo-700 dark:text-indigo-300"
                          >
                            {repName}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400">Unassigned</div>
                    )}
                  </div>

                  {/* Associated Projects (strictly projects only, no leads) */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-400">
                      <span>Associated Projects</span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">
                        {linkedProjects.length}
                      </span>
                    </div>
                    {linkedProjects.length > 0 ? (
                      <div className="space-y-1">
                        {linkedProjects.map((proj) => (
                          <button
                            key={proj.id}
                            type="button"
                            disabled={!perms.viewProjects || !onOpenRecord}
                            onClick={() => onOpenRecord?.(proj.id, 'project')}
                            className="w-full text-left px-2 py-1 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-[11px] flex items-center justify-between gap-2 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/60 disabled:cursor-default cursor-pointer"
                          >
                            <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 mr-1.5">
                                {proj.ref}
                              </span>
                              {proj.name}
                            </span>
                            <span className="text-[9px] font-bold uppercase text-emerald-700 dark:text-emerald-400 shrink-0">
                              {formatStageDisplay(proj.stage)}
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400">No associated projects logged</div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                    {mailHref ? (
                      <a
                        href={mailHref}
                        className="flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 break-all"
                      >
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{c.email}</span>
                      </a>
                    ) : (
                      <div className="flex items-center gap-2 text-slate-400">
                        <Mail className="w-3.5 h-3.5 shrink-0" />
                        <span>{c.email || '—'}</span>
                      </div>
                    )}

                    {telHref ? (
                      <a
                        href={telHref}
                        className="flex items-center gap-2 font-mono text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400"
                      >
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{c.phone}</span>
                      </a>
                    ) : (
                      <div className="flex items-center gap-2 font-mono text-slate-400">
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                        <span>{c.phone || '—'}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
            No contacts match your search.
          </div>
        )}
      </div>

      {/* Tablet & Desktop Table (>= 768px) */}
      <div className="hidden md:block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-black uppercase tracking-wider text-slate-500">
                <th className="p-3 lg:p-3.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <span>Contact &amp; Role</span>
                    {renderSortIcon('name')}
                  </button>
                </th>
                <th className="p-3 lg:p-3.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('company')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <span>Firm / Practice</span>
                    {renderSortIcon('company')}
                  </button>
                </th>
                <th className="p-3 lg:p-3.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('email')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <span>Email &amp; Phone</span>
                    {renderSortIcon('email')}
                  </button>
                </th>
                <th className="p-3 lg:p-3.5 whitespace-nowrap">Sales People</th>
                <th className="p-3 lg:p-3.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('projects')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <span>Associated Projects</span>
                    {renderSortIcon('projects')}
                  </button>
                </th>
                <th className="p-3 lg:p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filtered.length > 0 ? (
                filtered.map((c) => {
                  const mailHref = getSafeMailtoHref(c.email);
                  const telHref = getSafeTelHref(c.phone);
                  const reps = Array.isArray(c.salesReps) ? c.salesReps : [];
                  const linkedProjects = associatedProjectsByContact.get(c.id) || [];

                  return (
                    <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 align-top">
                      <td className="p-3 lg:p-3.5">
                        <div className="font-bold text-slate-900 dark:text-white">{c.name}</div>
                        <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
                          {c.role || 'Stakeholder'}
                        </div>
                      </td>
                      <td className="p-3 lg:p-3.5 font-medium">{c.company}</td>
                      <td className="p-3 lg:p-3.5 break-all lg:break-normal">
                        {mailHref ? (
                          <a
                            href={mailHref}
                            className="hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline"
                          >
                            {c.email}
                          </a>
                        ) : (
                          <div>{c.email || '—'}</div>
                        )}
                        {telHref ? (
                          <div>
                            <a
                              href={telHref}
                              className="text-[11px] text-slate-500 font-mono hover:text-indigo-600 dark:hover:text-indigo-400"
                            >
                              {c.phone}
                            </a>
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-500 font-mono">
                            {c.phone || ''}
                          </div>
                        )}
                      </td>
                      <td className="p-3 lg:p-3.5">
                        {reps.length > 0 ? (
                          <div className="flex flex-wrap gap-1 max-w-[180px]">
                            {reps.map((repName) => (
                              <span
                                key={repName}
                                className="px-1.5 py-0.5 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 whitespace-nowrap"
                              >
                                {repName}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="p-3 lg:p-3.5">
                        {linkedProjects.length > 0 ? (
                          <div className="flex flex-col gap-1 max-w-[260px]">
                            {linkedProjects.map((proj) => (
                              <button
                                key={proj.id}
                                type="button"
                                disabled={!perms.viewProjects || !onOpenRecord}
                                onClick={() => onOpenRecord?.(proj.id, 'project')}
                                title={`${proj.ref} — ${proj.name} (${getStageLabel(proj.stage)})`}
                                className="text-left px-2 py-1 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/60 text-[11px] flex items-center justify-between gap-2 disabled:cursor-default cursor-pointer"
                              >
                                <span className="truncate">
                                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 mr-1">
                                    {proj.ref}
                                  </span>
                                  <span className="text-slate-700 dark:text-slate-200">
                                    {proj.name}
                                  </span>
                                </span>
                                <span className="text-[9px] font-black uppercase text-emerald-700 dark:text-emerald-400 shrink-0">
                                  {formatStageDisplay(proj.stage)}
                                </span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">None logged</span>
                        )}
                      </td>
                      <td className="p-3 lg:p-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              className="px-2.5 py-1 border border-indigo-200 dark:border-indigo-900 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 font-bold cursor-pointer"
                            >
                              Edit / Link
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteContact(c.id)}
                              className="px-2.5 py-1 border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                          {!canManage && !canDelete && <span className="text-slate-400">—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    No contacts match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Contact, Linked Sales People & Associated Projects Modal */}
      {editingContact && (
        <div
          id="contact-edit-modal"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-6">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-black uppercase tracking-widest text-indigo-600">
                  Contact &amp; Relationships
                </div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {editingContact.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingContact(null)}
                className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleEditSubmit}
              className="p-4 sm:p-5 space-y-4 max-h-[78vh] overflow-y-auto text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Practice / Company
                  </label>
                  <input
                    type="text"
                    required
                    value={editCompany}
                    onChange={(e) => setEditCompany(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Role
                  </label>
                  <input
                    type="text"
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Linked Sales People Dropdown + Add (+) Button */}
              <div className="p-3.5 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Linked Sales People ({editSalesReps.length})</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Select from dropdown and click +
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label="Select sales person to link"
                    value={pendingEditSalesRep}
                    onChange={(e) => setPendingEditSalesRep(e.target.value)}
                    disabled={availableEditSalesPeople.length === 0}
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  >
                    <option value="">
                      {availableEditSalesPeople.length === 0
                        ? 'All sales people linked'
                        : 'Select sales person...'}
                    </option>
                    {availableEditSalesPeople.map((u) => (
                      <option key={u.id} value={u.name}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!pendingEditSalesRep}
                    onClick={() => {
                      if (!pendingEditSalesRep) return;
                      setEditSalesReps((prev) =>
                        prev.includes(pendingEditSalesRep) ? prev : [...prev, pendingEditSalesRep]
                      );
                      setPendingEditSalesRep('');
                    }}
                    title="Add selected sales person"
                    aria-label="Add selected sales person"
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                {editSalesReps.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {editSalesReps.map((repName) => (
                      <span
                        key={repName}
                        className="px-2.5 py-1.5 text-xs font-bold border bg-indigo-600 border-indigo-600 text-white inline-flex items-center gap-1.5"
                      >
                        <Check className="w-3 h-3 shrink-0" />
                        <span>{repName}</span>
                        <button
                          type="button"
                          onClick={() => toggleInList(setEditSalesReps, repName)}
                          aria-label={`Remove ${repName}`}
                          title={`Remove ${repName}`}
                          className="ml-0.5 text-indigo-200 hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400">
                    No sales people linked yet.
                  </div>
                )}
              </div>

              {/* Associated Projects Visual Log (Read-Only — Managed in Projects Tab) */}
              <div className="p-3.5 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Associated Projects ({linkedEditProjects.length})</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Assigned in the Projects tab
                  </span>
                </div>

                {linkedEditProjects.length > 0 ? (
                  <div className="max-h-44 overflow-y-auto border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                    {linkedEditProjects.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        disabled={!perms.viewProjects || !onOpenRecord}
                        onClick={() => {
                          setEditingContact(null);
                          onOpenRecord?.(p.id, 'project');
                        }}
                        className="w-full text-left px-3 py-2 flex items-center justify-between gap-3 text-[11px] hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 disabled:hover:bg-transparent disabled:cursor-default cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-900 dark:text-white">
                            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 mr-1.5">
                              {p.ref}
                            </span>
                            {p.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">
                            {p.client} · Rep: {p.rep}
                            {p.targetDate ? ` · ${p.targetDate}` : ''}
                          </div>
                        </div>
                        <span className="px-1.5 py-0.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400 shrink-0">
                          {formatStageDisplay(p.stage)}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 border border-dashed border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 text-center text-[11px] text-slate-400">
                    No associated projects linked yet. Connect this contact in the Projects tab.
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingContact(null)}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                >
                  Save Contact
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
