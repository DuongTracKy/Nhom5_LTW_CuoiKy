import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  AdminSetupPayload,
  AdminStatusResponse,
  Booking,
  User,
} from '../types/index';
import { getAuthToken, setUnauthorizedHandler } from '../services/api';
import * as authService from '../services/authService';
import * as bookingService from '../services/bookingService';

interface AppContextValue {
  user: User | null;
  myTickets: Booking[];
  ticketsLoading: boolean;
  ticketError: string;
  adminStatus: AdminStatusResponse | null;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  setupAdmin: (payload: AdminSetupPayload) => Promise<User>;
  logout: () => Promise<void>;
  refreshTickets: () => Promise<void>;
  refreshAdminStatus: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [restoreError, setRestoreError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [restoring, setRestoring] = useState(Boolean(getAuthToken()));
  const [ticketError, setTicketError] = useState('');
  const [myTickets, setMyTickets] = useState<Booking[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [adminStatus, setAdminStatus] = useState<AdminStatusResponse | null>(null);

  const refreshAdminStatus = useCallback(async () => {
    try {
      const status = await authService.getAdminStatus();
      setAdminStatus(status);
    } catch {
      setAdminStatus(null);
    }
  }, []);

  const refreshTickets = useCallback(async () => {
    if (!user) {
      setTicketsLoading(false);
      setTicketError('');
      setMyTickets([]);
      return;
    }
    const session = getAuthToken();
    try {
      setTicketError('');
      setTicketsLoading(true);
      const list = await bookingService.getMyBookings();
      if (session === getAuthToken()) setMyTickets(list);
    } catch {
      if (session === getAuthToken()) setTicketError('Không tải được danh sách vé. Hãy thử tải lại trước khi đặt thêm vé.');
    } finally {
      if (session === getAuthToken()) setTicketsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setMyTickets([]);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let active = true;
    if (getAuthToken()) {
      setRestoreError(false);
      void authService.getCurrentUser().then(current => {
        if (active) {
          setUser(current);
          setRestoring(false);
        }
      }).catch(() => {
        if (active) setRestoreError(true);
      });
    } else {
      setRestoring(false);
    }
    void refreshAdminStatus();
    return () => { active = false; };
  }, [refreshAdminStatus, attempt]);

  useEffect(() => {
    void refreshTickets();
  }, [refreshTickets]);

  async function login(email: string, password: string): Promise<User> {
    const res = await authService.login(email, password);
    setMyTickets([]);
    setUser(res.user);
    return res.user;
  }

  async function register(name: string, email: string, password: string): Promise<User> {
    const res = await authService.register(name, email, password);
    setMyTickets([]);
    setUser(res.user);
    return res.user;
  }

  async function setupAdmin(payload: AdminSetupPayload): Promise<User> {
    const res = await authService.setupFirstAdmin(payload);
    setMyTickets([]);
    setUser(res.user);
    await refreshAdminStatus();
    return res.user;
  }

  async function logout(): Promise<void> {
    await authService.logout().catch(() => undefined);
    setUser(null);
    setMyTickets([]);
  }

  if (restoreError && restoring) return (
    <div className="status-panel" role="alert">
      <p>Chưa thể kết nối để kiểm tra phiên đăng nhập.</p>
      <button className="btn btn-outline" onClick={() => setAttempt(n => n + 1)}>Thử lại</button>
    </div>
  );
  if (restoring) return <p role="status">Đang kiểm tra phiên đăng nhập…</p>;

  return (
    <AppContext.Provider
      value={{
        user,
        myTickets,
        ticketsLoading,
        ticketError,
        adminStatus,
        login,
        register,
        setupAdmin,
        logout,
        refreshTickets,
        refreshAdminStatus,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp phải được gọi bên trong AppProvider');
  return context;
}
