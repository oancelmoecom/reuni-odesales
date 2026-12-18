import oauthConfig from '../../firebase-applet-config.json';

export const CALENDAR_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/calendar.events',
] as const;

interface TokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: TokenResponse) => void;
            error_callback?: (error: { type?: string; message?: string }) => void;
          }) => GisTokenClient;
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

// Strictly in-memory OAuth access token cache (never written to localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let gisLoadPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Ambiente sem navegador disponível.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gisLoadPromise = null;
          reject(new Error('Não foi possível carregar o serviço de login do Google.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Não foi possível conectar aos servidores do Google neste momento.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export interface GoogleProfileInfo {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

export async function signInWithGoogleCalendar(): Promise<{
  accessToken: string;
  profile: GoogleProfileInfo;
}> {
  const clientId = oauthConfig.oAuthClientId;
  if (!clientId) {
    throw new Error('Cliente Google OAuth não configurado para este aplicativo.');
  }

  await loadGoogleIdentityScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Serviço de autenticação Google indisponível neste navegador.');
  }

  const accessToken = await new Promise<string>((resolve, reject) => {
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Tempo limite excedido ao aguardar login com o Google.'));
      }
    }, 90000);

    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: CALENDAR_SCOPES.join(' '),
      callback: (resp) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);

        if (resp.error || !resp.access_token) {
          if (resp.error === 'access_denied') {
            reject(new Error('Permissão negada na conta Google. Tente novamente e autorize o acesso.'));
            return;
          }
          reject(new Error('Não foi possível concluir a autenticação com sua conta Google.'));
          return;
        }

        resolve(resp.access_token);
      },
      error_callback: (err) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);

        if (err?.type === 'popup_closed') {
          reject(new Error('Janela do Google fechada antes de concluir o acesso.'));
          return;
        }
        if (err?.type === 'popup_failed_to_open') {
          reject(
            new Error(
              'O navegador bloqueou a janela do Google. Libere pop-ups para este site e tente novamente.'
            )
          );
          return;
        }
        reject(new Error('Não foi possível abrir o login do Google neste navegador.'));
      },
    });

    client.requestAccessToken({ prompt: 'select_account' });
  });

  const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!profileRes.ok) {
    throw new Error('Não foi possível obter os dados da sua conta Google.');
  }
  const profileJson = (await profileRes.json()) as {
    sub?: string;
    email?: string;
    name?: string;
    picture?: string;
  };

  if (!profileJson.sub && !profileJson.email) {
    throw new Error('Conta Google sem identificador válido.');
  }

  cachedAccessToken = accessToken;

  return {
    accessToken,
    profile: {
      sub: profileJson.sub || profileJson.email || 'google_user',
      email: (profileJson.email || '').toLowerCase(),
      name: profileJson.name || profileJson.email?.split('@')[0] || 'Usuário Google',
      picture: profileJson.picture,
    },
  };
}

export function getInMemoryCalendarToken(): string | null {
  return cachedAccessToken;
}

export function clearInMemoryCalendarToken(): void {
  cachedAccessToken = null;
}

export async function signOutGoogle(): Promise<void> {
  const token = cachedAccessToken;
  cachedAccessToken = null;
  if (token && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(token);
    } catch {
      // ignore revoke errors
    }
  }
}
