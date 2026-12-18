import type {
  CRMContact,
  CRMNotification,
  CRMRecord,
  CRMSettings,
  CRMTask,
  CRMUser,
  MapProvider,
  ProjectCallOff,
  ProjectTeamMember,
  RolePolicies,
  TaskPriority,
  UserRole,
} from '../src/types/crm';
import {
  canUserEditRecord,
  canUserViewRecord,
  createDefaultState,
  DEFAULT_ROLE_POLICIES,
  DEFAULT_SUPPLIERS,
  DEFAULT_USERS,
  getProjectTeamMemberAccess,
  getRolePermissions,
  isTaskAssignedTo,
  mergeRolePolicies,
  normalizeProjectTeamMembers,
  normalizeTaskAssignees,
} from '../src/data/crmData';

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta?: Record<string, unknown> }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<Array<{ results: T[] }>>;
}

export interface Fetcher {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

export interface WorkerEnv {
  DB?: D1Database;
  ASSETS?: Fetcher;
  ADMIN_PASSCODE?: string;
}

interface SettingsRow {
  id: string;
  workspace_name?: string;
  workspace_subtitle?: string;
  setup_completed?: number;
  suppliers_json: string;
  custom_logo: string;
  map_provider: string;
  map_api_key: string;
  map_style: string;
  map_custom_url: string;
  role_policies_json: string;
  admin_passcode_hash: string;
}

interface UserRow {
  id: string;
  name: string;
  role: string;
  position: string;
  sort_order: number;
}

interface RecordRow {
  id: string;
  ref: string;
  type: string;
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
  target_date: string;
  call_offs_enabled: number;
  call_offs_json: string;
  archived: number;
  notes: string;
  contact_ids_json?: string;
  team_members_json?: string;
}

interface ContactRow {
  id: string;
  name: string;
  company: string;
  role: string;
  email: string;
  phone: string;
  sales_reps_json?: string;
}

interface TaskRow {
  id: string;
  text: string;
  due_date: string;
  assignee: string;
  assignees_json?: string;
  priority: string;
  source: string;
  done: number;
}

interface NotificationRow {
  id: string;
  title: string;
  message: string;
  read: number;
  date: string;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 100000;
const VALID_ROLES: ReadonlySet<string> = new Set(['Admin', 'Manager', 'Sales Rep', 'Receptionist']);
const VALID_MAP_PROVIDERS: ReadonlySet<string> = new Set([
  'osm',
  'carto_light',
  'carto_dark',
  'esri_sat',
  'mapbox',
  'google',
  'custom',
]);
const VALID_PRIORITIES: ReadonlySet<string> = new Set(['Normal', 'High', 'Urgent']);

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.trim();
  if (clean.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const bytesA = new TextEncoder().encode(a);
  const bytesB = new TextEncoder().encode(b);
  if (bytesA.length !== bytesB.length) return false;
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return toHex(new Uint8Array(digest));
}

async function hashPasscode(passcode: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passcode),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(new Uint8Array(derived))}`;
}

async function verifyPasscodeHash(passcode: string, storedHash: string): Promise<boolean> {
  const parts = String(storedHash || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = parseInt(parts[1], 10);
  if (!Number.isFinite(iterations) || iterations < 10000) return false;
  const salt = fromHex(parts[2]);
  const expectedHex = parts[3];
  if (salt.length === 0 || !expectedHex) return false;

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passcode),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return timingSafeEqualHex(toHex(new Uint8Array(derived)), expectedHex);
}

async function verifyWorkspacePasscode(
  inputPasscode: string,
  env: WorkerEnv,
  storedHash: string
): Promise<{ valid: boolean; configured: boolean }> {
  const envPass = String(env.ADMIN_PASSCODE || '').trim();
  const candidate = String(inputPasscode || '').trim();
  if (envPass.length > 0) {
    const [a, b] = await Promise.all([sha256Hex(candidate), sha256Hex(envPass)]);
    return { valid: timingSafeEqualHex(a, b), configured: true };
  }
  if (storedHash && storedHash.startsWith('pbkdf2$')) {
    return { valid: await verifyPasscodeHash(candidate, storedHash), configured: true };
  }
  return { valid: false, configured: false };
}

function generateSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toHex(bytes);
}

async function runBatched(db: D1Database, statements: D1PreparedStatement[]): Promise<void> {
  const chunkSize = 40;
  for (let i = 0; i < statements.length; i += chunkSize) {
    await db.batch(statements.slice(i, i + chunkSize));
  }
}

async function ensureSchema(db: D1Database): Promise<void> {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS crm_users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      position TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS crm_records (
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
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_crm_records_type_archived ON crm_records(type, archived)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_crm_records_rep ON crm_records(rep)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS crm_contacts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      company TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      sales_reps_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS crm_tasks (
      id TEXT PRIMARY KEY,
      text TEXT NOT NULL,
      due_date TEXT NOT NULL DEFAULT '',
      assignee TEXT NOT NULL DEFAULT '',
      assignees_json TEXT NOT NULL DEFAULT '[]',
      priority TEXT NOT NULL DEFAULT 'Normal',
      source TEXT NOT NULL DEFAULT 'Manual',
      done INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_crm_tasks_assignee_done ON crm_tasks(assignee, done)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS crm_notifications (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      message TEXT NOT NULL DEFAULT '',
      read INTEGER NOT NULL DEFAULT 0,
      date TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS crm_settings (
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
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS crm_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_crm_sessions_expires_at ON crm_sessions(expires_at)`),
  ]);

  // Ensure new link columns exist on pre-existing D1 databases
  const [recCols, cntCols, taskCols, setCols] = await Promise.all([
    db.prepare(`PRAGMA table_info(crm_records)`).all<{ name: string }>(),
    db.prepare(`PRAGMA table_info(crm_contacts)`).all<{ name: string }>(),
    db.prepare(`PRAGMA table_info(crm_tasks)`).all<{ name: string }>(),
    db.prepare(`PRAGMA table_info(crm_settings)`).all<{ name: string }>(),
  ]);
  if (!recCols.results.some((c) => c.name === 'contact_ids_json')) {
    await db
      .prepare(`ALTER TABLE crm_records ADD COLUMN contact_ids_json TEXT NOT NULL DEFAULT '[]'`)
      .run();
  }
  if (!recCols.results.some((c) => c.name === 'team_members_json')) {
    await db
      .prepare(`ALTER TABLE crm_records ADD COLUMN team_members_json TEXT NOT NULL DEFAULT '[]'`)
      .run();
  }
  if (!cntCols.results.some((c) => c.name === 'sales_reps_json')) {
    await db
      .prepare(`ALTER TABLE crm_contacts ADD COLUMN sales_reps_json TEXT NOT NULL DEFAULT '[]'`)
      .run();
  }
  if (!taskCols.results.some((c) => c.name === 'assignees_json')) {
    await db
      .prepare(`ALTER TABLE crm_tasks ADD COLUMN assignees_json TEXT NOT NULL DEFAULT '[]'`)
      .run();
  }
  if (!setCols.results.some((c) => c.name === 'workspace_name')) {
    await db
      .prepare(`ALTER TABLE crm_settings ADD COLUMN workspace_name TEXT NOT NULL DEFAULT 'Contract CRM'`)
      .run();
  }
  if (!setCols.results.some((c) => c.name === 'workspace_subtitle')) {
    await db
      .prepare(`ALTER TABLE crm_settings ADD COLUMN workspace_subtitle TEXT NOT NULL DEFAULT 'Commercial Specification & Contract Pipeline'`)
      .run();
  }
  if (!setCols.results.some((c) => c.name === 'setup_completed')) {
    await db
      .prepare(`ALTER TABLE crm_settings ADD COLUMN setup_completed INTEGER NOT NULL DEFAULT 0`)
      .run();
  }
}

