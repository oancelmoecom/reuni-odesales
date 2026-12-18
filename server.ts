import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import type { WorkspaceData } from './src/types/sales';

interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash?: string;
  passwordSalt?: string;
  provider: 'local' | 'google';
  photoURL?: string;
  createdAt: string;
}

interface DatabaseSchema {
  users: Record<string, StoredUser>;
  workspaces: Record<string, WorkspaceData>;
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'sales_control_db.json');
const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update(process.cwd() + '_sales_control_vault').digest('hex');

function ensureDb(): DatabaseSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial: DatabaseSchema = { users: {}, workspaces: {} };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as DatabaseSchema;
    return {
      users: parsed.users ?? {},
      workspaces: parsed.workspaces ?? {},
    };
  } catch {
    return { users: {}, workspaces: {} };
  }
}

function saveDb(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

function emptyWorkspace(): WorkspaceData {
  return {
    meetings: [],
    clients: [],
    movements: [],
    auditLog: [],
    products: [],
    settings: {
      timezone: 'America/Sao_Paulo',
      currency: 'BRL',
      monthlyGoal: 0,
      googleCalendarConnected: false,
      defaultMeetingDurationMin: 60,
      workdayStartTime: '08:00',
      workdayEndTime: '20:00',
      defaultAgendaView: 'mensal',
      blockTimeConflicts: true,
    },
  };
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function createSessionToken(payload: { userId: string; email: string; name: string; provider: 'local' | 'google' }): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 30; // 30 days
  const data = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifySessionToken(token: string): { userId: string; email: string; name: string; provider: 'local' | 'google' } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf-8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return {
      userId: String(parsed.userId),
      email: String(parsed.email),
      name: String(parsed.name),
      provider: parsed.provider === 'google' ? 'google' : 'local',
    };
  } catch {
    return null;
  }
}

function getAuthSession(req: express.Request) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return verifySessionToken(header.slice(7).trim());
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timezone: 'America/Sao_Paulo' });
  });

  app.post('/api/auth/register', (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!name || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Informe um nome e e-mail válidos.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
      return;
    }

    const db = ensureDb();
    const existing = Object.values(db.users).find((u) => u.email === email && u.provider === 'local');
    if (existing) {
      res.status(409).json({ error: 'Já existe uma conta cadastrada com este e-mail.' });
      return;
    }

    const userId = `loc_${crypto.randomBytes(8).toString('hex')}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);

    const newUser: StoredUser = {
      id: userId,
      name,
      email,
      passwordHash,
      passwordSalt: salt,
      provider: 'local',
      createdAt: new Date().toISOString(),
    };

    db.users[userId] = newUser;
    if (!db.workspaces[userId]) {
      db.workspaces[userId] = emptyWorkspace();
    }
    saveDb(db);

    const token = createSessionToken({ userId, email, name, provider: 'local' });
    res.json({
      token,
      user: { id: userId, name, email, provider: 'local' },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!email || !password) {
      res.status(400).json({ error: 'Informe e-mail e senha.' });
      return;
    }

    const db = ensureDb();
    const user = Object.values(db.users).find((u) => u.email === email && u.provider === 'local');
    if (!user || !user.passwordHash || !user.passwordSalt) {
      res.status(401).json({ error: 'E-mail ou senha inválidos.' });
      return;
    }

    const candidateHash = hashPassword(password, user.passwordSalt);
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(user.passwordHash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'E-mail ou senha inválidos.' });
      return;
    }

    const token = createSessionToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      provider: 'local',
    });
    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, provider: 'local' },
    });
  });

  app.post('/api/auth/google-session', async (req, res) => {
    const accessToken = String(req.body?.accessToken ?? '').trim();
    if (!accessToken) {
      res.status(400).json({ error: 'Token de autenticação Google ausente.' });
      return;
    }

    try {
      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!userInfoRes.ok) {
        res.status(401).json({ error: 'Não foi possível validar sua conta Google.' });
        return;
      }
      const gUser = (await userInfoRes.json()) as {
        sub?: string;
        email?: string;
        name?: string;
        picture?: string;
      };

      const gId = gUser.sub || gUser.email;
      if (!gId) {
        res.status(401).json({ error: 'Conta Google sem identificador válido.' });
        return;
      }

      const userId = `g_${gId}`;
      const db = ensureDb();
      const existing = db.users[userId];
      const email = (gUser.email || existing?.email || '').toLowerCase();
      const name = existing?.name || gUser.name || email.split('@')[0] || 'Executivo';

      db.users[userId] = {
        id: userId,
        name,
        email,
        provider: 'google',
        photoURL: gUser.picture ?? existing?.photoURL,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      };
      if (!db.workspaces[userId]) {
        db.workspaces[userId] = emptyWorkspace();
      }
      saveDb(db);

      const token = createSessionToken({ userId, email, name, provider: 'google' });
      res.json({
        token,
        user: {
          id: userId,
          name,
          email,
          photoURL: db.users[userId].photoURL,
          provider: 'google',
        },
      });
    } catch {
      res.status(500).json({ error: 'Erro interno ao autenticar conta Google.' });
    }
  });

  app.patch('/api/auth/profile', (req, res) => {
    const session = getAuthSession(req);
    if (!session) {
      res.status(401).json({ error: 'Não autenticado.' });
      return;
    }
    const nextName = String(req.body?.name ?? '').trim();
    if (!nextName || nextName.length < 2) {
      res.status(400).json({ error: 'Informe um nome válido (mínimo 2 caracteres).' });
      return;
    }

    const db = ensureDb();
    const existing = db.users[session.userId];
    if (existing) {
      db.users[session.userId] = {
        ...existing,
        name: nextName,
      };
      saveDb(db);
    }

    const token = createSessionToken({
      userId: session.userId,
      email: existing?.email ?? session.email,
      name: nextName,
      provider: session.provider,
    });

    res.json({
      token,
      user: {
        id: session.userId,
        name: nextName,
        email: existing?.email ?? session.email,
        photoURL: existing?.photoURL,
        provider: session.provider,
      },
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const session = getAuthSession(req);
    if (!session) {
      res.status(401).json({ error: 'Não autenticado.' });
      return;
    }
    const db = ensureDb();
    const user = db.users[session.userId];
    res.json({
      user: {
        id: session.userId,
        name: user?.name ?? session.name,
        email: user?.email ?? session.email,
        photoURL: user?.photoURL,
        provider: session.provider,
      },
    });
  });

  app.get('/api/workspace', (req, res) => {
    const session = getAuthSession(req);
    if (!session) {
      res.status(401).json({ error: 'Não autenticado.' });
      return;
    }
    const db = ensureDb();
    const data = db.workspaces[session.userId] ?? emptyWorkspace();
    res.json({ workspace: data });
  });

  app.put('/api/workspace', (req, res) => {
    const session = getAuthSession(req);
    if (!session) {
      res.status(401).json({ error: 'Não autenticado.' });
      return;
    }
    const workspace = req.body?.workspace as WorkspaceData | undefined;
    if (!workspace || !Array.isArray(workspace.meetings) || !Array.isArray(workspace.movements)) {
      res.status(400).json({ error: 'Estrutura de dados inválida.' });
      return;
    }

    const db = ensureDb();
    db.workspaces[session.userId] = workspace;
    saveDb(db);
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SALES CONTROL server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
