import { createContext, useContext, useEffect, useState } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchMe = async () => {
    const token = localStorage.getItem('usg_auth_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.user);
    } catch {
      localStorage.removeItem('usg_auth_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMe();
    const handleUnauth = () => setUser(null);
    window.addEventListener('usg-unauthorized', handleUnauth);
    return () => window.removeEventListener('usg-unauthorized', handleUnauth);
  }, []);

  const login = async (passwordOrEmail, maybePassword) => {
    const payload =
      maybePassword !== undefined
        ? { email: passwordOrEmail, password: maybePassword }
        : { password: passwordOrEmail };
    const res = await api.post('/auth/login', payload);
    localStorage.setItem('usg_auth_token', res.data.token);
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
      setUser(null);
    }
  };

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