function buildRecordUpsertStatement(db: D1Database, r: CRMRecord): D1PreparedStatement {
  const recordType = r.type === 'project' ? 'project' : 'lead';
  const contactIds = Array.isArray(r.contactIds)
    ? r.contactIds.map((id) => String(id || '').trim()).filter(Boolean).slice(0, 100)
    : [];
  const teamMembers =
    recordType === 'project' ? normalizeProjectTeamMembers(r.teamMembers, r.rep).slice(0, 50) : [];
  return db
    .prepare(
      `INSERT INTO crm_records (
        id, ref, type, name, client, stage, supplier, rep, location,
        lat, lng, value, probability, target_date, call_offs_enabled,
        call_offs_json, archived, notes, contact_ids_json, team_members_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        ref = excluded.ref,
        type = excluded.type,
        name = excluded.name,
        client = excluded.client,
        stage = excluded.stage,
        supplier = excluded.supplier,
        rep = excluded.rep,
        location = excluded.location,
        lat = excluded.lat,
        lng = excluded.lng,
        value = excluded.value,
        probability = excluded.probability,
        target_date = excluded.target_date,
        call_offs_enabled = excluded.call_offs_enabled,
        call_offs_json = excluded.call_offs_json,
        archived = excluded.archived,
        notes = excluded.notes,
        contact_ids_json = excluded.contact_ids_json,
        team_members_json = excluded.team_members_json,
        updated_at = datetime('now')`
    )
    .bind(
      String(r.id).slice(0, 120),
      String(r.ref || '').slice(0, 60),
      recordType,
      String(r.name || '').slice(0, 240),
      String(r.client || '').slice(0, 200),
      String(r.stage || 'Spec').slice(0, 60),
      String(r.supplier || '').slice(0, 120),
      String(r.rep || '').slice(0, 120),
      String(r.location || '').slice(0, 160),
      Number.isFinite(Number(r.lat)) ? Number(r.lat) : -33.9249,
      Number.isFinite(Number(r.lng)) ? Number(r.lng) : 18.4241,
      Number.isFinite(Number(r.value)) ? Number(r.value) : 0,
      Number.isFinite(Number(r.probability)) ? Number(r.probability) : 30,
      String(r.targetDate || '').slice(0, 30),
      r.callOffsEnabled ? 1 : 0,
      JSON.stringify(Array.isArray(r.callOffs) ? r.callOffs : []),
      r.archived ? 1 : 0,
      String(r.notes || '').slice(0, 4000),
      JSON.stringify(contactIds),
      JSON.stringify(teamMembers)
    );
}

