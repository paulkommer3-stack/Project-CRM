-- Cloudflare D1 initial schema for Project-CRM (Contract CRM)

CREATE TABLE IF NOT EXISTS crm_users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  position TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS crm_records (
  id TEXT PRIMARY KEY,
  ref TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('lead', 'project')),
  name TEXT NOT NULL,
  client TEXT NOT NULL,
  stage TEXT NOT NULL,
  supplier TEXT NOT NULL,
  rep TEXT NOT NULL,
  location TEXT NOT NULL,
  lat REAL NOT NULL DEFAULT -33.9249,
  lng REAL NOT NULL DEFAULT 18.4241,
  value REAL NOT NULL DEFAULT 0,
  probability REAL NOT NULL DEFAULT 30,
  target_date TEXT NOT NULL DEFAULT '',
  call_offs_enabled INTEGER NOT NULL DEFAULT 0,
  call_offs_json TEXT NOT NULL DEFAULT '[]',
  archived INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  contact_ids_json TEXT NOT NULL DEFAULT '[]',
  team_members_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_crm_records_type_archived ON crm_records(type, archived);
CREATE INDEX IF NOT EXISTS idx_crm_records_rep ON crm_records(rep);

CREATE TABLE IF NOT EXISTS crm_contacts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  sales_reps_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS crm_tasks (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  due_date TEXT NOT NULL DEFAULT '',
  assignee TEXT NOT NULL DEFAULT '',
  assignees_json TEXT NOT NULL DEFAULT '[]',
  priority TEXT NOT NULL DEFAULT 'Normal',
  source TEXT NOT NULL DEFAULT 'Manual',
  done INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_crm_tasks_assignee_done ON crm_tasks(assignee, done);

CREATE TABLE IF NOT EXISTS crm_notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  read INTEGER NOT NULL DEFAULT 0,
  date TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS crm_settings (
  id TEXT PRIMARY KEY,
  workspace_name TEXT NOT NULL DEFAULT 'Contract CRM',
  workspace_subtitle TEXT NOT NULL DEFAULT 'Commercial Specification & Contract Pipeline',
  setup_completed INTEGER NOT NULL DEFAULT 0,
  suppliers_json TEXT NOT NULL DEFAULT '[]',
  custom_logo TEXT NOT NULL DEFAULT '',
  map_provider TEXT NOT NULL DEFAULT 'osm',
  map_api_key TEXT NOT NULL DEFAULT '',
  map_style TEXT NOT NULL DEFAULT 'streets-v12',
  map_custom_url TEXT NOT NULL DEFAULT '',
  role_policies_json TEXT NOT NULL DEFAULT '{}',
  admin_passcode_hash TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS crm_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_crm_sessions_expires_at ON crm_sessions(expires_at);
