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

export async function login(email: string, password: string): Promise<AuthResponse> {
  const response = await api.post<AuthResponse>('/auth/login', {
    email: email.trim().toLowerCase(),
    password,
  });
  const normalized: AuthResponse = {
    ...response,
    user: normalizeUser(response.user),
  };
  setAuthToken(normalized.token);
  return normalized;
}

export async function register(
  name: string,
  email: string,
  password: string
): Promise<AuthResponse> {
  const response = await api.post<AuthResponse>('/auth/register', {
    name: name.trim(),
    email: email.trim().toLowerCase(),
    password,
  });
  const normalized: AuthResponse = {
    ...response,
    user: normalizeUser(response.user),
  };
  if (normalized.token) {
    setAuthToken(normalized.token);
  }
  return normalized;
}

export async function getAdminStatus(): Promise<AdminStatusResponse> {
  return api.get<AdminStatusResponse>('/auth/admin-status');
}

export async function setupFirstAdmin(payload: AdminSetupPayload): Promise<AuthResponse> {
  const response = await api.post<AuthResponse>('/auth/admin-setup', {
    name: payload.name.trim(),
    email: payload.email.trim().toLowerCase(),
    password: payload.password,
    passcode: payload.passcode?.trim() || undefined,
  });
  const normalized: AuthResponse = {
    ...response,
    user: normalizeUser(response.user),
  };
  if (normalized.token) {
    setAuthToken(normalized.token);
  }
  return normalized;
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
