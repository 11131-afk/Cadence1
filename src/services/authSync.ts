import type { AuthUser, CadenceUserState } from '../types/cadence';

export interface AuthResult {
  user: AuthUser;
  state: CadenceUserState | null;
}

export interface AuthSyncProvider {
  readonly kind: 'server' | 'local';
  getSession(): Promise<{ user: AuthUser | null; state: CadenceUserState | null }>;
  signUp(params: {
    name: string;
    email: string;
    password: string;
    initialState: CadenceUserState;
  }): Promise<AuthResult>;
  signIn(params: { email: string; password: string }): Promise<AuthResult>;
  signOut(): Promise<void>;
  syncState(state: CadenceUserState): Promise<{ syncedAt: string }>;
  continueAsGuest(initialState: CadenceUserState): Promise<AuthResult>;
}

interface StoredLocalAccount {
  id: string;
  name: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  state: CadenceUserState | null;
}

const LOCAL_ACCOUNTS_KEY = 'cadence_local_accounts_v1';
const LOCAL_SESSION_KEY = 'cadence_local_session_v1';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return toHex(bytes);
}

async function hashPasswordWithSalt(password: string, salt: string): Promise<string> {
  const input = new TextEncoder().encode(`${salt}:${password}`);
  if (typeof window !== 'undefined' && window.crypto?.subtle?.digest) {
    const digest = await window.crypto.subtle.digest('SHA-256', input);
    return toHex(new Uint8Array(digest));
  }
  // Deterministic fallback only if Web Crypto subtle is unavailable in a non-secure context
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    h1 ^= input[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= input[i] + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function readLocalAccounts(): Record<string, StoredLocalAccount> {
  try {
    const raw = window.localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, StoredLocalAccount>;
    }
  } catch {
    // Ignore storage read errors
  }
  return {};
}

function writeLocalAccounts(accounts: Record<string, StoredLocalAccount>) {
  try {
    window.localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore quota errors
  }
}

function readLocalSession(): { userId: string; isGuest?: boolean; guestUser?: AuthUser; guestState?: CadenceUserState | null } | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as {
        userId: string;
        isGuest?: boolean;
        guestUser?: AuthUser;
        guestState?: CadenceUserState | null;
      };
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

function writeLocalSession(
  session: { userId: string; isGuest?: boolean; guestUser?: AuthUser; guestState?: CadenceUserState | null } | null
) {
  try {
    if (!session) {
      window.localStorage.removeItem(LOCAL_SESSION_KEY);
    } else {
      window.localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors
  }
}

function toPublicAuthUser(acc: StoredLocalAccount): AuthUser {
  return {
    id: acc.id,
    name: acc.name,
    email: acc.email,
    createdAt: acc.createdAt,
  };
}

export class LocalWebCryptoAuthSyncProvider implements AuthSyncProvider {
  readonly kind = 'local' as const;

  async getSession(): Promise<{ user: AuthUser | null; state: CadenceUserState | null }> {
    const session = readLocalSession();
    if (!session) return { user: null, state: null };

    if (session.isGuest && session.guestUser) {
      return { user: session.guestUser, state: session.guestState ?? null };
    }

    const accounts = readLocalAccounts();
    const account = accounts[session.userId];
    if (!account) {
      writeLocalSession(null);
      return { user: null, state: null };
    }
    return { user: toPublicAuthUser(account), state: account.state ?? null };
  }

  async signUp({
    name,
    email,
    password,
    initialState,
  }: {
    name: string;
    email: string;
    password: string;
    initialState: CadenceUserState;
  }): Promise<AuthResult> {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || !cleanEmail || !password) {
      throw new Error('Please fill in your name, email, and password.');
    }
    if (cleanName.length > 60) {
      throw new Error('Display name must be 60 characters or fewer.');
    }
    if (!EMAIL_PATTERN.test(cleanEmail) || cleanEmail.length > 120) {
      throw new Error('Please enter a valid email address.');
    }
    if (password.length < 6 || password.length > 128) {
      throw new Error('Password must be between 6 and 128 characters.');
    }

    const accounts = readLocalAccounts();
    const duplicate = Object.values(accounts).find((a) => a.email === cleanEmail);
    if (duplicate) {
      throw new Error('An account with that email already exists. Try signing in.');
    }

    const id = `loc_${generateSalt().slice(0, 16)}`;
    const salt = generateSalt();
    const passwordHash = await hashPasswordWithSalt(password, salt);
    const now = new Date().toISOString();
    const stampedState: CadenceUserState = { ...initialState, updatedAt: now };

    const record: StoredLocalAccount = {
      id,
      name: cleanName,
      email: cleanEmail,
      passwordSalt: salt,
      passwordHash,
      createdAt: now,
      state: stampedState,
    };

    accounts[id] = record;
    writeLocalAccounts(accounts);
    writeLocalSession({ userId: id });

    return {
      user: toPublicAuthUser(record),
      state: stampedState,
    };
  }

  async signIn({ email, password }: { email: string; password: string }): Promise<AuthResult> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error('Please enter both email and password.');
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    const accounts = readLocalAccounts();
    const account = Object.values(accounts).find((a) => a.email === cleanEmail);
    if (!account) {
      throw new Error('Incorrect email or password.');
    }

    const candidateHash = await hashPasswordWithSalt(password, account.passwordSalt);
    if (!constantTimeEqual(candidateHash, account.passwordHash)) {
      throw new Error('Incorrect email or password.');
    }

    writeLocalSession({ userId: account.id });
    return {
      user: toPublicAuthUser(account),
      state: account.state ?? null,
    };
  }

  async signOut(): Promise<void> {
    writeLocalSession(null);
  }

  async syncState(state: CadenceUserState): Promise<{ syncedAt: string }> {
    const session = readLocalSession();
    if (!session) {
      throw new Error('Please sign in to sync your workout progress.');
    }
    const syncedAt = new Date().toISOString();
    const stampedState: CadenceUserState = { ...state, updatedAt: syncedAt };

    if (session.isGuest && session.guestUser) {
      writeLocalSession({ ...session, guestState: stampedState });
      return { syncedAt };
    }

    const accounts = readLocalAccounts();
    const account = accounts[session.userId];
    if (!account) {
      throw new Error('Account session is no longer active.');
    }

    account.state = stampedState;
    accounts[session.userId] = account;
    writeLocalAccounts(accounts);
    return { syncedAt };
  }

  async continueAsGuest(initialState: CadenceUserState): Promise<AuthResult> {
    const now = new Date().toISOString();
    const guestUser: AuthUser = {
      id: 'guest_demo',
      name: 'Guest Athlete',
      email: 'guest@local.cadence',
      createdAt: now,
      isGuest: true,
    };
    const stampedState: CadenceUserState = { ...initialState, updatedAt: now };
    writeLocalSession({
      userId: guestUser.id,
      isGuest: true,
      guestUser,
      guestState: stampedState,
    });
    return {
      user: guestUser,
      state: stampedState,
    };
  }
}