async function ensureSeeded(db: D1Database): Promise<void> {
  await ensureSchema(db);
  const countRow = await db.prepare('SELECT COUNT(*) as cnt FROM crm_users').first<{ cnt: number }>();
  if (countRow && Number(countRow.cnt) > 0) {
    return;
  }

  const def = createDefaultState();
  const stmts: D1PreparedStatement[] = [];

  def.settings.users.forEach((u, idx) => {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO crm_users (id, name, role, position, sort_order)
           VALUES (?, ?, ?, ?, ?)`
        )
        .bind(u.id, u.name, u.role, u.position || '', idx)
    );
  });

  stmts.push(
    db
      .prepare(
        `INSERT OR IGNORE INTO crm_settings (
          id, workspace_name, workspace_subtitle, setup_completed, suppliers_json, custom_logo, map_provider, map_api_key,
          map_style, map_custom_url, role_policies_json, admin_passcode_hash
        ) VALUES ('global', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '')`
      )
      .bind(
        def.settings.workspaceName || 'Contract CRM',
        def.settings.workspaceSubtitle || 'Commercial Specification & Contract Pipeline',
        def.settings.setupCompleted ? 1 : 0,
        JSON.stringify(def.settings.suppliers),
        def.settings.customLogo || '',
        def.settings.mapProvider || 'osm',
        def.settings.mapApiKey || '',
        def.settings.mapStyle || 'streets-v12',
        def.settings.mapCustomUrl || '',
        JSON.stringify(def.settings.rolePolicies)
      )
  );

  await runBatched(db, stmts);
}

async function loadUsersAndSettings(db: D1Database): Promise<{
  users: CRMUser[];
  settings: CRMSettings;
  adminPasscodeHash: string;
}> {
  const [usersRes, settingsRow] = await Promise.all([
    db.prepare('SELECT id, name, role, position, sort_order FROM crm_users ORDER BY sort_order ASC, name ASC').all<UserRow>(),
    db.prepare('SELECT * FROM crm_settings WHERE id = ?').bind('global').first<SettingsRow>(),
  ]);

  const users: CRMUser[] = (usersRes.results || []).map((row) => ({
    id: row.id,
    name: row.name,
    role: (VALID_ROLES.has(row.role) ? row.role : 'Sales Rep') as UserRole,
    position: row.position || '',
  }));

  const suppliers = safeJsonParse<string[]>(settingsRow?.suppliers_json, [...DEFAULT_SUPPLIERS]);
  const parsedPolicies = safeJsonParse<Partial<RolePolicies>>(
    settingsRow?.role_policies_json,
    DEFAULT_ROLE_POLICIES
  );
  const mapProvider = VALID_MAP_PROVIDERS.has(String(settingsRow?.map_provider || ''))
    ? (settingsRow!.map_provider as MapProvider)
    : 'osm';

  const settings: CRMSettings = {
    workspaceName: settingsRow?.workspace_name || 'Contract CRM',
    workspaceSubtitle:
      settingsRow?.workspace_subtitle || 'Commercial Specification & Contract Pipeline',
    setupCompleted: Boolean(settingsRow?.setup_completed),
    suppliers: Array.isArray(suppliers) ? suppliers : [...DEFAULT_SUPPLIERS],
    users: users.length > 0 ? users : [...DEFAULT_USERS],
    adminPasscode: '',
    customLogo: settingsRow?.custom_logo || '',
    mapProvider,
    mapApiKey: settingsRow?.map_api_key || '',
    mapStyle: settingsRow?.map_style || 'streets-v12',
    mapCustomUrl: settingsRow?.map_custom_url || '',
    rolePolicies: mergeRolePolicies(parsedPolicies),
  };

  return {
    users: settings.users,
    settings,
    adminPasscodeHash: settingsRow?.admin_passcode_hash || '',
  };
}

function mapRecordRow(row: RecordRow): CRMRecord {
  const type = row.type === 'project' ? 'project' : 'lead';
  const rawTeam = safeJsonParse<ProjectTeamMember[]>(row.team_members_json, []);
  return {
    id: row.id,
    ref: row.ref,
    type,
    name: row.name,
    client: row.client,
    stage: row.stage,
    supplier: row.supplier,
    rep: row.rep,
    location: row.location,
    lat: Number(row.lat) || -33.9249,
    lng: Number(row.lng) || 18.4241,
    value: Number(row.value) || 0,
    probability: Number(row.probability) || 0,
    targetDate: row.target_date || '',
    callOffsEnabled: Boolean(row.call_offs_enabled),
    callOffs: safeJsonParse<ProjectCallOff[]>(row.call_offs_json, []),
    archived: Boolean(row.archived),
    notes: row.notes || '',
    contactIds: safeJsonParse<string[]>(row.contact_ids_json, []),
    teamMembers: type === 'project' ? normalizeProjectTeamMembers(rawTeam, row.rep) : [],
  };
}

function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  return token.length >= 32 ? token : null;
}

async function authenticateRequest(
  request: Request,
  db: D1Database
): Promise<{ user: CRMUser; settings: CRMSettings; tokenHash: string } | null> {
  const token = extractBearerToken(request);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const now = Date.now();

  const session = await db
    .prepare('SELECT token_hash, user_id, expires_at FROM crm_sessions WHERE token_hash = ?')
    .bind(tokenHash)
    .first<{ token_hash: string; user_id: string; expires_at: number }>();

  if (!session || Number(session.expires_at) < now) {
    if (session) {
      await db.prepare('DELETE FROM crm_sessions WHERE token_hash = ?').bind(tokenHash).run();
    }
    return null;
  }

  const { users, settings } = await loadUsersAndSettings(db);
  const user = users.find((u) => u.id === session.user_id);
  if (!user) return null;

  return { user, settings, tokenHash };
}

async function createSession(db: D1Database, user: CRMUser): Promise<string> {
  const token = generateSessionToken();
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  await db.batch([
    db.prepare('DELETE FROM crm_sessions WHERE expires_at < ?').bind(now),
    db
      .prepare(
        `INSERT INTO crm_sessions (token_hash, user_id, role, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .bind(tokenHash, user.id, user.role, expiresAt, now),
  ]);

  return token;
}

export async function handleApiRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (!env.DB) {
    return jsonResponse(
      {
        error:
          'Cloudflare D1 binding "DB" is not configured yet. Attach your D1 database in Workers & Pages -> Settings -> Bindings.',
      },
      503
    );
  }

  const db = env.DB;

  try {
    if (path === '/api/crm/health' && method === 'GET') {
      await db.prepare('SELECT 1').first();
      return jsonResponse({ ok: true, engine: 'cloudflare-d1' });
    }

    await ensureSeeded(db);

    if (path === '/api/crm/bootstrap' && method === 'GET') {
      const { users, settings, adminPasscodeHash } = await loadUsersAndSettings(db);
      const usesEnvPasscode = Boolean(String(env.ADMIN_PASSCODE || '').trim());
      return jsonResponse({
        mode: 'd1',
        users,
        workspaceName: settings.workspaceName || 'Contract CRM',
        workspaceSubtitle:
          settings.workspaceSubtitle || 'Commercial Specification & Contract Pipeline',
        setupCompleted: Boolean(settings.setupCompleted),
        customLogo: settings.customLogo,
        requirePasscodeForAdmin: Boolean(settings.rolePolicies.requirePasscodeForAdmin),
        hasAdminPasscode: usesEnvPasscode || Boolean(adminPasscodeHash),
        usesEnvPasscode,
      });
    }

    if (path === '/api/crm/auth/claim-passcode' && method === 'POST') {
      const body = (await request.json().catch(() => null)) as {
        userId?: string;
        passcode?: string;
      } | null;
      const userId = String(body?.userId || '').trim();
      const passcode = String(body?.passcode || '').trim();
      if (!userId || passcode.length < 4 || passcode.length > 128) {
        return jsonResponse(
          { error: 'Choose an initial passcode with at least 4 characters.' },
          400
        );
      }

      if (String(env.ADMIN_PASSCODE || '').trim()) {
        return jsonResponse(
          { error: 'Passcode is managed by Cloudflare ADMIN_PASSCODE secret.' },
          409
        );
      }

      const { users, settings, adminPasscodeHash } = await loadUsersAndSettings(db);
      if (adminPasscodeHash) {
        return jsonResponse({ error: 'Initial passcode has already been claimed.' }, 409);
      }

      const targetUser = users.find((u) => u.id === userId);
      if (!targetUser) {
        return jsonResponse({ error: 'Selected user was not found.' }, 404);
      }

      const canClaim =
        targetUser.role === 'Admin' ||
        (Boolean(settings.rolePolicies.requirePasscodeForAdmin) &&
          targetUser.role === 'Manager');
      if (!canClaim) {
        return jsonResponse({ error: 'Only an Admin can initialize the workspace passcode.' }, 403);
      }

      const newHash = await hashPasscode(passcode);
      await db
        .prepare(
          `UPDATE crm_settings
           SET admin_passcode_hash = ?, updated_at = datetime('now')
           WHERE id = 'global' AND COALESCE(admin_passcode_hash, '') = ''`
        )
        .bind(newHash)
        .run();

      const updated = await db
        .prepare('SELECT admin_passcode_hash FROM crm_settings WHERE id = ?')
        .bind('global')
        .first<{ admin_passcode_hash: string }>();

      if (!updated || updated.admin_passcode_hash !== newHash) {
        return jsonResponse({ error: 'Initial passcode was already claimed.' }, 409);
      }

      const token = await createSession(db, targetUser);
      return jsonResponse({ token, user: targetUser });
    }

    if (path === '/api/crm/auth/login' && method === 'POST') {
      const body = (await request.json().catch(() => null)) as {
        userId?: string;
        passcode?: string;
      } | null;
      const userId = String(body?.userId || '').trim();
      const passcode = String(body?.passcode || '');
      if (!userId) {
        return jsonResponse({ error: 'User selection is required.' }, 400);
      }

      const { users, settings, adminPasscodeHash } = await loadUsersAndSettings(db);
      const targetUser = users.find((u) => u.id === userId);
      if (!targetUser) {
        return jsonResponse({ error: 'User not found.' }, 404);
      }

      const needsPasscode =
        targetUser.role === 'Admin' ||
        (Boolean(settings.rolePolicies.requirePasscodeForAdmin) &&
          targetUser.role === 'Manager');

      if (needsPasscode) {
        const check = await verifyWorkspacePasscode(passcode, env, adminPasscodeHash);
        if (!check.configured) {
          return jsonResponse(
            {
              error: 'Admin passcode has not been initialized yet.',
              code: 'PASSCODE_UNCLAIMED',
            },
            409
          );
        }
        if (!check.valid) {
          return jsonResponse(
            {
              error:
                targetUser.role === 'Admin'
                  ? 'Incorrect Admin passcode.'
                  : 'Incorrect Manager passcode.',
            },
            401
          );
        }
      }

      const token = await createSession(db, targetUser);
      return jsonResponse({ token, user: targetUser });
    }

    if (path === '/api/crm/auth/logout' && method === 'POST') {
      const token = extractBearerToken(request);
      if (token) {
        const tokenHash = await sha256Hex(token);
        await db.prepare('DELETE FROM crm_sessions WHERE token_hash = ?').bind(tokenHash).run();
      }
      return jsonResponse({ ok: true });
    }

    // All remaining routes require a verified server session
    const auth = await authenticateRequest(request, db);
    if (!auth) {
      return jsonResponse({ error: 'Authentication required.' }, 401);
    }

    const perms = getRolePermissions(auth.settings, auth.user.role);

    if (path === '/api/crm/auth/verify-passcode' && method === 'POST') {
      if (auth.user.role !== 'Admin') {
        return jsonResponse({ error: 'Admin role required.' }, 403);
      }
      const body = (await request.json().catch(() => null)) as { passcode?: string } | null;
      const { adminPasscodeHash } = await loadUsersAndSettings(db);
      const check = await verifyWorkspacePasscode(
        String(body?.passcode || ''),
        env,
        adminPasscodeHash
      );
      if (!check.valid) {
        return jsonResponse({ error: 'Incorrect Admin passcode.' }, 401);
      }
      return jsonResponse({ ok: true });
    }

    if (path === '/api/crm/auth/passcode' && method === 'POST') {
      if (auth.user.role !== 'Admin' || !perms.manageSettingsAndUsers) {
        return jsonResponse({ error: 'Admin Settings permission required.' }, 403);
      }
      if (String(env.ADMIN_PASSCODE || '').trim()) {
        return jsonResponse(
          { error: 'Passcode is controlled by the Cloudflare ADMIN_PASSCODE secret.' },
          400
        );
      }
      const body = (await request.json().catch(() => null)) as { passcode?: string } | null;
      const nextPasscode = String(body?.passcode || '').trim();
      if (nextPasscode.length < 4 || nextPasscode.length > 128) {
        return jsonResponse({ error: 'Passcode must be at least 4 characters.' }, 400);
      }
      const nextHash = await hashPasscode(nextPasscode);
      await db
        .prepare(
          `UPDATE crm_settings SET admin_passcode_hash = ?, updated_at = datetime('now') WHERE id = 'global'`
        )
        .bind(nextHash)
        .run();
      return jsonResponse({ ok: true });
    }

    if (path === '/api/crm/state' && method === 'GET') {
      const [recRes, contactRes, taskRes, notifRes] = await Promise.all([
        db.prepare('SELECT * FROM crm_records').all<RecordRow>(),
        perms.viewContacts
          ? db.prepare('SELECT * FROM crm_contacts').all<ContactRow>()
          : Promise.resolve({ results: [] as ContactRow[] }),
        db.prepare('SELECT * FROM crm_tasks').all<TaskRow>(),
        db.prepare('SELECT * FROM crm_notifications').all<NotificationRow>(),
      ]);

      const projects = (recRes.results || [])
        .map((row) => mapRecordRow(row))
        .filter((rec) => canUserViewRecord(rec, auth.user.name, perms.recordViewScope))
        .map((rec) => {
          if (!perms.canSeeFinancials) {
            return {
              ...rec,
              value: 0,
              callOffs: rec.callOffs.map((c) => ({ ...c, value: 0 })),
            };
          }
          return rec;
        });

      const contacts: CRMContact[] = (contactRes.results || []).map((c) => ({
        id: c.id,
        name: c.name,
        company: c.company,
        role: c.role,
        email: c.email,
        phone: c.phone,
        salesReps: safeJsonParse<string[]>(c.sales_reps_json, []),
      }));

      const tasks: CRMTask[] = (taskRes.results || [])
        .map((t) => {
          const list = normalizeTaskAssignees(
            safeJsonParse<string[]>(t.assignees_json, []),
            t.assignee
          );
          return {
            id: t.id,
            text: t.text,
            dueDate: t.due_date,
            assignee: list.join(', '),
            assignees: list,
            priority: (VALID_PRIORITIES.has(t.priority) ? t.priority : 'Normal') as TaskPriority,
            source: t.source || 'Manual',
            done: Boolean(t.done),
          };
        })
        .filter((t) =>
          perms.taskViewScope === 'own' ? isTaskAssignedTo(t, auth.user.name) : true
        );

      const notifications: CRMNotification[] = (notifRes.results || []).map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        read: Boolean(n.read),
        date: n.date,
      }));

      return jsonResponse({
        projects,
        contacts,
        tasks,
        notifications,
        settings: auth.settings,
      });
    }

    if (path === '/api/crm/state' && method === 'PUT') {
      const payload = (await request.json().catch(() => null)) as {
        projects?: CRMRecord[];
        contacts?: CRMContact[];
        tasks?: CRMTask[];
        notifications?: CRMNotification[];
        settings?: CRMSettings;
      } | null;

      if (!payload || typeof payload !== 'object') {
        return jsonResponse({ error: 'Invalid workspace payload.' }, 400);
      }

      const stmts: D1PreparedStatement[] = [];

      // 1. Settings & Users (Admin only)
      if (payload.settings && auth.user.role === 'Admin' && perms.manageSettingsAndUsers) {
        const incomingSettings = payload.settings;
        const cleanSuppliers = Array.isArray(incomingSettings.suppliers)
          ? incomingSettings.suppliers
              .map((s) => String(s || '').trim())
              .filter(Boolean)
              .slice(0, 100)
          : auth.settings.suppliers;

        const nextPolicies = mergeRolePolicies(incomingSettings.rolePolicies);
        const mapProvider = VALID_MAP_PROVIDERS.has(String(incomingSettings.mapProvider || ''))
          ? incomingSettings.mapProvider
          : 'osm';

        stmts.push(
          db
            .prepare(
              `UPDATE crm_settings SET
                workspace_name = ?,
                workspace_subtitle = ?,
                setup_completed = ?,
                suppliers_json = ?,
                custom_logo = ?,
                map_provider = ?,
                map_api_key = ?,
                map_style = ?,
                map_custom_url = ?,
                role_policies_json = ?,
                updated_at = datetime('now')
              WHERE id = 'global'`
            )
            .bind(
              String(incomingSettings.workspaceName || 'Contract CRM').slice(0, 120),
              String(
                incomingSettings.workspaceSubtitle || 'Commercial Specification & Contract Pipeline'
              ).slice(0, 200),
              incomingSettings.setupCompleted ? 1 : 0,
              JSON.stringify(cleanSuppliers),
              String(incomingSettings.customLogo || '').slice(0, 1_500_000),
              mapProvider,
              String(incomingSettings.mapApiKey || '').slice(0, 500),
              String(incomingSettings.mapStyle || 'streets-v12').slice(0, 120),
              String(incomingSettings.mapCustomUrl || '').slice(0, 500),
              JSON.stringify(nextPolicies)
            )
        );

        if (Array.isArray(incomingSettings.users) && incomingSettings.users.length > 0) {
          const validUsers = incomingSettings.users
            .filter((u) => u && String(u.id || '').trim() && String(u.name || '').trim())
            .slice(0, 100);
          const incomingUserIds = new Set(validUsers.map((u) => String(u.id)));
          auth.settings.users.forEach((existingU) => {
            if (!incomingUserIds.has(existingU.id) && existingU.id !== auth.user.id) {
              stmts.push(db.prepare('DELETE FROM crm_users WHERE id = ?').bind(existingU.id));
            }
          });
          validUsers.forEach((u, idx) => {
            const role = VALID_ROLES.has(u.role) ? u.role : 'Sales Rep';
            stmts.push(
              db
                .prepare(
                  `INSERT INTO crm_users (id, name, role, position, sort_order, updated_at)
                   VALUES (?, ?, ?, ?, ?, datetime('now'))
                   ON CONFLICT(id) DO UPDATE SET
                     name = excluded.name,
                     role = excluded.role,
                     position = excluded.position,
                     sort_order = excluded.sort_order,
                     updated_at = datetime('now')`
                )
                .bind(
                  String(u.id).slice(0, 80),
                  String(u.name).slice(0, 120),
                  role,
                  String(u.position || '').slice(0, 120),
                  idx
                )
            );
          });
        }
      }

      // 2. Projects & Leads (RBAC-scoped upsert; preserves out-of-scope records)
      if (Array.isArray(payload.projects)) {
        const existingRes = await db
          .prepare(
            'SELECT id, type, rep, value, call_offs_enabled, call_offs_json, team_members_json, archived FROM crm_records'
          )
          .all<{
            id: string;
            type: string;
            rep: string;
            value: number;
            call_offs_enabled: number;
            call_offs_json: string;
            team_members_json?: string;
            archived: number;
          }>();
        const existingMap = new Map(existingRes.results.map((r) => [r.id, r]));
        const incomingIds = new Set<string>();

        for (const r of payload.projects) {
          if (!r || !String(r.id || '').trim()) continue;
          const id = String(r.id).trim();
          incomingIds.add(id);
          const existing = existingMap.get(id);

          if (!existing) {
            if (!perms.createRecords) continue;
            const createdRep = perms.reassignConsultant ? r.rep : auth.user.name;
            const created: CRMRecord = {
              ...r,
              rep: createdRep,
              callOffsEnabled: perms.editCallOffs ? Boolean(r.callOffsEnabled) : false,
              callOffs: perms.editCallOffs && Array.isArray(r.callOffs) ? r.callOffs : [],
              archived: perms.archiveAndCompleteRecords ? Boolean(r.archived) : false,
              teamMembers:
                r.type === 'project'
                  ? normalizeProjectTeamMembers(r.teamMembers, createdRep)
                  : [],
            };
            stmts.push(buildRecordUpsertStatement(db, created));
          } else {
            const existingType = existing.type === 'project' ? 'project' : 'lead';
            const existingTeamMembers = normalizeProjectTeamMembers(
              safeJsonParse<ProjectTeamMember[]>(existing.team_members_json, []),
              existing.rep
            );
            const isTeamWrite =
              getProjectTeamMemberAccess(
                { type: existingType, teamMembers: existingTeamMembers },
                auth.user.name
              ) === 'edit';
            const canEdit = canUserEditRecord(
              { type: existingType, rep: existing.rep, teamMembers: existingTeamMembers },
              auth.user.name,
              perms.editScope
            );
            if (!canEdit) continue;

            const nextRep = perms.reassignConsultant ? r.rep : existing.rep;
            const canManageTeamMembers =
              existingType === 'project' &&
              (existing.rep === auth.user.name || perms.editScope === 'all');
            const canEditCallOffsHere = perms.editCallOffs || isTeamWrite;
            const existingCallOffs = safeJsonParse<ProjectCallOff[]>(existing.call_offs_json, []);
            const merged: CRMRecord = {
              ...r,
              rep: nextRep,
              value: perms.canSeeFinancials ? Number(r.value) || 0 : Number(existing.value) || 0,
              callOffsEnabled: canEditCallOffsHere
                ? Boolean(r.callOffsEnabled)
                : Boolean(existing.call_offs_enabled),
              callOffs: canEditCallOffsHere
                ? Array.isArray(r.callOffs)
                  ? r.callOffs
                  : existingCallOffs
                : existingCallOffs,
              archived: perms.archiveAndCompleteRecords
                ? Boolean(r.archived)
                : Boolean(existing.archived),
              teamMembers:
                existingType === 'project'
                  ? canManageTeamMembers
                    ? normalizeProjectTeamMembers(r.teamMembers, nextRep)
                    : normalizeProjectTeamMembers(existingTeamMembers, nextRep)
                  : [],
            };
            stmts.push(buildRecordUpsertStatement(db, merged));
          }
        }

        if (
          perms.recordViewScope === 'all' &&
          perms.editScope === 'all' &&
          perms.archiveAndCompleteRecords
        ) {
          for (const existing of existingRes.results) {
            if (!incomingIds.has(existing.id)) {
              stmts.push(db.prepare('DELETE FROM crm_records WHERE id = ?').bind(existing.id));
            }
          }
        }
      }

      // 3. Tasks (RBAC-scoped)
      if (Array.isArray(payload.tasks) && perms.createAndEditTasks) {
        const existingTasksRes = await db
          .prepare('SELECT id, assignee, assignees_json FROM crm_tasks')
          .all<{ id: string; assignee: string; assignees_json?: string }>();
        const existingTaskMap = new Map(existingTasksRes.results.map((t) => [t.id, t]));
        const incomingTaskIds = new Set<string>();

        for (const t of payload.tasks) {
          if (!t || !String(t.id || '').trim() || !String(t.text || '').trim()) continue;
          const id = String(t.id).trim();
          incomingTaskIds.add(id);
          const existing = existingTaskMap.get(id);
          const existingAssignees = existing
            ? normalizeTaskAssignees(
                safeJsonParse<string[]>(existing.assignees_json, []),
                existing.assignee
              )
            : [];
          const incomingAssignees = normalizeTaskAssignees(
            t.assignees,
            t.assignee,
            auth.user.name
          );
          if (perms.taskViewScope === 'own') {
            if (
              existing &&
              !isTaskAssignedTo(
                { assignee: existing.assignee, assignees: existingAssignees },
                auth.user.name
              )
            ) {
              continue;
            }
            if (
              !existing &&
              !isTaskAssignedTo(
                { assignee: incomingAssignees.join(', '), assignees: incomingAssignees },
                auth.user.name
              ) &&
              !perms.assignTasksToTeam
            ) {
              continue;
            }
          }
          const finalAssignees = perms.assignTasksToTeam
            ? incomingAssignees.slice(0, 50)
            : existing
            ? existingAssignees
            : [auth.user.name];
          const assignee = finalAssignees.join(', ');
          const priority = VALID_PRIORITIES.has(t.priority) ? t.priority : 'Normal';
          stmts.push(
            db
              .prepare(
                `INSERT INTO crm_tasks (id, text, due_date, assignee, assignees_json, priority, source, done, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
                 ON CONFLICT(id) DO UPDATE SET
                   text = excluded.text,
                   due_date = excluded.due_date,
                   assignee = excluded.assignee,
                   assignees_json = excluded.assignees_json,
                   priority = excluded.priority,
                   source = excluded.source,
                   done = excluded.done,
                   updated_at = datetime('now')`
              )
              .bind(
                id.slice(0, 80),
                String(t.text).slice(0, 500),
                String(t.dueDate || '').slice(0, 30),
                assignee.slice(0, 500),
                JSON.stringify(finalAssignees),
                priority,
                String(t.source || 'Manual').slice(0, 60),
                t.done ? 1 : 0
              )
          );
        }

        if (perms.deleteTasks) {
          for (const existing of existingTasksRes.results) {
            if (incomingTaskIds.has(existing.id)) continue;
            const existingAssignees = normalizeTaskAssignees(
              safeJsonParse<string[]>(existing.assignees_json, []),
              existing.assignee
            );
            if (
              perms.taskViewScope === 'own' &&
              !isTaskAssignedTo(
                { assignee: existing.assignee, assignees: existingAssignees },
                auth.user.name
              )
            ) {
              continue;
            }
            stmts.push(db.prepare('DELETE FROM crm_tasks WHERE id = ?').bind(existing.id));
          }
        }
      }

      // 4. Contacts (RBAC-scoped)
      if (Array.isArray(payload.contacts) && perms.manageContacts) {
        const existingContactsRes = await db
          .prepare('SELECT id FROM crm_contacts')
          .all<{ id: string }>();
        const incomingContactIds = new Set<string>();

        for (const c of payload.contacts) {
          if (!c || !String(c.id || '').trim() || !String(c.name || '').trim()) continue;
          const id = String(c.id).trim();
          incomingContactIds.add(id);
          const salesReps = Array.isArray(c.salesReps)
            ? c.salesReps.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 50)
            : [];
          stmts.push(
            db
              .prepare(
                `INSERT INTO crm_contacts (id, name, company, role, email, phone, sales_reps_json, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
                 ON CONFLICT(id) DO UPDATE SET
                   name = excluded.name,
                   company = excluded.company,
                   role = excluded.role,
                   email = excluded.email,
                   phone = excluded.phone,
                   sales_reps_json = excluded.sales_reps_json,
                   updated_at = datetime('now')`
              )
              .bind(
                id.slice(0, 80),
                String(c.name).slice(0, 160),
                String(c.company || '').slice(0, 160),
                String(c.role || '').slice(0, 120),
                String(c.email || '').slice(0, 160),
                String(c.phone || '').slice(0, 60),
                JSON.stringify(salesReps)
              )
          );
        }

        if (perms.deleteContacts) {
          for (const existing of existingContactsRes.results) {
            if (!incomingContactIds.has(existing.id)) {
              stmts.push(db.prepare('DELETE FROM crm_contacts WHERE id = ?').bind(existing.id));
            }
          }
        }
      }

      // 5. Notifications
      if (Array.isArray(payload.notifications)) {
        for (const n of payload.notifications) {
          if (!n || !String(n.id || '').trim()) continue;
          stmts.push(
            db
              .prepare(
                `INSERT INTO crm_notifications (id, title, message, read, date, updated_at)
                 VALUES (?, ?, ?, ?, ?, datetime('now'))
                 ON CONFLICT(id) DO UPDATE SET
                   read = excluded.read,
                   updated_at = datetime('now')`
              )
              .bind(
                String(n.id).slice(0, 80),
                String(n.title || '').slice(0, 200),
                String(n.message || '').slice(0, 500),
                n.read ? 1 : 0,
                String(n.date || '').slice(0, 30)
              )
          );
        }
      }

      if (stmts.length > 0) {
        await runBatched(db, stmts);
      }
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: 'API route not found.' }, 404);
  } catch (err) {
    console.error('Worker API error:', err);
    return jsonResponse({ error: 'Unable to complete database operation.' }, 500);
  }
}
