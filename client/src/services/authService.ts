import type {
  AdminSetupPayload,
  AdminStatusResponse,
  AuthResponse,
  User,
} from '../types/index';
import { ApiError, api, getAuthToken, setAuthToken } from './api';

function normalizeUser(raw: User): User {
  return {
    id: raw.id || raw._id || '',
    _id: raw._id || raw.id,
    name: raw.name,
    email: raw.email,
    role: raw.role === 'admin' ? 'admin' : 'user',
  };
}

async function authenticate(path: string, credentials: object): Promise<AuthResponse> {
  const response = await api.post<AuthResponse>('/auth/' + path, credentials);
  setAuthToken(response.token);
  return { ...response, user: normalizeUser(response.user) };
}

export function login(email: string, password: string) {
  return authenticate('login', { email: email.trim().toLowerCase(), password });
}

export function register(name: string, email: string, password: string) {
  return authenticate('register', { name: name.trim(), email: email.trim().toLowerCase(), password });
}

export async function getAdminStatus(): Promise<AdminStatusResponse> {
  return api.get<AdminStatusResponse>('/auth/admin-status');
}

export function setupFirstAdmin({ name, email, password, passcode }: AdminSetupPayload) {
  return authenticate('admin-setup', {
    name: name.trim(), email: email.trim().toLowerCase(), password, passcode: passcode?.trim() || undefined,
  });
}

export async function getCurrentUser(): Promise<User | null> {
  if (!getAuthToken()) return null;
  try {
    const user = await api.get<User>('/auth/me');
    return normalizeUser(user);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export async function logout(): Promise<void> {
  try {
    if (getAuthToken()) {
      await api.post<void>('/auth/logout');
    }
  } finally {
    setAuthToken(null);
  }
}
