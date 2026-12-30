import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

const IDLE_TIMEOUT_DEFAULT_MIN = 10; // Leader Absensi, Admin, Manager
const IDLE_TIMEOUT_PRODUCTION_MIN = 15; // Petugas Input Cutting & PPIC
const LAST_ACTIVITY_KEY = 'usg_last_activity';
const LAST_ROLE_KEY = 'usg_last_role';

function getIdleMinutesForRole(role) {
  return role === 'leader' || role === 'ppic'
    ? IDLE_TIMEOUT_PRODUCTION_MIN
    : IDLE_TIMEOUT_DEFAULT_MIN;
}

function getLastRole() {
  try {
    return localStorage.getItem(LAST_ROLE_KEY) || '';
  } catch {
    return '';
  }
}

function saveLastRole(role) {
  try {
    if (role) localStorage.setItem(LAST_ROLE_KEY, role);
    else localStorage.removeItem(LAST_ROLE_KEY);
  } catch {
    // ignore storage errors
  }
}

function getLastActivity() {
  try {
    return Number(localStorage.getItem(LAST_ACTIVITY_KEY) || 0);
  } catch {
    return 0;
  }
}

function touchLastActivity() {
  try {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

function clearLastActivity() {
  try {
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    localStorage.removeItem(LAST_ROLE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [idleLoggedOutMin, setIdleLoggedOutMin] = useState(0);
  const lastTouchRef = useRef(0);

  const performIdleLogout = useCallback(async (minutes = IDLE_TIMEOUT_DEFAULT_MIN) => {
    const token = localStorage.getItem('usg_auth_token');
    if (token) {
      api.post('/auth/logout').catch(() => {});
    }
    localStorage.removeItem('usg_auth_token');
    clearLastActivity();
    setUser(null);
    setIdleLoggedOutMin(minutes);
  }, []);

  const fetchMe = useCallback(async () => {
    const token = localStorage.getItem('usg_auth_token');
    if (!token) {
      clearLastActivity();
      setUser(null);
      setLoading(false);
      return;
    }

    // Check if session already expired while phone was locked / app was closed
    const lastAct = getLastActivity();
    const cachedMins = getIdleMinutesForRole(getLastRole());
    if (lastAct > 0 && Date.now() - lastAct >= cachedMins * 60 * 1000) {
      await performIdleLogout(cachedMins);
      setLoading(false);
      return;
    }

    try {
      const res = await api.get('/auth/me');
      saveLastRole(res.data.user?.role);
      touchLastActivity();
      setUser(res.data.user);
    } catch {
      localStorage.removeItem('usg_auth_token');
      clearLastActivity();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [performIdleLogout]);

  useEffect(() => {
    fetchMe();
    const handleUnauth = () => {
      clearLastActivity();
      setUser(null);
    };
    window.addEventListener('usg-unauthorized', handleUnauth);
    return () => window.removeEventListener('usg-unauthorized', handleUnauth);
  }, [fetchMe]);

  // Track user activity & enforce role-based idle timeout (15m Cutting/PPIC, 10m Attendance/Admin/Manager)
  useEffect(() => {
    if (!user) return undefined;

    const timeoutMin = getIdleMinutesForRole(user.role);
    const timeoutMs = timeoutMin * 60 * 1000;
    saveLastRole(user.role);

    if (!getLastActivity()) {
      touchLastActivity();
    }

    const recordActivity = () => {
      const now = Date.now();
      const prev = getLastActivity();
      if (prev > 0 && now - prev >= timeoutMs) {
        performIdleLogout(timeoutMin);
        return;
      }
      if (now - lastTouchRef.current >= 5000) {
        lastTouchRef.current = now;
        touchLastActivity();
      }
    };

    const checkIdle = () => {
      const prev = getLastActivity();
      if (prev > 0 && Date.now() - prev >= timeoutMs) {
        performIdleLogout(timeoutMin);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkIdle();
      }
    };

    const activityEvents = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    activityEvents.forEach((ev) => window.addEventListener(ev, recordActivity, { passive: true }));
    window.addEventListener('focus', checkIdle);
    document.addEventListener('visibilitychange', handleVisibility);

    const intervalId = window.setInterval(checkIdle, 15000);

    return () => {
      activityEvents.forEach((ev) => window.removeEventListener(ev, recordActivity));
      window.removeEventListener('focus', checkIdle);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [user, performIdleLogout]);

  const login = async (passwordOrEmail, maybePassword) => {
    const payload =
      maybePassword !== undefined
        ? { email: passwordOrEmail, password: maybePassword }
        : { password: passwordOrEmail };
    const res = await api.post('/auth/login', payload);
    localStorage.setItem('usg_auth_token', res.data.token);
    lastTouchRef.current = Date.now();
    saveLastRole(res.data.user?.role);
    touchLastActivity();
    setIdleLoggedOutMin(0);
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network/token errors on logout
    } finally {
      localStorage.removeItem('usg_auth_token');
      clearLastActivity();
      setIdleLoggedOutMin(0);
      setUser(null);
    }
  };

  const clearIdleNotice = useCallback(() => setIdleLoggedOutMin(0), []);

  const isAdmin = user?.role === 'admin';
  const isManager = user?.role === 'manager';
  const isPpic = user?.role === 'ppic';
  const isLeader = user?.role === 'leader';
  const isAttendanceLeader = user?.role === 'attendance_leader';
  const canManagePlanning = isPpic;

  // Single Petugas Input Cutting (role: leader) can input/upload/edit all active cutting sections
  const canManageSection = () => {
    if (!user) return false;
    return user.role === 'leader';
  };

  // Admin can manage attendance across all sections; Leader Absensi strictly for their own section
  const canManageAttendance = (sectionId = null) => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    if (user.role === 'attendance_leader') {
      if (sectionId == null) return Boolean(user.section_id);
      return Number(user.section_id) === Number(sectionId);
    }
    return false;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        idleLoggedOut: idleLoggedOutMin > 0,
        idleLoggedOutMin,
        clearIdleNotice,
        isAdmin,
        isManager,
        isPpic,
        isLeader,
        isAttendanceLeader,
        canManagePlanning,
        login,
        logout,
        canManageSection,
        canManageAttendance,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
