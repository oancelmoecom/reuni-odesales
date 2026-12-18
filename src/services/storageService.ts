import type { AuthUser, WorkspaceData } from '../types/sales';
import { createEmptyWorkspace } from '../utils/salesEngine';

const SESSION_KEY = 'sales_control_session_token';
const WORKSPACE_PREFIX = 'sales_control_workspace_v1_';

export function getSavedSessionToken(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function saveSessionToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(SESSION_KEY, token);
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadLocalWorkspace(userId: string): WorkspaceData | null {
  try {
    const raw = localStorage.getItem(`${WORKSPACE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceData;
    if (!Array.isArray(parsed.meetings)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveLocalWorkspace(userId: string, data: WorkspaceData): void {
  try {
    localStorage.setItem(`${WORKSPACE_PREFIX}${userId}`, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

export async function apiRegisterLocal(params: {
  name: string;
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erro ao criar conta.');
  saveSessionToken(data.token);
  return data;
}

export async function apiLoginLocal(params: {
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erro ao autenticar.');
  saveSessionToken(data.token);
  return data;
}

export async function apiExchangeGoogleSession(accessToken: string): Promise<{
  token: string;
  user: AuthUser;
}> {
  const res = await fetch('/api/auth/google-session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accessToken }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erro ao iniciar sessão Google.');
  saveSessionToken(data.token);
  return data;
}

export async function apiUpdateProfile(
  token: string,
  params: { name: string }
): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch('/api/auth/profile', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erro ao atualizar perfil.');
  saveSessionToken(data.token);
  return data;
}

export async function apiFetchCurrentUser(token: string): Promise<AuthUser | null> {
  try {
    const res = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.user ?? null;
  } catch {
    return null;
  }
}

function workspaceHasRecords(w: WorkspaceData): boolean {
  return (
    w.meetings.length > 0 ||
    w.clients.length > 0 ||
    w.movements.length > 0 ||
    w.auditLog.length > 0
  );
}

export async function fetchWorkspaceData(token: string, userId: string): Promise<WorkspaceData> {
  const local = loadLocalWorkspace(userId);
  try {
    const res = await fetch('/api/workspace', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      return local ?? createEmptyWorkspace();
    }
    const json = (await res.json()) as { workspace?: WorkspaceData };
    const serverData = json.workspace ?? createEmptyWorkspace();

    // If server restarted cleanly and local cache has user records, restore to server seamlessly
    if (!workspaceHasRecords(serverData) && local && workspaceHasRecords(local)) {
      await persistWorkspaceData(token, userId, local);
      return local;
    }

    saveLocalWorkspace(userId, serverData);
    return serverData;
  } catch {
    return local ?? createEmptyWorkspace();
  }
}

export async function persistWorkspaceData(
  token: string | null,
  userId: string,
  data: WorkspaceData
): Promise<void> {
  saveLocalWorkspace(userId, data);
  if (!token) return;
  try {
    await fetch('/api/workspace', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ workspace: data }),
    });
  } catch {
    // localStorage backup remains intact
  }
}
