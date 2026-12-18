import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  Archive,
  Bell,
  Briefcase,
  CheckSquare,
  Eye,
  EyeOff,
  FileSpreadsheet,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldAlert,
  Sliders,
  Sparkles,
  Sun,
  Target,
  Users,
  X,
} from 'lucide-react';
import type {
  CRMContact,
  CRMRecord,
  CRMSettings,
  CRMState,
  CRMUser,
  ProjectCallOff,
  ProjectTeamMember,
  RecordType,
  ReportOrientation,
  RolePermissionProfile,
  TabId,
  TaskPriority,
  UserRole,
} from './types/crm';
import {
  canUserEditRecord,
  canUserViewRecord,
  cloneDefaultRolePermissions,
  createDefaultState,
  DEFAULT_ROLE_POLICIES,
  DEFAULT_SUPPLIERS,
  FINANCIAL_UNBLUR_TIMEOUT_MS,
  formatStageDisplay,
  getProjectTeamMemberAccess,
  getRolePermissions,
  getStageProbability,
  getTaskAssignees,
  getTodayISODate,
  INACTIVITY_TIMEOUT_MS,
  isProjectOverdue,
  isTaskAssignedTo,
  loadCRMState,
  mergeRolePolicies,
  normalizeProjectTeamMembers,
  normalizeTaskAssignees,
  parseBackupState,
  saveCRMState,
  WC_LOCATIONS,
} from './data/crmData';
import { LoginScreen } from './components/LoginScreen';
import { DashboardView } from './components/DashboardView';
import { PipelineView } from './components/PipelineView';
import { SiteMapView } from './components/SiteMapView';
import { TasksView } from './components/TasksView';
import { ContactsView } from './components/ContactsView';
import { ArchiveView } from './components/ArchiveView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { RecordModal } from './components/RecordModal';
import { AssistantDrawer } from './components/AssistantDrawer';
import { PrintPreviewModal } from './components/PrintPreviewModal';
import { WelcomeScreen } from './components/WelcomeScreen';
import { SetupWizard, type SetupWizardResult } from './components/SetupWizard';
import {
  d1ClaimPasscode,
  d1FetchState,
  d1Login,
  d1Logout,
  d1SaveState,
  d1UpdateAdminPasscode,
  d1VerifyAdminPasscode,
  probeD1Bootstrap,
} from './services/crmApi';

interface ToastItem {
  id: string;
  message: string;
}

