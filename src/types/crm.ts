export type UserRole = 'Admin' | 'Manager' | 'Sales Rep' | 'Receptionist';

export type RecordType = 'lead' | 'project';

export type LeadStage = 'Spec' | 'Tender' | 'Negotiating' | 'Lost';
export type ProjectStage = 'WIP' | 'Supplied' | 'Completed';
export type RecordStage = LeadStage | ProjectStage;

export type TabId =
  | 'dashboard'
  | 'leads'
  | 'projects'
  | 'tasks'
  | 'map'
  | 'contacts'
  | 'reports'
  | 'archive'
  | 'settings';

export type ViewMode = 'table' | 'board';
export type ReportOrientation = 'landscape' | 'portrait';
export type TaskPriority = 'Normal' | 'High' | 'Urgent';
export type MapProvider =
  | 'osm'
  | 'carto_light'
  | 'carto_dark'
  | 'esri_sat'
  | 'mapbox'
  | 'google'
  | 'custom';

export interface CRMUser {
  id: string;
  name: string;
  role: UserRole;
  position: string;
}

export interface ProjectCallOff {
  id: string;
  ref: string;
  date: string;
  value: number;
  delNoteNr: string;
  delNoteDate?: string;
}

export interface CRMRecord {
  id: string;
  ref: string;
  type: RecordType;
  name: string;
  client: string;
  stage: string;
  supplier: string;
  rep: string;
  location: string;
  lat: number;
  lng: number;
  value: number;
  probability: number;
  targetDate: string;
  callOffsEnabled: boolean;
  callOffs: ProjectCallOff[];
  archived: boolean;
  notes: string;
}

export interface CRMContact {
  id: string;
  name: string;
  company: string;
  role: string;
  email: string;
  phone: string;
}

export interface CRMTask {
  id: string;
  text: string;
  dueDate: string;
  assignee: string;
  priority: TaskPriority;
  source: string;
  done: boolean;
}

export interface CRMNotification {
  id: string;
  title: string;
  message: string;
  read: boolean;
  date: string;
}

export type AssistantLevel = 'none' | 'basic' | 'advanced';
export type ViewScope = 'all' | 'own';
export type EditScope = 'none' | 'own' | 'all';

export interface RolePermissionProfile {
  // View & Navigation
  viewDashboard: boolean;
  viewLeads: boolean;
  viewProjects: boolean;
  viewTasks: boolean;
  viewMap: boolean;
  viewContacts: boolean;
  viewReports: boolean;
  viewArchive: boolean;
  viewSettings: boolean;
  assistantLevel: AssistantLevel;
  recordViewScope: ViewScope;
  taskViewScope: ViewScope;
  viewArchivedInReports: boolean;
  canSeeFinancials: boolean;

  // Edit & Actions
  createRecords: boolean;
  editScope: EditScope;
  editCallOffs: boolean;
  reassignConsultant: boolean;
  convertLeadToProject: boolean;
  archiveAndCompleteRecords: boolean;
  editMapPins: boolean;
  createAndEditTasks: boolean;
  assignTasksToTeam: boolean;
  deleteTasks: boolean;
  manageContacts: boolean;
  deleteContacts: boolean;
  manageSettingsAndUsers: boolean;

  // Print & Export
  printReports: boolean;
  printAllConsultantsReports: boolean;
  printProjectPdfs: boolean;
  downloadPrintableHtml: boolean;
  exportCsv: boolean;
  exportJsonBackup: boolean;
}

export interface RolePolicies {
  requirePasscodeForAdmin: boolean;
  permissions: Record<UserRole, RolePermissionProfile>;
}

export interface CRMSettings {
  suppliers: string[];
  users: CRMUser[];
  adminPasscode: string;
  customLogo: string;
  mapProvider: MapProvider;
  mapApiKey: string;
  mapStyle: string;
  mapCustomUrl: string;
  rolePolicies: RolePolicies;
}

export interface CRMState {
  currentUserId: string | null;
  darkMode: boolean;
  privacyBlur: boolean;
  reportOrientation: ReportOrientation;
  projects: CRMRecord[];
  contacts: CRMContact[];
  tasks: CRMTask[];
  notifications: CRMNotification[];
  settings: CRMSettings;
}

export interface AssistantMessage {
  id: string;
  sender: 'assistant' | 'user';
  text?: string;
  kind?: 'greeting' | 'overdue' | 'tasks_created' | 'summary' | 'text';
  items?: CRMRecord[];
  totalValue?: number;
  recordCount?: number;
  tasksAdded?: number;
}
