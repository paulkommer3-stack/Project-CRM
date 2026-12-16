import type {
  CRMContact,
  CRMNotification,
  CRMRecord,
  CRMSettings,
  CRMTask,
  CRMUser,
} from '../types/crm';

export interface D1BootstrapResponse {
  mode: 'd1';
  users: CRMUser[];
  customLogo: string;
  requirePasscodeForAdmin: boolean;
  hasAdminPasscode: boolean;
  usesEnvPasscode: boolean;
}

export interface D1StatePayload {
  projects: CRMRecord[];
  contacts: CRMContact[];
  tasks: CRMTask[];
  notifications: CRMNotification[];
  settings: CRMSettings;
}

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) return null;
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function probeD1Bootstrap(): Promise<{
  available: boolean;
  bootstrap?: D1BootstrapResponse;
  configError?: string;
}> {
  try {
    const res = await fetch('/api/crm/bootstrap', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const body = await parseJsonSafe<D1BootstrapResponse & { error?: string }>(res);
    if (!body) {
      return { available: false };
    }
    if (res.status === 503) {
      return {
        available: true,
        configError: body.error || 'Cloudflare D1 binding "DB" is not configured yet.',
      };
    }
    if (!res.ok || body.mode !== 'd1') {
      return { available: false };
    }
    return { available: true, bootstrap: body };
  } catch {
    return { available: false };
  }
}

export async function d1ClaimPasscode(
  userId: string,
  passcode: string
): Promise<{ token: string; user: CRMUser }> {
  const res = await fetch('/api/crm/auth/claim-passcode', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, passcode }),
  });
  const body = await parseJsonSafe<{ token?: string; user?: CRMUser; error?: string }>(res);
  if (!res.ok || !body?.token || !body?.user) {
    throw new Error(body?.error || 'Unable to set initial passcode.');
  }
  return { token: body.token, user: body.user };
}

export async function d1Login(
  userId: string,
  passcode?: string
): Promise<{ token: string; user: CRMUser }> {
  const res = await fetch('/api/crm/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, passcode: passcode || '' }),
  });
  const body = await parseJsonSafe<{
    token?: string;
    user?: CRMUser;
    error?: string;
    code?: string;
  }>(res);
  if (!res.ok || !body?.token || !body?.user) {
    const err = new Error(body?.error || 'Sign-in failed.') as Error & { code?: string };
    err.code = body?.code;
    throw err;
  }
  return { token: body.token, user: body.user };
}

export async function d1Logout(token: string): Promise<void> {
  await fetch('/api/crm/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => undefined);
}

export async function d1VerifyAdminPasscode(token: string, passcode: string): Promise<boolean> {
  const res = await fetch('/api/crm/auth/verify-passcode', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ passcode }),
  });
  return res.ok;
}

export async function d1UpdateAdminPasscode(token: string, passcode: string): Promise<void> {
  const res = await fetch('/api/crm/auth/passcode', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ passcode }),
  });
  const body = await parseJsonSafe<{ error?: string }>(res);
  if (!res.ok) {
    throw new Error(body?.error || 'Unable to update passcode.');
  }
}

export async function d1FetchState(token: string): Promise<D1StatePayload> {
  const res = await fetch('/api/crm/state', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await parseJsonSafe<D1StatePayload & { error?: string }>(res);
  if (!res.ok || !body) {
    throw new Error(body?.error || 'Unable to load workspace from Cloudflare D1.');
  }
  return body;
}

export async function d1SaveState(token: string, payload: D1StatePayload): Promise<void> {
  const res = await fetch('/api/crm/state', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await parseJsonSafe<{ error?: string }>(res);
    throw new Error(body?.error || 'Unable to save changes to Cloudflare D1.');
  }
}

export async function d1SeedDemoData(token: string): Promise<D1StatePayload> {
  const res = await fetch('/api/crm/seed', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await parseJsonSafe<D1StatePayload & { error?: string }>(res);
  if (!res.ok || !body) {
    throw new Error(body?.error || 'Unable to reset demo records in Cloudflare D1.');
  }
  return body;
}