export default function App() {
  const [state, setState] = useState<CRMState>(() => loadCRMState());
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('lattice_crm_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [mobileNotificationsOpen, setMobileNotificationsOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantInitialPrompt, setAssistantInitialPrompt] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalRecordId, setModalRecordId] = useState<string | null>(null);
  const [modalDefaultType, setModalDefaultType] = useState<RecordType>('lead');

  const [printHtml, setPrintHtml] = useState('');
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [printPreviewOrientation, setPrintPreviewOrientation] =
    useState<ReportOrientation>('portrait');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isInactivityBlurred, setIsInactivityBlurred] = useState(false);
  const [isMobileOrTablet, setIsMobileOrTablet] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 1023px)').matches : false
  );
  const [adminSessionVerified, setAdminSessionVerified] = useState(false);
  const [showWelcomeScreen, setShowWelcomeScreen] = useState(false);
  const [setupWizardOnboardingOpen, setSetupWizardOnboardingOpen] = useState<boolean>(
    () => !state.settings.setupCompleted
  );
  const [setupWizardModalOpen, setSetupWizardModalOpen] = useState(false);
  const [settingsPasscodeInput, setSettingsPasscodeInput] = useState('');
  const [settingsPasscodeError, setSettingsPasscodeError] = useState('');

  const [d1Mode, setD1Mode] = useState(false);
  const [d1Token, setD1Token] = useState<string | null>(null);
  const [d1HasPasscode, setD1HasPasscode] = useState(true);
  const [d1UsesEnvPasscode, setD1UsesEnvPasscode] = useState(false);
  const [d1ConfigError, setD1ConfigError] = useState('');

  const inactivityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextD1SyncRef = useRef(false);
  const d1SyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(max-width: 1023px)');
    const handleChange = (e: MediaQueryListEvent) => setIsMobileOrTablet(e.matches);
    setIsMobileOrTablet(mql.matches);
    if (mql.addEventListener) {
      mql.addEventListener('change', handleChange);
      return () => mql.removeEventListener('change', handleChange);
    }
    mql.addListener(handleChange);
    return () => mql.removeListener(handleChange);
  }, []);

  const currentUser = useMemo(
    () => state.settings.users.find((u) => u.id === state.currentUserId) || null,
    [state.settings.users, state.currentUserId]
  );

  useEffect(() => {
    if (currentUser?.role !== 'Admin') {
      setAdminSessionVerified(false);
    }
  }, [currentUser?.role]);

  const userPerms = useMemo<RolePermissionProfile | null>(() => {
    if (!currentUser) return null;
    return getRolePermissions(state.settings, currentUser.role);
  }, [state.settings, currentUser]);

  const canAccessSettings = Boolean(
    currentUser?.role === 'Admin' && userPerms?.viewSettings && !isMobileOrTablet
  );

  const canViewTab = useCallback(
    (tabId: TabId, perms: RolePermissionProfile | null, role?: UserRole): boolean => {
      if (!perms) return false;
      switch (tabId) {
        case 'dashboard':
          return perms.viewDashboard;
        case 'leads':
          return perms.viewLeads;
        case 'projects':
          return perms.viewProjects;
        case 'tasks':
          return perms.viewTasks;
        case 'map':
          return perms.viewMap;
        case 'contacts':
          return perms.viewContacts;
        case 'reports':
          return perms.viewReports;
        case 'archive':
          return perms.viewArchive;
        case 'settings':
          return Boolean(role === 'Admin' && perms.viewSettings && !isMobileOrTablet);
        default:
          return false;
      }
    },
    [isMobileOrTablet]
  );

  const getFirstAllowedTab = useCallback(
    (perms: RolePermissionProfile | null, role?: UserRole): TabId => {
      const order: TabId[] = [
        'dashboard',
        'leads',
        'projects',
        'tasks',
        'map',
        'contacts',
        'reports',
        'archive',
        'settings',
      ];
      return order.find((t) => canViewTab(t, perms, role)) || 'leads';
    },
    [canViewTab]
  );

  // Redirect active tab if role permissions or viewport size change dynamically
  useEffect(() => {
    if (userPerms && !canViewTab(activeTab, userPerms, currentUser?.role)) {
      setActiveTab(getFirstAllowedTab(userPerms, currentUser?.role));
    }
  }, [userPerms, currentUser?.role, activeTab, canViewTab, getFirstAllowedTab]);

  // Probe Cloudflare Workers / Pages + D1 backend on startup
  useEffect(() => {
    let active = true;
    probeD1Bootstrap().then((res) => {
      if (!active || !res.available) return;
      setD1Mode(true);
      if (res.configError) {
        setD1ConfigError(res.configError);
        setState((prev) => ({ ...prev, currentUserId: null }));
        return;
      }
      if (res.bootstrap) {
        const b = res.bootstrap;
        setD1ConfigError('');
        setD1HasPasscode(b.hasAdminPasscode);
        setD1UsesEnvPasscode(b.usesEnvPasscode);
        setSetupWizardOnboardingOpen(
          Boolean(!b.setupCompleted && !b.hasAdminPasscode && !b.usesEnvPasscode)
        );
        setState((prev) => ({
          ...prev,
          currentUserId: null,
          privacyBlur: true,
          settings: {
            ...prev.settings,
            workspaceName: b.workspaceName || prev.settings.workspaceName || 'Contract CRM',
            workspaceSubtitle:
              b.workspaceSubtitle ||
              prev.settings.workspaceSubtitle ||
              'Commercial Specification & Contract Pipeline',
            setupCompleted: Boolean(b.setupCompleted),
            users: b.users,
            customLogo: b.customLogo,
            adminPasscode: '',
            rolePolicies: mergeRolePolicies({
              ...prev.settings.rolePolicies,
              requirePasscodeForAdmin: b.requirePasscodeForAdmin,
            }),
          },
        }));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist state on change (localStorage in offline preview, debounced D1 sync when connected)
  useEffect(() => {
    if (!d1Mode) {
      saveCRMState(state);
      return;
    }
    if (!d1Token || !state.currentUserId) return;
    if (skipNextD1SyncRef.current) {
      skipNextD1SyncRef.current = false;
      return;
    }
    if (d1SyncTimerRef.current) clearTimeout(d1SyncTimerRef.current);
    d1SyncTimerRef.current = setTimeout(() => {
      d1SaveState(d1Token, {
        projects: state.projects,
        contacts: state.contacts,
        tasks: state.tasks,
        notifications: state.notifications,
        settings: state.settings,
      }).catch((err) => {
        console.warn('Cloudflare D1 sync failed:', err);
      });
    }, 350);
    return () => {
      if (d1SyncTimerRef.current) clearTimeout(d1SyncTimerRef.current);
    };
  }, [state, d1Mode, d1Token]);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', Boolean(state.darkMode));
  }, [state.darkMode]);

  // Sync financial privacy blur class on <body>
  useEffect(() => {
    const forceFinancialBlur = Boolean(userPerms && !userPerms.canSeeFinancials);
    document.body.classList.toggle('privacy-blur', Boolean(state.privacyBlur || forceFinancialBlur));
  }, [state.privacyBlur, userPerms]);

  useEffect(() => {
    try {
      localStorage.setItem('lattice_crm_sidebar_collapsed', sidebarCollapsed ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    const id = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 220);
    return () => clearTimeout(id);
  }, [sidebarCollapsed]);

  // Sync print orientation class and dynamic @page rule
  const applyDynamicPrintPageRule = useCallback((orient: ReportOrientation) => {
    document.body.classList.toggle('print-portrait', orient === 'portrait');
    let styleTag = document.getElementById('dynamic-print-page-style') as HTMLStyleElement | null;
    if (!styleTag) {
      styleTag = document.createElement('style');
      styleTag.id = 'dynamic-print-page-style';
      document.head.appendChild(styleTag);
    }
    styleTag.textContent = `@media print { @page { size: A4 ${
      orient === 'portrait' ? 'portrait' : 'landscape'
    }; margin: 12mm; } }`;
  }, []);

  useEffect(() => {
    applyDynamicPrintPageRule(state.reportOrientation || 'portrait');
  }, [state.reportOrientation, applyDynamicPrintPageRule]);

  useEffect(() => {
    const onAfterPrint = () => {
      applyDynamicPrintPageRule(state.reportOrientation || 'portrait');
    };
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, [state.reportOrientation, applyDynamicPrintPageRule]);

  const showToast = useCallback((message: string) => {
    const id = 'toast_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  }, []);

  // Inactivity privacy monitor (2 minutes)
  const unlockInactivityScreen = useCallback(
    (silent = false) => {
      setIsInactivityBlurred((prev) => {
        if (prev && !silent && currentUser) {
          showToast('Workspace screen unblurred');
        }
        return false;
      });
      document.body.classList.remove('inactivity-blur');
    },
    [currentUser, showToast]
  );

  useEffect(() => {
    if (!currentUser) {
      if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
      document.body.classList.remove('inactivity-blur');
      setIsInactivityBlurred(false);
      return;
    }

    const startTimer = () => {
      if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
      inactivityTimerRef.current = setTimeout(() => {
        setIsInactivityBlurred(true);
        document.body.classList.add('inactivity-blur');
      }, INACTIVITY_TIMEOUT_MS);
    };

    const handleActivity = (evt: Event) => {
      if (document.body.classList.contains('inactivity-blur')) {
        if (evt.type === 'keydown' || evt.type === 'click' || evt.type === 'touchstart') {
          unlockInactivityScreen(false);
          startTimer();
        }
        return;
      }
      startTimer();
    };

    startTimer();
    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((evt) => window.addEventListener(evt, handleActivity, { passive: true }));

    return () => {
      if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
      events.forEach((evt) => window.removeEventListener(evt, handleActivity));
    };
  }, [currentUser, unlockInactivityScreen]);

  // Automatically re-blur financial values after 3 minutes of inactivity
  useEffect(() => {
    if (!currentUser || !userPerms?.canSeeFinancials || state.privacyBlur) {
      return;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;

    const startBlurTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        setState((prev) => (prev.privacyBlur ? prev : { ...prev, privacyBlur: true }));
        showToast('Financial values blurred after 3 minutes of inactivity');
      }, FINANCIAL_UNBLUR_TIMEOUT_MS);
    };

    const handleActivity = (evt: Event) => {
      if (
        document.body.classList.contains('inactivity-blur') &&
        evt.type !== 'keydown' &&
        evt.type !== 'click' &&
        evt.type !== 'touchstart'
      ) {
        return;
      }
      startBlurTimer();
    };

    startBlurTimer();
    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((evt) => window.addEventListener(evt, handleActivity, { passive: true }));

    return () => {
      if (timer) clearTimeout(timer);
      events.forEach((evt) => window.removeEventListener(evt, handleActivity));
    };
  }, [state.privacyBlur, currentUser, userPerms?.canSeeFinancials, showToast]);

  // Visible records scoped by role permissions (including projects shared via Team Members)
  const visibleActiveRecords = useMemo(() => {
    return state.projects.filter((r) => {
      if (r.archived) return false;
      return canUserViewRecord(r, currentUser?.name, userPerms?.recordViewScope);
    });
  }, [state.projects, currentUser, userPerms]);

  const visibleAllRecords = useMemo(() => {
    return state.projects.filter((r) =>
      canUserViewRecord(r, currentUser?.name, userPerms?.recordViewScope)
    );
  }, [state.projects, currentUser, userPerms]);

  const visibleTasks = useMemo(() => {
    if (!currentUser || !userPerms) return state.tasks;
    if (userPerms.taskViewScope === 'all') return state.tasks;
    return state.tasks.filter((t) => isTaskAssignedTo(t, currentUser.name));
  }, [state.tasks, currentUser, userPerms]);

  const overdueSupplyItems = useMemo(
    () => visibleActiveRecords.filter(isProjectOverdue),
    [visibleActiveRecords]
  );

  // Handlers
  const handleLogin = async (
    userId: string,
    passcode?: string,
    isInitialClaim?: boolean
  ): Promise<string | void> => {
    if (d1Mode) {
      try {
        const authRes = isInitialClaim
          ? await d1ClaimPasscode(userId, passcode || '')
          : await d1Login(userId, passcode);
        const remote = await d1FetchState(authRes.token);
        const perms = getRolePermissions(remote.settings, authRes.user.role);
        skipNextD1SyncRef.current = true;
        setD1Token(authRes.token);
        setD1HasPasscode(true);
        setAdminSessionVerified(authRes.user.role === 'Admin');
        setSettingsPasscodeInput('');
        setSettingsPasscodeError('');
        setState((prev) => ({
          ...prev,
          currentUserId: authRes.user.id,
          privacyBlur: true,
          projects: remote.projects,
          contacts: remote.contacts,
          tasks: remote.tasks,
          notifications: remote.notifications,
          settings: remote.settings,
        }));
        setActiveTab(getFirstAllowedTab(perms, authRes.user.role));
        setShowWelcomeScreen(true);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to sign in.';
        if ((err as { code?: string })?.code === 'PASSCODE_UNCLAIMED') {
          setD1HasPasscode(false);
        }
        return msg;
      }
    }

    const user = state.settings.users.find((u) => u.id === userId) || state.settings.users[0];
    if (!user) return;
    const perms = getRolePermissions(state.settings, user.role);
    setAdminSessionVerified(user.role === 'Admin');
    setSettingsPasscodeInput('');
    setSettingsPasscodeError('');
    setState((prev) => ({ ...prev, currentUserId: user.id, privacyBlur: true }));
    setActiveTab(getFirstAllowedTab(perms, user.role));
    setShowWelcomeScreen(true);
  };

  const handleLogout = () => {
    if (d1Mode && d1Token) {
      void d1Logout(d1Token);
      setD1Token(null);
    }
    if (d1SyncTimerRef.current) clearTimeout(d1SyncTimerRef.current);
    unlockInactivityScreen(true);
    setAssistantOpen(false);
    setModalOpen(false);
    setNotificationsOpen(false);
    setAdminSessionVerified(false);
    setShowWelcomeScreen(false);
    setSetupWizardModalOpen(false);
    setSettingsPasscodeInput('');
    setSettingsPasscodeError('');
    setState((prev) => ({ ...prev, currentUserId: null, privacyBlur: true }));
  };

  const handleCompleteSetupWizard = async (
    result: SetupWizardResult,
    fromOnboarding: boolean
  ) => {
    const primaryAdmin =
      result.users.find((u) => u.role === 'Admin') || result.users[0];

    const nextSettings: CRMSettings = {
      ...state.settings,
      workspaceName: result.workspaceName,
      workspaceSubtitle: result.workspaceSubtitle,
      setupCompleted: true,
      customLogo: result.customLogo,
      suppliers: result.suppliers,
      users: result.users,
      mapProvider: result.mapProvider,
      mapApiKey: result.mapApiKey,
      mapStyle: result.mapStyle,
      mapCustomUrl: result.mapCustomUrl,
      adminPasscode:
        d1Mode
          ? ''
          : result.adminPasscode && result.adminPasscode.length >= 4
          ? result.adminPasscode
          : state.settings.adminPasscode || '2026',
      rolePolicies: mergeRolePolicies({
        ...state.settings.rolePolicies,
        requirePasscodeForAdmin: result.requirePasscodeForAdmin,
      }),
    };

    if (fromOnboarding) {
      if (d1Mode) {
        if (!d1HasPasscode && !d1UsesEnvPasscode) {
          const authRes = await d1ClaimPasscode(
            primaryAdmin.id,
            result.adminPasscode || ''
          );
          await d1SaveState(authRes.token, {
            projects: state.projects,
            contacts: state.contacts,
            tasks: state.tasks,
            notifications: state.notifications,
            settings: nextSettings,
          });
          skipNextD1SyncRef.current = true;
          setD1Token(authRes.token);
          setD1HasPasscode(true);
          setAdminSessionVerified(true);
          setSetupWizardOnboardingOpen(false);
          setState((prev) => ({
            ...prev,
            darkMode: result.darkMode,
            currentUserId: authRes.user.id,
            privacyBlur: true,
            settings: nextSettings,
          }));
          const perms = getRolePermissions(nextSettings, authRes.user.role);
          setActiveTab(getFirstAllowedTab(perms, authRes.user.role));
          setShowWelcomeScreen(true);
          showToast('Customer setup completed');
          return;
        }
        setSetupWizardOnboardingOpen(false);
        setState((prev) => ({
          ...prev,
          darkMode: result.darkMode,
          settings: nextSettings,
        }));
        showToast('Customer setup saved');
        return;
      }

      const perms = getRolePermissions(nextSettings, primaryAdmin.role);
      setAdminSessionVerified(true);
      setSetupWizardOnboardingOpen(false);
      setState((prev) => ({
        ...prev,
        darkMode: result.darkMode,
        currentUserId: primaryAdmin.id,
        privacyBlur: true,
        settings: nextSettings,
      }));
      setActiveTab(getFirstAllowedTab(perms, primaryAdmin.role));
      setShowWelcomeScreen(true);
      showToast('Customer setup completed');
      return;
    }

    if (d1Mode && d1Token) {
      if (result.adminPasscode && result.adminPasscode.length >= 4 && !d1UsesEnvPasscode) {
        await d1UpdateAdminPasscode(d1Token, result.adminPasscode);
        setD1HasPasscode(true);
      }
      await d1SaveState(d1Token, {
        projects: state.projects,
        contacts: state.contacts,
        tasks: state.tasks,
        notifications: state.notifications,
        settings: nextSettings,
      });
      skipNextD1SyncRef.current = true;
    }

    const activeAdminId =
      currentUser && result.users.some((u) => u.id === currentUser.id)
        ? currentUser.id
        : primaryAdmin.id;

    setSetupWizardModalOpen(false);
    setState((prev) => ({
      ...prev,
      darkMode: result.darkMode,
      currentUserId: activeAdminId,
      settings: nextSettings,
    }));
    showToast('Customer setup updated');
  };

  const handleSwitchTab = (tabId: TabId) => {
    if (tabId === 'settings') {
      if (isMobileOrTablet) {
        showToast('Settings tab is disabled on mobile and tablet devices.');
        setMobileSidebarOpen(false);
        return;
      }
      if (currentUser?.role !== 'Admin') {
        showToast('Admin must log in to access Settings.');
        setMobileSidebarOpen(false);
        return;
      }
    }
    if (!canViewTab(tabId, userPerms, currentUser?.role)) {
      showToast('This section is disabled for your role.');
      setActiveTab(getFirstAllowedTab(userPerms, currentUser?.role));
      setMobileSidebarOpen(false);
      return;
    }
    setActiveTab(tabId);
    setMobileSidebarOpen(false);
  };

  const handleOpenRecord = (id: string | null, type: RecordType) => {
    setModalRecordId(id);
    setModalDefaultType(type);
    setModalOpen(true);
  };

  const handleSaveRecord = (payload: {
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
    lat?: number;
    lng?: number;
    callOffsEnabled: boolean;
    callOffs: ProjectCallOff[];
    notes: string;
    contactIds?: string[];
    teamMembers?: ProjectTeamMember[];
  }) => {
    const existing = payload.id ? state.projects.find((r) => r.id === payload.id) : null;
    const isTeamWrite = existing
      ? getProjectTeamMemberAccess(existing, currentUser?.name) === 'edit'
      : false;
    if (existing) {
      const canEditExisting = canUserEditRecord(existing, currentUser?.name, userPerms?.editScope);
      if (!canEditExisting) {
        showToast('Your role does not allow editing this record.');
        return;
      }
    } else if (!userPerms?.createRecords) {
      showToast('Creating records is disabled for your role.');
      return;
    }

    const canArchiveOrComplete = Boolean(userPerms?.archiveAndCompleteRecords);
    const autoArchive =
      canArchiveOrComplete &&
      ((payload.type === 'lead' && payload.stage === 'Lost') ||
        (payload.type === 'project' && payload.stage === 'Completed'));

    const matchedLoc =
      WC_LOCATIONS.find((l) => payload.location.toLowerCase().includes(l.name.toLowerCase())) ||
      WC_LOCATIONS[0];
    const hasExplicitCoords =
      typeof payload.lat === 'number' &&
      Number.isFinite(payload.lat) &&
      typeof payload.lng === 'number' &&
      Number.isFinite(payload.lng);

    setState((prev) => {
      if (payload.id) {
        return {
          ...prev,
          projects: prev.projects.map((r) => {
            if (r.id !== payload.id) return r;
            const nextRep = userPerms?.reassignConsultant ? payload.rep : r.rep;
            const canManageTeam =
              r.type === 'project' &&
              (r.rep === currentUser?.name || userPerms?.editScope === 'all');
            const canEditCallOffsHere = Boolean(userPerms?.editCallOffs) || isTeamWrite;
            return {
              ...r,
              ...payload,
              value: userPerms?.canSeeFinancials ? payload.value : r.value,
              lat: hasExplicitCoords ? payload.lat! : r.lat,
              lng: hasExplicitCoords ? payload.lng! : r.lng,
              rep: nextRep,
              callOffsEnabled: canEditCallOffsHere ? payload.callOffsEnabled : r.callOffsEnabled,
              callOffs: canEditCallOffsHere ? payload.callOffs : r.callOffs,
              teamMembers:
                r.type === 'project'
                  ? canManageTeam
                    ? normalizeProjectTeamMembers(payload.teamMembers, nextRep)
                    : normalizeProjectTeamMembers(r.teamMembers, nextRep)
                  : [],
              archived: autoArchive ? true : r.archived,
            };
          }),
        };
      }
      const createdRep = userPerms?.reassignConsultant
        ? payload.rep
        : currentUser?.name || payload.rep;
      const newRec: CRMRecord = {
        id: 'rec_' + Date.now(),
        ref: payload.ref,
        type: payload.type,
        stage: payload.stage,
        name: payload.name,
        client: payload.client,
        value: payload.value,
        probability: payload.probability,
        targetDate: payload.targetDate,
        supplier: payload.supplier,
        rep: createdRep,
        location: payload.location,
        callOffsEnabled: userPerms?.editCallOffs ? payload.callOffsEnabled : false,
        callOffs: userPerms?.editCallOffs ? payload.callOffs : [],
        notes: payload.notes,
        contactIds: Array.isArray(payload.contactIds) ? payload.contactIds : [],
        teamMembers:
          payload.type === 'project'
            ? normalizeProjectTeamMembers(payload.teamMembers, createdRep)
            : [],
        lat: hasExplicitCoords
          ? Number(payload.lat!.toFixed(5))
          : Number((matchedLoc.lat + (Math.random() - 0.5) * 0.01).toFixed(5)),
        lng: hasExplicitCoords
          ? Number(payload.lng!.toFixed(5))
          : Number((matchedLoc.lng + (Math.random() - 0.5) * 0.01).toFixed(5)),
        archived: autoArchive,
      };
      return {
        ...prev,
        projects: [newRec, ...prev.projects],
      };
    });

    setModalOpen(false);
    showToast(payload.id ? `Updated ${payload.ref}` : `Created ${payload.ref}`);
  };

  const handleConvertLead = (id: string) => {
    if (!userPerms?.convertLeadToProject) {
      showToast('Lead conversion is disabled for your role.');
      return;
    }
    let convertedRef = '';
    setState((prev) => {
      const maxNum = prev.projects.reduce((max, r) => {
        const m = String(r.ref || '').match(/^PRJ-(\d+)$/);
        return m ? Math.max(max, parseInt(m[1], 10)) : max;
      }, 2000);
      return {
        ...prev,
        projects: prev.projects.map((r) => {
          if (r.id !== id) return r;
          const nextRef = String(r.ref || '').startsWith('PRJ-') ? r.ref : `PRJ-${maxNum + 1}`;
          convertedRef = nextRef;
          return {
            ...r,
            type: 'project',
            stage: 'WIP',
            probability: 100,
            archived: false,
            ref: nextRef,
          };
        }),
      };
    });
    setModalOpen(false);
    showToast(`${convertedRef || 'Lead'} converted to active WIP Project`);
  };

  const handleCompleteProject = (id: string) => {
    if (!userPerms?.archiveAndCompleteRecords) {
      showToast('Completing & archiving projects is disabled for your role.');
      return;
    }
    const target = state.projects.find((r) => r.id === id);
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((r) =>
        r.id === id ? { ...r, stage: 'Completed', probability: 100, archived: true } : r
      ),
    }));
    setModalOpen(false);
    if (target) showToast(`${target.ref} marked Completed & moved to Archive`);
  };

  const handleToggleArchive = (id: string) => {
    if (!userPerms?.archiveAndCompleteRecords) {
      showToast('Archiving is disabled for your role.');
      return;
    }
    const target = state.projects.find((r) => r.id === id);
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((r) => (r.id === id ? { ...r, archived: !r.archived } : r)),
    }));
    setModalOpen(false);
    if (target) {
      showToast(target.archived ? `${target.ref} restored from archive` : `${target.ref} archived`);
    }
  };

  const handleRestoreRecord = (id: string) => {
    if (!userPerms?.archiveAndCompleteRecords) {
      showToast('Restoring archived records is disabled for your role.');
      return;
    }
    const target = state.projects.find((r) => r.id === id);
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((r) => {
        if (r.id !== id) return r;
        const st = formatStageDisplay(r.stage);
        let nextStage = r.stage;
        if (r.type === 'project' && st === 'Completed') nextStage = 'Supplied';
        else if (r.type === 'lead' && st === 'Lost') nextStage = 'Negotiating';
        return {
          ...r,
          archived: false,
          stage: nextStage,
          probability: getStageProbability(nextStage),
        };
      }),
    }));
    if (target) showToast(`${target.ref} restored`);
  };

  const handleUpdateCoordinates = useCallback(
    (id: string, lat: number, lng: number, ref: string) => {
      if (!userPerms?.editMapPins) {
        showToast('Repositioning map pins is disabled for your role.');
        return;
      }
      setState((prev) => ({
        ...prev,
        projects: prev.projects.map((r) => (r.id === id ? { ...r, lat, lng } : r)),
      }));
      showToast(`Updated pin coordinates for ${ref}`);
    },
    [showToast, userPerms]
  );

  // Tasks
  const handleAddQuickTask = (text: string, dueDate: string) => {
    if (!userPerms?.createAndEditTasks) {
      showToast('Creating tasks is disabled for your role.');
      return;
    }
    const defaultDue = new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0];
    setState((prev) => ({
      ...prev,
      tasks: [
        {
          id: 't_' + Date.now(),
          text,
          dueDate: dueDate || defaultDue,
          assignee: currentUser?.name || 'Administrator',
          assignees: [currentUser?.name || 'Administrator'],
          priority: 'Normal',
          source: 'Manual',
          done: false,
        },
        ...prev.tasks,
      ],
    }));
    showToast('Task added');
  };

  const handleAddDetailedTask = (task: {
    text: string;
    dueDate: string;
    assignee: string;
    assignees?: string[];
    priority: TaskPriority;
  }) => {
    if (!userPerms?.createAndEditTasks) {
      showToast('Creating tasks is disabled for your role.');
      return;
    }
    const finalAssignees = userPerms.assignTasksToTeam
      ? normalizeTaskAssignees(task.assignees, task.assignee, currentUser?.name)
      : [currentUser?.name || task.assignee];
    const finalAssignee = finalAssignees.join(', ');
    setState((prev) => ({
      ...prev,
      tasks: [
        {
          id: 't_' + Date.now(),
          text: task.text,
          dueDate: task.dueDate,
          assignee: finalAssignee,
          assignees: finalAssignees,
          priority: task.priority,
          source: 'Manual',
          done: false,
        },
        ...prev.tasks,
      ],
    }));
    showToast(`Task assigned to ${finalAssignee}`);
  };

  const handleToggleTaskDone = (id: string) => {
    if (!userPerms?.createAndEditTasks) {
      showToast('Updating tasks is disabled for your role.');
      return;
    }
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    }));
  };

  const handleUpdateTaskDueDate = (id: string, dueDate: string) => {
    if (!userPerms?.createAndEditTasks) {
      showToast('Editing tasks is disabled for your role.');
      return;
    }
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, dueDate } : t)),
    }));
    showToast('Task due date updated');
  };

  const handleDeleteTask = (id: string) => {
    if (!userPerms?.deleteTasks) {
      showToast('Task deletion is disabled for your role.');
      return;
    }
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
    }));
    showToast('Task deleted');
  };

  const handleGenerateAssistantTasks = (): number => {
    if (!userPerms?.createAndEditTasks || userPerms.assistantLevel === 'none') {
      showToast('Auto-creating follow-up tasks is disabled for your role.');
      return 0;
    }
    const overdue = overdueSupplyItems.slice(0, 2);
    const hotLeads = visibleActiveRecords
      .filter((r) => r.type === 'lead' && formatStageDisplay(r.stage) === 'Negotiating')
      .slice(0, 2);

    const candidates = [...overdue, ...hotLeads];
    const existingTexts = new Set(state.tasks.filter((t) => !t.done).map((t) => t.text));
    const toAdd = candidates
      .map((r, idx) => ({
        id: 't_asst_' + Date.now() + '_' + idx,
        text: `[${r.ref}] Follow up on ${r.name} (${r.client})`,
        dueDate: getTodayISODate(),
        assignee:
          userPerms.assignTasksToTeam && userPerms.recordViewScope === 'all'
            ? r.rep
            : currentUser?.name || r.rep,
        priority: 'High' as TaskPriority,
        source: 'Assistant',
        done: false,
      }))
      .filter((t) => !existingTexts.has(t.text));

    if (toAdd.length > 0) {
      setState((prev) => ({ ...prev, tasks: [...toAdd, ...prev.tasks] }));
      showToast(`Created ${toAdd.length} follow-up task(s)`);
    } else {
      showToast('Priority follow-up tasks already exist');
    }
    return toAdd.length;
  };

  // Contacts
  const handleAddContact = (contact: Omit<CRMContact, 'id'>, linkedProjectIds?: string[]) => {
    if (!userPerms?.manageContacts) {
      showToast('Adding contacts is disabled for your role.');
      return;
    }
    const newId = 'cnt_' + Date.now();
    const projectSet = new Set(Array.isArray(linkedProjectIds) ? linkedProjectIds : []);
    setState((prev) => ({
      ...prev,
      contacts: [{ id: newId, ...contact }, ...prev.contacts],
      projects:
        projectSet.size > 0
          ? prev.projects.map((r) => {
              if (r.type !== 'project' || !projectSet.has(r.id)) return r;
              const existing = Array.isArray(r.contactIds) ? r.contactIds : [];
              return existing.includes(newId) ? r : { ...r, contactIds: [...existing, newId] };
            })
          : prev.projects,
    }));
    showToast('Contact added');
  };

  const handleUpdateContact = (updated: CRMContact, linkedProjectIds?: string[]) => {
    if (!userPerms?.manageContacts) {
      showToast('Editing contacts is disabled for your role.');
      return;
    }
    const hasProjectSync = Array.isArray(linkedProjectIds);
    const projectSet = new Set(hasProjectSync ? linkedProjectIds : []);
    setState((prev) => ({
      ...prev,
      contacts: prev.contacts.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)),
      projects: hasProjectSync
        ? prev.projects.map((r) => {
            // Only projects are logged/managed from a contact; keep lead connections untouched
            if (r.type !== 'project') return r;
            if (!canUserViewRecord(r, currentUser?.name, userPerms.recordViewScope)) return r;
            const existing = Array.isArray(r.contactIds) ? r.contactIds : [];
            const shouldLink = projectSet.has(r.id);
            const currentlyLinked = existing.includes(updated.id);
            if (shouldLink && !currentlyLinked) {
              return { ...r, contactIds: [...existing, updated.id] };
            }
            if (!shouldLink && currentlyLinked) {
              return { ...r, contactIds: existing.filter((id) => id !== updated.id) };
            }
            return r;
          })
        : prev.projects,
    }));
    showToast(`Updated contact: ${updated.name}`);
  };

  const handleDeleteContact = (id: string) => {
    if (!userPerms?.deleteContacts) {
      showToast('Deleting contacts is disabled for your role.');
      return;
    }
    setState((prev) => ({
      ...prev,
      contacts: prev.contacts.filter((c) => c.id !== id),
      projects: prev.projects.map((r) =>
        Array.isArray(r.contactIds) && r.contactIds.includes(id)
          ? { ...r, contactIds: r.contactIds.filter((cid) => cid !== id) }
          : r
      ),
    }));
    showToast('Contact removed');
  };

  // Settings & Role Matrix
  const handleAddUser = (user: Omit<CRMUser, 'id'>) => {
    if (!userPerms?.manageSettingsAndUsers) return;
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        users: [...prev.settings.users, { id: 'u_' + Date.now(), ...user }],
      },
    }));
    showToast(`Added ${user.name}`);
  };

  const handleUpdateUserField = (userId: string, field: 'name' | 'position', value: string) => {
    if (!userPerms?.manageSettingsAndUsers) return;
    setState((prev) => {
      const target = prev.settings.users.find((u) => u.id === userId);
      if (!target) return prev;
      const oldName = target.name;
      const updatedUsers = prev.settings.users.map((u) =>
        u.id === userId ? { ...u, [field]: value } : u
      );
      return {
        ...prev,
        projects:
          field === 'name'
            ? prev.projects.map((r) => {
                const nextRep = r.rep === oldName ? value : r.rep;
                const nextTeam = Array.isArray(r.teamMembers)
                  ? r.teamMembers.map((tm) =>
                      tm.name === oldName ? { ...tm, name: value } : tm
                    )
                  : r.teamMembers;
                return nextRep !== r.rep || nextTeam !== r.teamMembers
                  ? { ...r, rep: nextRep, teamMembers: nextTeam }
                  : r;
              })
            : prev.projects,
        contacts:
          field === 'name'
            ? prev.contacts.map((c) =>
                Array.isArray(c.salesReps) && c.salesReps.includes(oldName)
                  ? { ...c, salesReps: c.salesReps.map((s) => (s === oldName ? value : s)) }
                  : c
              )
            : prev.contacts,
        tasks:
          field === 'name'
            ? prev.tasks.map((t) => {
                const list = getTaskAssignees(t);
                if (!list.includes(oldName)) return t;
                const renamed = list.map((a) => (a === oldName ? value : a));
                return { ...t, assignee: renamed.join(', '), assignees: renamed };
              })
            : prev.tasks,
        settings: { ...prev.settings, users: updatedUsers },
      };
    });
    showToast('Updated team member profile');
  };

  const handleChangeUserRole = (userId: string, role: UserRole) => {
    if (!userPerms?.manageSettingsAndUsers) return;
    const target = state.settings.users.find((u) => u.id === userId);
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        users: prev.settings.users.map((u) => (u.id === userId ? { ...u, role } : u)),
      },
    }));
    if (target) showToast(`Updated ${target.name}'s role to ${role}`);
  };

  const handleRemoveUser = (userId: string) => {
    if (!userPerms?.manageSettingsAndUsers || userId === state.currentUserId) return;
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        users: prev.settings.users.filter((u) => u.id !== userId),
      },
    }));
    showToast('Team member removed');
  };

  const handleUpdateRolePermission = <K extends keyof RolePermissionProfile>(
    role: UserRole,
    key: K,
    value: RolePermissionProfile[K]
  ) => {
    if (!userPerms?.manageSettingsAndUsers || currentUser?.role !== 'Admin') {
      showToast('Editing role permissions is restricted to Admins.');
      return;
    }
    if (key === 'viewSettings' || key === 'manageSettingsAndUsers') {
      return;
    }
    setState((prev) => {
      const merged = mergeRolePolicies(prev.settings.rolePolicies);
      const nextPolicies = mergeRolePolicies({
        ...merged,
        permissions: {
          ...merged.permissions,
          [role]: {
            ...merged.permissions[role],
            [key]: value,
          },
        },
      });
      return {
        ...prev,
        settings: {
          ...prev.settings,
          rolePolicies: nextPolicies,
        },
      };
    });
    showToast(`Updated ${role} permission`);
  };

  const handleResetRolePermissions = () => {
    if (!userPerms?.manageSettingsAndUsers) return;
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        rolePolicies: {
          ...mergeRolePolicies(prev.settings.rolePolicies),
          permissions: cloneDefaultRolePermissions(),
        },
      },
    }));
    showToast('Restored default permissions for all roles');
  };

  const handleSaveMapSettings = (
    patch: Partial<Pick<CRMSettings, 'mapProvider' | 'mapApiKey' | 'mapStyle' | 'mapCustomUrl'>>,
    openMapAfter: boolean
  ) => {
    if (!userPerms?.manageSettingsAndUsers) return;
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
    showToast('Map tile provider settings applied');
    if (openMapAfter) handleSwitchTab('map');
  };

  const isEmbeddedFrame = () => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  };

  const handlePrintHTML = (html: string, orientation: ReportOrientation) => {
    flushSync(() => {
      applyDynamicPrintPageRule(orientation);
      setPrintHtml(html);
      setPrintPreviewOrientation(orientation);
      setPrintPreviewOpen(true);
    });
    if (!isEmbeddedFrame() && (userPerms?.printReports || userPerms?.printProjectPdfs)) {
      window.print();
    }
  };

  const handleTriggerBrowserPrint = () => {
    if (!userPerms?.printReports && !userPerms?.printProjectPdfs) {
      showToast('Browser printing is disabled for your role.');
      return;
    }
    flushSync(() => {
      applyDynamicPrintPageRule(printPreviewOrientation);
    });
    window.print();
    if (isEmbeddedFrame()) {
      showToast(
        'Preview frame blocks browser print dialogs — use Download Printable HTML or open in a new tab.'
      );
    }
  };

  // Assistant quick action from Dashboard
  const handleAssistantQuickAction = (
    action: 'follow_ups' | 'overdue' | 'create_tasks' | 'reports'
  ) => {
    if (action === 'follow_ups') {
      if (userPerms?.assistantLevel === 'none') return;
      setAssistantInitialPrompt('Priority closing negotiations');
      setAssistantOpen(true);
    } else if (action === 'overdue') {
      if (userPerms?.assistantLevel === 'none') return;
      setAssistantInitialPrompt('Overdue WIP call-offs');
      setAssistantOpen(true);
    } else if (action === 'create_tasks') {
      handleGenerateAssistantTasks();
      if (userPerms?.viewTasks) handleSwitchTab('tasks');
    } else if (action === 'reports') {
      handleSwitchTab('reports');
    }
  };

  if (!currentUser || !userPerms) {
    if (setupWizardOnboardingOpen && (!d1Mode || (!d1HasPasscode && !d1UsesEnvPasscode))) {
      return (
        <div className={`crm-sharp ${state.darkMode ? 'dark' : ''}`}>
          <SetupWizard
            mode="onboarding"
            settings={state.settings}
            darkMode={Boolean(state.darkMode)}
            isCloudD1={d1Mode}
            hasAdminPasscode={d1HasPasscode}
            usesEnvPasscode={d1UsesEnvPasscode}
            onComplete={(res) => handleCompleteSetupWizard(res, true)}
            onImportBackupRaw={
              !d1Mode
                ? async (rawJson) => {
                    const parsed = parseBackupState(rawJson, state, null);
                    if (!parsed.ok) return { ok: false, error: parsed.error };
                    setSetupWizardOnboardingOpen(false);
                    setState({
                      ...parsed.state,
                      currentUserId: null,
                    });
                    showToast(
                      `Backup imported (${parsed.summary.recordsCount} records, ${parsed.summary.contactsCount} contacts, ${parsed.summary.tasksCount} tasks)`
                    );
                    return { ok: true };
                  }
                : undefined
            }
            onSkipOrClose={() => {
              setSetupWizardOnboardingOpen(false);
              setState((prev) => ({
                ...prev,
                settings: { ...prev.settings, setupCompleted: true },
              }));
            }}
          />
        </div>
      );
    }

    return (
      <div className="crm-sharp">
        <LoginScreen
          users={state.settings.users}
          workspaceName={state.settings.workspaceName}
          workspaceSubtitle={state.settings.workspaceSubtitle}
          requirePasscodeForAdmin={Boolean(
            (state.settings.rolePolicies || DEFAULT_ROLE_POLICIES).requirePasscodeForAdmin
          )}
          adminPasscode={state.settings.adminPasscode}
          customLogo={state.settings.customLogo}
          isCloudD1={d1Mode}
          hasAdminPasscode={d1HasPasscode}
          usesEnvPasscode={d1UsesEnvPasscode}
          d1ConfigError={d1ConfigError}
          showSetupWizardButton={
            !d1Mode &&
            state.projects.length === 0 &&
            state.contacts.length === 0 &&
            state.tasks.length === 0
          }
          onOpenSetupWizard={() => setSetupWizardOnboardingOpen(true)}
          onLogin={handleLogin}
        />
      </div>
    );
  }

  const canSeeFinancials = userPerms.canSeeFinancials;
  const unreadNotifCount =
    overdueSupplyItems.length + state.notifications.filter((n) => !n.read).length;

  const leadCount = visibleActiveRecords.filter((r) => r.type === 'lead').length;
  const projectCount = visibleActiveRecords.filter((r) => r.type === 'project').length;
  const openTasksCount = visibleTasks.filter((t) => !t.done).length;
  const urgentTasksCount = visibleTasks.filter(
    (t) => !t.done && (t.priority === 'Urgent' || t.priority === 'High')
  ).length;
  const archiveCount = visibleAllRecords.filter((r) => r.archived).length;

  if (showWelcomeScreen) {
    const defaultTab = getFirstAllowedTab(userPerms, currentUser.role);
    return (
      <div className="crm-sharp">
        <WelcomeScreen
          currentUser={currentUser}
          perms={userPerms}
          workspaceName={state.settings.workspaceName}
          customLogo={state.settings.customLogo}
          darkMode={Boolean(state.darkMode)}
          isMobileOrTablet={isMobileOrTablet}
          leadCount={leadCount}
          projectCount={projectCount}
          overdueCount={overdueSupplyItems.length}
          openTasksCount={openTasksCount}
          urgentTasksCount={urgentTasksCount}
          contactsCount={state.contacts.length}
          defaultTab={defaultTab}
          onToggleTheme={() => setState((prev) => ({ ...prev, darkMode: !prev.darkMode }))}
          onSwitchTab={(tabId) => handleSwitchTab(tabId)}
          onOpenNewRecord={(type) => handleOpenRecord(null, type)}
          onOpenAssistant={(prompt) => {
            if (userPerms.assistantLevel === 'none') return;
            setAssistantInitialPrompt(prompt || null);
            setAssistantOpen(true);
          }}
          onContinue={() => setShowWelcomeScreen(false)}
          onLogout={handleLogout}
        />

        {isInactivityBlurred && (
          <div
            id="inactivity-overlay"
            onClick={() => unlockInactivityScreen(false)}
            className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
          >
            <div className="max-w-sm w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-6 text-center space-y-3">
              <div className="w-11 h-11 mx-auto bg-indigo-600 text-white flex items-center justify-center">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Screen Privacy Active
              </div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Workspace Blurred Due to Inactivity
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Automatically locked after 2 minutes of inactivity to protect commercial pipeline
                data.
              </p>
              <button
                type="button"
                onClick={() => unlockInactivityScreen(false)}
                className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Click or Press Key to Unlock
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const modalRecord = modalRecordId
    ? state.projects.find((r) => r.id === modalRecordId) || null
    : null;

  return (
    <div className="crm-sharp h-dvh lg:h-auto lg:min-h-screen flex flex-col overflow-hidden lg:overflow-visible bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* ==================== TOP NAVBAR ==================== */}
      <header
        id="app-header"
        className="shrink-0 sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800"
      >
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              className="lg:hidden p-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3">
              {state.settings.customLogo && (
                <div>
                  <img
                    src={state.settings.customLogo}
                    alt="Logo"
                    style={{ maxHeight: '40px', width: 'auto' }}
                    className="object-contain"
                  />
                </div>
              )}
              <div className="font-black text-lg sm:text-xl tracking-tight text-slate-900 dark:text-white leading-tight whitespace-nowrap">
                {state.settings.workspaceName || 'Contract CRM'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={!canSeeFinancials}
              onClick={() => {
                if (!canSeeFinancials) return;
                setState((prev) => {
                  const next = !prev.privacyBlur;
                  showToast(
                    next
                      ? 'Financial values blurred'
                      : 'Financial values visible (blurs after 3 min inactivity)'
                  );
                  return { ...prev, privacyBlur: next };
                });
              }}
              className={`hidden lg:inline-flex p-2.5 border transition-colors cursor-pointer ${
                !canSeeFinancials
                  ? 'border-slate-200 dark:border-slate-700 text-slate-400 opacity-40 cursor-not-allowed'
                  : state.privacyBlur
                  ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/80 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title={
                !canSeeFinancials
                  ? 'Financial figures are hidden for your role'
                  : state.privacyBlur
                  ? 'Show Financial Values'
                  : 'Blur Financial Values'
              }
            >
              {!canSeeFinancials || state.privacyBlur ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>

            <div className="relative hidden lg:block">
              <button
                type="button"
                onClick={() => setNotificationsOpen((v) => !v)}
                className="p-2.5 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors relative cursor-pointer"
                title="Alerts & Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-rose-600 text-white text-[10px] font-black flex items-center justify-center">
                    {unreadNotifCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div
                  id="notification-popover"
                  className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl z-50 overflow-hidden"
                >
                  <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider">
                      Alerts &amp; Supply Notifications
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          notifications: prev.notifications.map((n) => ({ ...n, read: true })),
                        }))
                      }
                      className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {overdueSupplyItems.length > 0 ? (
                      overdueSupplyItems.slice(0, 5).map((r) => (
                        <div
                          key={r.id}
                          onClick={() => {
                            handleOpenRecord(r.id, 'project');
                            setNotificationsOpen(false);
                          }}
                          className="p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                        >
                          <div className="font-bold text-rose-600">
                            Overdue WIP Supply: {r.ref}
                          </div>
                          <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                            {r.name} ({r.targetDate})
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-4 text-center text-slate-400">
                        All clear — no pending alerts.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {userPerms.assistantLevel !== 'none' && (
              <button
                type="button"
                onClick={() => {
                  setAssistantInitialPrompt(null);
                  setAssistantOpen(true);
                }}
                className="hidden lg:flex p-2.5 border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors items-center gap-1.5 cursor-pointer"
                title="Open Local CRM Assistant"
              >
                <Sparkles className="w-4 h-4" />
                <span className="hidden sm:inline text-xs font-bold">Assistant</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setState((prev) => ({ ...prev, darkMode: !prev.darkMode }))}
              className="hidden lg:inline-flex p-2.5 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title={state.darkMode ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            >
              {state.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {canAccessSettings && (
              <button
                type="button"
                onClick={() => handleSwitchTab('settings')}
                className="hidden lg:inline-flex p-2.5 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Workspace Settings"
              >
                <Settings className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ==================== MAIN APP SHELL ==================== */}
      <div
        id="app-shell"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain lg:overflow-visible w-full max-w-[1600px] mx-auto flex lg:min-h-[calc(100vh-4rem)]"
      >
        {mobileSidebarOpen && (
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] lg:hidden no-print"
            aria-hidden="true"
          />
        )}

        <aside
          id="app-sidebar"
          className={`${
            mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          } lg:translate-x-0 flex flex-col justify-between w-72 ${
            sidebarCollapsed ? 'lg:w-[72px] lg:px-2.5 lg:py-4' : 'lg:w-64 lg:p-4'
          } shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 fixed inset-y-0 left-0 z-50 lg:sticky lg:top-16 h-screen lg:h-[calc(100vh-4rem)] overflow-y-auto lg:overflow-hidden lg:z-20 transition-all duration-200 ease-out shadow-2xl lg:shadow-none`}
        >
          <div className="space-y-4">
            <div className="flex lg:hidden items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                Navigation &amp; Tools
              </span>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="p-1.5 border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title="Close Menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div
              className={`hidden lg:flex items-center ${
                sidebarCollapsed ? 'justify-center' : 'justify-between'
              } pb-2.5 border-b border-slate-200 dark:border-slate-800`}
            >
              {!sidebarCollapsed && (
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Navigation
                </span>
              )}
              <button
                type="button"
                onClick={() => setSidebarCollapsed((v) => !v)}
                className="p-1.5 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title={sidebarCollapsed ? 'Show sidebar labels' : 'Hide sidebar labels (icons only)'}
                aria-label={sidebarCollapsed ? 'Expand sidebar navigation' : 'Collapse sidebar navigation'}
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
            </div>
            <nav className="space-y-1 overflow-hidden">
            {userPerms.viewDashboard && (
              <button
                type="button"
                onClick={() => handleSwitchTab('dashboard')}
                title={sidebarCollapsed ? 'Dashboard' : undefined}
                aria-label="Dashboard"
                className={`w-full flex items-center gap-3 px-3.5 ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } py-2.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'dashboard'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Dashboard</span>
              </button>
            )}

            {userPerms.viewLeads && (
              <button
                type="button"
                onClick={() => handleSwitchTab('leads')}
                title={sidebarCollapsed ? `Leads (${leadCount})` : undefined}
                aria-label={`Leads (${leadCount})`}
                className={`w-full flex items-center justify-between px-3.5 ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } py-2.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'leads'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Target className="w-4 h-4 shrink-0" />
                  <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Leads</span>
                </span>
                <span
                  className={`${
                    sidebarCollapsed ? 'lg:hidden' : ''
                  } px-2 py-0.5 text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono`}
                >
                  {leadCount}
                </span>
              </button>
            )}

            {userPerms.viewProjects && (
              <button
                type="button"
                onClick={() => handleSwitchTab('projects')}
                title={sidebarCollapsed ? `Projects (${projectCount})` : undefined}
                aria-label={`Projects (${projectCount})`}
                className={`w-full flex items-center justify-between px-3.5 ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } py-2.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'projects'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Briefcase className="w-4 h-4 shrink-0" />
                  <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Projects</span>
                </span>
                <span
                  className={`${
                    sidebarCollapsed ? 'lg:hidden' : ''
                  } px-2 py-0.5 text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono`}
                >
                  {projectCount}
                </span>
              </button>
            )}

            {userPerms.viewTasks && (
              <button
                type="button"
                onClick={() => handleSwitchTab('tasks')}
                title={sidebarCollapsed ? `Tasks (${openTasksCount})` : undefined}
                aria-label={`Tasks (${openTasksCount})`}
                className={`w-full flex items-center justify-between px-3.5 ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } py-2.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'tasks'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-3">
                  <CheckSquare className="w-4 h-4 shrink-0" />
                  <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Tasks</span>
                </span>
                <span
                  className={`${
                    sidebarCollapsed ? 'lg:hidden' : ''
                  } px-2 py-0.5 text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono`}
                >
                  {openTasksCount}
                </span>
              </button>
            )}

            {userPerms.viewMap && (
              <button
                type="button"
                onClick={() => handleSwitchTab('map')}
                title={sidebarCollapsed ? 'Map' : undefined}
                aria-label="Map"
                className={`w-full flex items-center gap-3 px-3.5 ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } py-2.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'map'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <MapPin className="w-4 h-4 shrink-0" />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Map</span>
              </button>
            )}

            {userPerms.viewContacts && (
              <button
                type="button"
                onClick={() => handleSwitchTab('contacts')}
                title={sidebarCollapsed ? 'Contacts' : undefined}
                aria-label="Contacts"
                className={`w-full flex items-center gap-3 px-3.5 ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } py-2.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'contacts'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Contacts</span>
              </button>
            )}

            {userPerms.viewReports && (
              <button
                type="button"
                onClick={() => handleSwitchTab('reports')}
                title={sidebarCollapsed ? 'Reports' : undefined}
                aria-label="Reports"
                className={`w-full flex items-center gap-3 px-3.5 ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } py-2.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'reports'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Reports</span>
              </button>
            )}

            {userPerms.viewArchive && (
              <button
                type="button"
                onClick={() => handleSwitchTab('archive')}
                title={sidebarCollapsed ? `Archive (${archiveCount})` : undefined}
                aria-label={`Archive (${archiveCount})`}
                className={`w-full flex items-center justify-between px-3.5 ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } py-2.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'archive'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Archive className="w-4 h-4 shrink-0" />
                  <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Archive</span>
                </span>
                <span
                  className={`${
                    sidebarCollapsed ? 'lg:hidden' : ''
                  } px-2 py-0.5 text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono`}
                >
                  {archiveCount}
                </span>
              </button>
            )}

            {canAccessSettings && (
              <button
                type="button"
                onClick={() => handleSwitchTab('settings')}
                title={sidebarCollapsed ? 'Settings' : undefined}
                aria-label="Settings"
                className={`hidden lg:flex w-full items-center gap-3 px-3.5 ${
                  sidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                } py-2.5 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'settings'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Sliders className="w-4 h-4 shrink-0" />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Settings</span>
              </button>
            )}
          </nav>

          </div>

          {/* Active User Card */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            {sidebarCollapsed && (
              <div
                title={`${currentUser.name} (${currentUser.role})`}
                className="hidden lg:flex w-9 h-9 mx-auto items-center justify-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-black text-indigo-600 dark:text-indigo-400"
              >
                {currentUser.name
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase() || '')
                  .join('') || 'U'}
              </div>
            )}
            <div
              className={`${
                sidebarCollapsed ? 'lg:hidden' : ''
              } p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80`}
            >
              <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                {currentUser.name}
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                {currentUser.role}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {currentUser.position || ''}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title={sidebarCollapsed ? 'Switch User / Sign Out' : undefined}
              aria-label="Switch User / Sign Out"
              className={`w-full py-2 px-3 ${
                sidebarCollapsed ? 'lg:px-0' : ''
              } border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 dark:hover:bg-rose-950/40 transition-colors flex items-center justify-center gap-2 cursor-pointer`}
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Switch User / Sign Out</span>
            </button>
          </div>
        </aside>

        <main
          className={
            activeTab === 'map'
              ? 'flex-1 p-3 sm:p-5 lg:p-6 min-w-0 flex flex-col h-full lg:h-[calc(100dvh-4rem)] min-h-0'
              : 'flex-1 p-4 sm:p-6 lg:p-8 pb-6 lg:pb-8 min-w-0'
          }
        >
          {activeTab === 'dashboard' && userPerms.viewDashboard && (
            <DashboardView
              currentUser={currentUser}
              perms={userPerms}
              workspaceSubtitle={state.settings.workspaceSubtitle}
              visibleActiveRecords={visibleActiveRecords}
              visibleAllRecords={visibleAllRecords}
              visibleTasks={visibleTasks}
              onSwitchTab={handleSwitchTab}
              onOpenNewProject={() => handleOpenRecord(null, 'project')}
              onAssistantQuickAction={handleAssistantQuickAction}
              onAddQuickTask={handleAddQuickTask}
              onToggleTaskDone={handleToggleTaskDone}
              onDeleteTask={handleDeleteTask}
            />
          )}

          {activeTab === 'leads' && userPerms.viewLeads && (
            <PipelineView
              mode="lead"
              currentUser={currentUser}
              perms={userPerms}
              users={state.settings.users}
              suppliers={state.settings.suppliers}
              visibleActiveRecords={visibleActiveRecords}
              onOpenRecord={handleOpenRecord}
            />
          )}

          {activeTab === 'projects' && userPerms.viewProjects && (
            <PipelineView
              mode="project"
              currentUser={currentUser}
              perms={userPerms}
              users={state.settings.users}
              suppliers={state.settings.suppliers}
              visibleActiveRecords={visibleActiveRecords}
              onOpenRecord={handleOpenRecord}
            />
          )}

          {activeTab === 'tasks' && userPerms.viewTasks && (
            <TasksView
              currentUser={currentUser}
              perms={userPerms}
              users={state.settings.users}
              visibleTasks={visibleTasks}
              onAddTask={handleAddDetailedTask}
              onToggleTaskDone={handleToggleTaskDone}
              onUpdateTaskDueDate={handleUpdateTaskDueDate}
              onDeleteTask={handleDeleteTask}
              onGenerateAssistantTasks={handleGenerateAssistantTasks}
            />
          )}

          {userPerms.viewMap && (
            <div className={activeTab === 'map' ? 'flex-1 min-h-0 flex flex-col' : 'hidden'}>
              <SiteMapView
                active={activeTab === 'map'}
                currentUser={currentUser}
                perms={userPerms}
                settings={state.settings}
                visibleActiveRecords={visibleActiveRecords}
                onUpdateCoordinates={handleUpdateCoordinates}
                onOpenRecord={handleOpenRecord}
                onSwitchTab={handleSwitchTab}
              />
            </div>
          )}

          {activeTab === 'contacts' && userPerms.viewContacts && (
            <ContactsView
              perms={userPerms}
              contacts={state.contacts}
              users={state.settings.users}
              records={visibleAllRecords}
              onAddContact={handleAddContact}
              onUpdateContact={handleUpdateContact}
              onDeleteContact={handleDeleteContact}
              onOpenRecord={handleOpenRecord}
            />
          )}

          {activeTab === 'reports' && userPerms.viewReports && (
            <ReportsView
              currentUser={currentUser}
              perms={userPerms}
              settings={state.settings}
              reportOrientation={state.reportOrientation || 'portrait'}
              visibleAllRecords={visibleAllRecords}
              visibleTasks={visibleTasks}
              onChangeOrientation={(orient) =>
                setState((prev) => ({ ...prev, reportOrientation: orient }))
              }
              onPrintHTML={handlePrintHTML}
              onToast={showToast}
            />
          )}

          {activeTab === 'archive' && userPerms.viewArchive && (
            <ArchiveView
              perms={userPerms}
              visibleAllRecords={visibleAllRecords}
              onRestoreRecord={handleRestoreRecord}
            />
          )}

          {activeTab === 'settings' &&
            canAccessSettings &&
            (!adminSessionVerified ? (
              <section className="max-w-md mx-auto my-12 p-6 sm:p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-black text-slate-900 dark:text-white">
                      Admin Login Required
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Verify your Admin passcode to open Workspace Settings.
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (d1Mode && d1Token) {
                      const ok = await d1VerifyAdminPasscode(d1Token, settingsPasscodeInput);
                      if (!ok) {
                        setSettingsPasscodeError('Incorrect Admin passcode.');
                        return;
                      }
                    } else {
                      const expected = state.settings.adminPasscode || '2026';
                      if (settingsPasscodeInput.trim() !== expected) {
                        setSettingsPasscodeError('Incorrect Admin passcode.');
                        return;
                      }
                    }
                    setSettingsPasscodeError('');
                    setSettingsPasscodeInput('');
                    setAdminSessionVerified(true);
                    showToast('Admin settings unlocked');
                  }}
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="settings-admin-passcode"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
                    >
                      Admin Passcode
                    </label>
                    <input
                      id="settings-admin-passcode"
                      type="password"
                      value={settingsPasscodeInput}
                      onChange={(e) => {
                        setSettingsPasscodeInput(e.target.value);
                        setSettingsPasscodeError('');
                      }}
                      placeholder="Enter Admin passcode (default: 2026)"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  {settingsPasscodeError && (
                    <p className="text-xs font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2">
                      {settingsPasscodeError}
                    </p>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="flex-1 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Unlock Settings
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="py-2.5 px-4 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </div>
                </form>
              </section>
            ) : (
              <SettingsView
                currentUser={currentUser}
                perms={userPerms}
                settings={state.settings}
                isCloudD1={d1Mode}
                usesEnvPasscode={d1UsesEnvPasscode}
                onAddUser={handleAddUser}
                onUpdateUserField={handleUpdateUserField}
                onChangeUserRole={handleChangeUserRole}
                onRemoveUser={handleRemoveUser}
                onUpdateAdminPasscode={async (val) => {
                if (!userPerms.manageSettingsAndUsers) return;
                if (d1Mode && d1Token) {
                  try {
                    await d1UpdateAdminPasscode(d1Token, val);
                    setD1HasPasscode(true);
                    showToast('Admin passcode updated in Cloudflare D1');
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Failed to update passcode');
                  }
                  return;
                }
                setState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, adminPasscode: val.trim() || '2026' },
                }));
                showToast('Admin passcode updated');
              }}
              onTogglePasscodeRequired={(required) => {
                if (!userPerms.manageSettingsAndUsers) return;
                setState((prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    rolePolicies: {
                      ...prev.settings.rolePolicies,
                      requirePasscodeForAdmin: required,
                    },
                  },
                }));
                showToast(
                  required
                    ? 'Passcode required for Admin/Manager sign-in'
                    : 'Passcode requirement disabled'
                );
              }}
              onUpdateRolePermission={handleUpdateRolePermission}
              onResetRolePermissions={handleResetRolePermissions}
              onSaveMapSettings={handleSaveMapSettings}
              onUpdateLogo={(logo) => {
                if (!userPerms.manageSettingsAndUsers) return;
                setState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, customLogo: logo.trim() },
                }));
                showToast(logo.trim() ? 'Custom logo updated' : 'Custom logo removed');
              }}
              onAddSupplier={(sup) => {
                if (!userPerms.manageSettingsAndUsers) return;
                setState((prev) => {
                  if (prev.settings.suppliers.includes(sup)) return prev;
                  const nextSuppliers = [...prev.settings.suppliers, sup];
                  return {
                    ...prev,
                    settings: {
                      ...prev.settings,
                      suppliers: nextSuppliers,
                    },
                  };
                });
                showToast(`Added supplier: ${sup}`);
              }}
              onRemoveSupplier={(sup) => {
                if (!userPerms.manageSettingsAndUsers || state.settings.suppliers.length <= 1) return;
                setState((prev) => {
                  const nextSuppliers = prev.settings.suppliers.filter((s) => s !== sup);
                  const fallbackSupplier = nextSuppliers[0] || DEFAULT_SUPPLIERS[0];
                  const reassigned = prev.projects.map((r) =>
                    r.supplier === sup ? { ...r, supplier: fallbackSupplier } : r
                  );
                  return {
                    ...prev,
                    projects: reassigned,
                    settings: {
                      ...prev.settings,
                      suppliers: nextSuppliers,
                    },
                  };
                });
                showToast(`Removed supplier: ${sup}`);
              }}
              onExportJSON={() => {
                if (!userPerms.exportJsonBackup) {
                  showToast('JSON backup export is disabled for your role.');
                  return;
                }
                const sanitized = {
                  ...state,
                  settings: { ...state.settings, adminPasscode: '' },
                };
                const blob = new Blob([JSON.stringify(sanitized, null, 2)], {
                  type: 'application/json',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `Contract_CRM_Backup_${getTodayISODate()}.json`;
                a.click();
                URL.revokeObjectURL(url);
                showToast('JSON workspace backup exported');
              }}
              onImportBackup={async (rawJson, adminPasscode) => {
                if (!currentUser || currentUser.role !== 'Admin' || !userPerms.manageSettingsAndUsers) {
                  return {
                    ok: false,
                    error: 'Only an Administrator can import workspace backups.',
                  };
                }
                const trimmed = adminPasscode.trim();
                if (!trimmed) {
                  return { ok: false, error: 'Administrator passcode is required.' };
                }

                const parsedBackup = parseBackupState(rawJson, state, currentUser);
                if (!parsedBackup.ok) {
                  return { ok: false, error: parsedBackup.error };
                }

                if (d1Mode && d1Token) {
                  const verified = await d1VerifyAdminPasscode(d1Token, trimmed);
                  if (!verified) {
                    return { ok: false, error: 'Incorrect Administrator passcode.' };
                  }
                  try {
                    await d1SaveState(d1Token, {
                      projects: parsedBackup.state.projects,
                      contacts: parsedBackup.state.contacts,
                      tasks: parsedBackup.state.tasks,
                      notifications: parsedBackup.state.notifications,
                      settings: parsedBackup.state.settings,
                    });
                    skipNextD1SyncRef.current = true;
                  } catch (err) {
                    return {
                      ok: false,
                      error:
                        err instanceof Error
                          ? err.message
                          : 'Failed to sync imported backup to Cloudflare D1.',
                    };
                  }
                } else {
                  const expected = state.settings.adminPasscode || '2026';
                  if (trimmed !== expected) {
                    return { ok: false, error: 'Incorrect Administrator passcode.' };
                  }
                }

                setState(parsedBackup.state);
                showToast(
                  `Backup imported (${parsedBackup.summary.recordsCount} records, ${parsedBackup.summary.contactsCount} contacts, ${parsedBackup.summary.tasksCount} tasks)`
                );
                return { ok: true };
              }}
              onPreviewBackup={(rawJson) => {
                const res = parseBackupState(rawJson, state, currentUser);
                if (!res.ok) return { ok: false, error: res.error };
                return { ok: true, summary: res.summary };
              }}
              onOpenSetupWizard={() => setSetupWizardModalOpen(true)}
              onSwitchTab={handleSwitchTab}
            />
            ))}
        </main>
      </div>

      {setupWizardModalOpen &&
        currentUser.role === 'Admin' &&
        userPerms.manageSettingsAndUsers && (
          <SetupWizard
            mode="modal"
            settings={state.settings}
            darkMode={Boolean(state.darkMode)}
            isCloudD1={d1Mode}
            hasAdminPasscode={d1HasPasscode}
            usesEnvPasscode={d1UsesEnvPasscode}
            onComplete={(res) => handleCompleteSetupWizard(res, false)}
            onImportBackupRaw={async (rawJson) => {
              const parsed = parseBackupState(rawJson, state, currentUser);
              if (!parsed.ok) return { ok: false, error: parsed.error };
              if (d1Mode && d1Token) {
                await d1SaveState(d1Token, {
                  projects: parsed.state.projects,
                  contacts: parsed.state.contacts,
                  tasks: parsed.state.tasks,
                  notifications: parsed.state.notifications,
                  settings: parsed.state.settings,
                });
                skipNextD1SyncRef.current = true;
              }
              setSetupWizardModalOpen(false);
              setState(parsed.state);
              showToast(
                `Backup imported (${parsed.summary.recordsCount} records, ${parsed.summary.contactsCount} contacts, ${parsed.summary.tasksCount} tasks)`
              );
              return { ok: true };
            }}
            onSkipOrClose={() => setSetupWizardModalOpen(false)}
          />
        )}

      {/* ==================== RECORD MODAL ==================== */}
      <RecordModal
        open={modalOpen}
        record={modalRecord}
        defaultType={modalDefaultType}
        allRecords={state.projects}
        contacts={state.contacts}
        currentUser={currentUser}
        perms={userPerms}
        settings={state.settings}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveRecord}
        onConvertLead={handleConvertLead}
        onCompleteProject={handleCompleteProject}
        onToggleArchive={handleToggleArchive}
        onPrintHTML={handlePrintHTML}
        onToast={showToast}
      />

      {/* ==================== ASSISTANT DRAWER ==================== */}
      {userPerms.assistantLevel !== 'none' && (
        <AssistantDrawer
          open={assistantOpen}
          initialPrompt={assistantInitialPrompt}
          currentUser={currentUser}
          perms={userPerms}
          settings={state.settings}
          visibleActiveRecords={visibleActiveRecords}
          visibleAllRecords={visibleAllRecords}
          visibleTasks={visibleTasks}
          contacts={state.contacts}
          reportOrientation={state.reportOrientation || 'portrait'}
          onClose={() => setAssistantOpen(false)}
          onGenerateTasks={handleGenerateAssistantTasks}
          onOpenRecord={handleOpenRecord}
          onSwitchTab={handleSwitchTab}
          onPrintHTML={handlePrintHTML}
          onToast={showToast}
        />
      )}

      {/* ==================== IN-APP PRINT PREVIEW MODAL ==================== */}
      <PrintPreviewModal
        open={printPreviewOpen}
        html={printHtml}
        orientation={printPreviewOrientation}
        canDownloadHtml={userPerms.downloadPrintableHtml}
        canBrowserPrint={userPerms.printReports || userPerms.printProjectPdfs}
        onChangeOrientation={(orient) => {
          setPrintPreviewOrientation(orient);
          applyDynamicPrintPageRule(orient);
          setState((prev) => ({ ...prev, reportOrientation: orient }));
        }}
        onTriggerBrowserPrint={handleTriggerBrowserPrint}
        onClose={() => setPrintPreviewOpen(false)}
        onToast={showToast}
      />

      {/* ==================== PRINT-ONLY REPORT SHEET ==================== */}
      <div
        id="print-report-sheet"
        className="hidden"
        dangerouslySetInnerHTML={{ __html: printHtml }}
      />

      {/* ==================== INACTIVITY PRIVACY SHIELD ==================== */}
      {isInactivityBlurred && (
        <div
          id="inactivity-overlay"
          onClick={() => unlockInactivityScreen(false)}
          className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
        >
          <div className="max-w-sm w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-6 text-center space-y-3">
            <div className="w-11 h-11 mx-auto bg-indigo-600 text-white flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Screen Privacy Active
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Workspace Blurred Due to Inactivity
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automatically locked after 2 minutes of inactivity to protect commercial pipeline
              data.
            </p>
            <button
              type="button"
              onClick={() => unlockInactivityScreen(false)}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              Click or Press Any Key to Resume
            </button>
          </div>
        </div>
      )}

      {/* ==================== MOBILE BOTTOM QUICK-TOOLS NAV ==================== */}
      {mobileNotificationsOpen && (
        <div
          id="mobile-notification-sheet"
          className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] inset-x-3 z-40 lg:hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden no-print"
        >
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider">
              Alerts &amp; Supply Notifications
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setState((prev) => ({
                    ...prev,
                    notifications: prev.notifications.map((n) => ({ ...n, read: true })),
                  }))
                }
                className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
              >
                Mark all read
              </button>
              <button
                type="button"
                onClick={() => setMobileNotificationsOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                title="Close Notifications"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {overdueSupplyItems.length > 0 ? (
              overdueSupplyItems.slice(0, 6).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    handleOpenRecord(r.id, 'project');
                    setMobileNotificationsOpen(false);
                  }}
                  className="w-full text-left p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                >
                  <div className="font-bold text-rose-600">Overdue WIP Supply: {r.ref}</div>
                  <div className="text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                    {r.name} ({r.targetDate})
                  </div>
                </button>
              ))
            ) : (
              <div className="p-4 text-center text-slate-400">All clear — no pending alerts.</div>
            )}
          </div>
        </div>
      )}

      <nav
        id="mobile-bottom-nav"
        aria-label="Mobile Quick Tools"
        className={`shrink-0 relative z-40 w-full lg:hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 shadow-[0_-4px_16px_rgba(15,23,42,0.08)] grid ${
          userPerms.assistantLevel !== 'none' ? 'grid-cols-4' : 'grid-cols-3'
        } no-print`}
      >
        <button
          type="button"
          disabled={!canSeeFinancials}
          onClick={() => {
            if (!canSeeFinancials) return;
            setMobileNotificationsOpen(false);
            setState((prev) => {
              const next = !prev.privacyBlur;
              showToast(
                next
                  ? 'Financial values blurred'
                  : 'Financial values visible (blurs after 3 min inactivity)'
              );
              return { ...prev, privacyBlur: next };
            });
          }}
          className={`flex flex-col items-center justify-center py-2.5 px-2 text-[10px] font-bold gap-1 transition-colors cursor-pointer ${
            !canSeeFinancials
              ? 'opacity-40 cursor-not-allowed text-slate-400'
              : state.privacyBlur
              ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          {!canSeeFinancials || state.privacyBlur ? (
            <EyeOff className="w-4 h-4" />
          ) : (
            <Eye className="w-4 h-4" />
          )}
          <span>{!canSeeFinancials ? 'Locked' : state.privacyBlur ? 'Blurred' : 'Blur'}</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileNotificationsOpen((v) => !v)}
          className={`relative flex flex-col items-center justify-center py-2.5 px-2 text-[10px] font-bold gap-1 border-l border-slate-200 dark:border-slate-800 transition-colors cursor-pointer ${
            mobileNotificationsOpen
              ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <div className="relative">
            <Bell className="w-4 h-4" />
            {unreadNotifCount > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 bg-rose-600 text-white text-[9px] font-black flex items-center justify-center">
                {unreadNotifCount}
              </span>
            )}
          </div>
          <span>Alerts</span>
        </button>

        {userPerms.assistantLevel !== 'none' && (
          <button
            type="button"
            onClick={() => {
              setMobileNotificationsOpen(false);
              setAssistantInitialPrompt(null);
              setAssistantOpen(true);
            }}
            className="flex flex-col items-center justify-center py-2.5 px-2 text-[10px] font-bold gap-1 border-l border-slate-200 dark:border-slate-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Assistant</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setMobileNotificationsOpen(false);
            setState((prev) => ({ ...prev, darkMode: !prev.darkMode }));
          }}
          className="flex flex-col items-center justify-center py-2.5 px-2 text-[10px] font-bold gap-1 border-l border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          {state.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{state.darkMode ? 'Light' : 'Dark'}</span>
        </button>
      </nav>

      {/* ==================== TOAST CONTAINER ==================== */}
      <div
        id="toast-container"
        className="fixed bottom-20 lg:bottom-4 right-4 z-50 space-y-2 pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="px-4 py-2.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold shadow-lg"
          >
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