class HybridAuthSyncProvider implements AuthSyncProvider {
  readonly kind = 'server' as const;
  private localFallback = new LocalWebCryptoAuthSyncProvider();

  private async tryFetch(input: string, init?: RequestInit): Promise<Response | null> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return null;
    }
    try {
      const res = await fetch(input, {
        ...init,
        credentials: 'include',
      });
      // If static hosting (e.g. GitHub Pages 405/404) or offline fallback returns HTML/non-JSON, fall back to local provider
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (
        res.status === 404 ||
        res.status === 405 ||
        res.status === 501 ||
        contentType.includes('text/html') ||
        (!res.ok && !contentType.includes('application/json'))
      ) {
        return null;
      }
      return res;
    } catch {
      return null;
    }
  }

  async getSession(): Promise<{ user: AuthUser | null; state: CadenceUserState | null }> {
    const localSession = await this.localFallback.getSession();
    if (localSession.user) {
      return localSession;
    }

    const res = await this.tryFetch('/api/auth/me');
    if (!res || !res.ok) {
      return { user: null, state: null };
    }
    const data = (await res.json().catch(() => ({}))) as {
      user?: AuthUser | null;
      state?: CadenceUserState | null;
    };
    return {
      user: data.user ?? null,
      state: data.state ?? null,
    };
  }

  async signUp(params: {
    name: string;
    email: string;
    password: string;
    initialState: CadenceUserState;
  }): Promise<AuthResult> {
    const cleanName = params.name.trim();
    const cleanEmail = params.email.trim().toLowerCase();
    if (!cleanName || !cleanEmail || !params.password) {
      throw new Error('Please fill in your name, email, and password.');
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (params.password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    const res = await this.tryFetch('/api/auth/signup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'CadenceApp',
      },
      body: JSON.stringify({
        name: cleanName,
        email: cleanEmail,
        password: params.password,
        initialState: params.initialState,
      }),
    });

    if (!res) {
      return this.localFallback.signUp(params);
    }

    const data = (await res.json().catch(() => ({}))) as {
      user?: AuthUser;
      state?: CadenceUserState | null;
      error?: string;
    };

    if (!res.ok || !data.user) {
      throw new Error(data.error || 'Unable to create account.');
    }

    // Clear any leftover local guest session when signing into a server account
    await this.localFallback.signOut();
    return { user: data.user, state: data.state ?? null };
  }

  async signIn(params: { email: string; password: string }): Promise<AuthResult> {
    const cleanEmail = params.email.trim().toLowerCase();
    if (!cleanEmail || !params.password) {
      throw new Error('Please enter both email and password.');
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    const res = await this.tryFetch('/api/auth/signin', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'CadenceApp',
      },
      body: JSON.stringify({ email: cleanEmail, password: params.password }),
    });

    if (!res) {
      return this.localFallback.signIn(params);
    }

    const data = (await res.json().catch(() => ({}))) as {
      user?: AuthUser;
      state?: CadenceUserState | null;
      error?: string;
    };

    if (!res.ok || !data.user) {
      // If server doesn't have the user (e.g. created while offline), check local Web Crypto accounts
      if (res.status === 401) {
        try {
          return await this.localFallback.signIn(params);
        } catch {
          throw new Error(data.error || 'Incorrect email or password.');
        }
      }
      throw new Error(data.error || 'Unable to sign in.');
    }

    await this.localFallback.signOut();
    return { user: data.user, state: data.state ?? null };
  }

  async signOut(): Promise<void> {
    await this.localFallback.signOut();
    await this.tryFetch('/api/auth/signout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'CadenceApp',
      },
    });
  }

  async syncState(state: CadenceUserState): Promise<{ syncedAt: string }> {
    const localSession = await this.localFallback.getSession();
    if (localSession.user) {
      return this.localFallback.syncState(state);
    }

    const res = await this.tryFetch('/api/account/state', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'CadenceApp',
      },
      body: JSON.stringify(state),
    });

    if (!res) {
      throw new Error('Offline — progress saved locally on this device.');
    }
    if (res.status === 401) {
      const err = new Error('Session expired. Please sign in again.') as Error & { status?: number };
      err.status = 401;
      throw err;
    }
    if (!res.ok) {
      throw new Error('Unable to sync progress right now.');
    }

    const data = (await res.json().catch(() => ({}))) as { syncedAt?: string };
    return { syncedAt: data.syncedAt || new Date().toISOString() };
  }

  async continueAsGuest(initialState: CadenceUserState): Promise<AuthResult> {
    return this.localFallback.continueAsGuest(initialState);
  }
}

export const authSyncProvider: AuthSyncProvider = new HybridAuthSyncProvider();
