import { type ReactNode, createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import type { Profile, UserRole } from "../../types";
import { supabase } from "../../lib/supabase";
import type { User } from "@supabase/supabase-js";

interface AuthContextValue {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  isAdmin: boolean;
  role: UserRole | null;
  login: (email: string, password: string) => Promise<{ error: string | null }>;
  register: (data: RegisterData) => Promise<{ error: string | null; needVerify: boolean }>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (data: { nama_lengkap: string; nomor_wa: string; alamat: string }) => Promise<{ error: string | null }>;
}

export interface RegisterData {
  nama_lengkap: string;
  email: string;
  password: string;
  nomor_wa: string;
  alamat: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const profileRequest = useRef(0);

  const loadProfile = useCallback(async (id: string, background = false) => {
    const request = ++profileRequest.current;
    const cacheKey='lasem-session:'+id
    try {
      if(!navigator.onLine){
        const cached=sessionStorage.getItem(cacheKey)
        if(cached && request===profileRequest.current) setProfile({...JSON.parse(cached),role:'anggota'})
        return
      }
      const { data, error } = await supabase.from('profiles').select('*').eq('id', id).single();
      if (request !== profileRequest.current) return;
      if (error && background && !['42501','PGRST116'].includes(error.code)) return;
      try {
        if(data?.aktif)sessionStorage.setItem(cacheKey,JSON.stringify({id,aktif:true,nama_lengkap:data.nama_lengkap}))
        else sessionStorage.removeItem(cacheKey)
      }catch{}
      setProfile(previous => error ? null : JSON.stringify(previous) === JSON.stringify(data) ? previous : data as Profile);
    } finally { if (request === profileRequest.current) setLoading(false); }
  }, []);

  useEffect(() => {
    let disposed = false;
    let activeId: string | undefined;
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (disposed) return;
      const current = session?.user ?? null;
      if (current && current.id === activeId) {
        if (event === 'USER_UPDATED') setUser(current);
        if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
          queueMicrotask(() => { if (!disposed && activeId === current.id) void loadProfile(current.id, true); });
        }
        return;
      }
      if(activeId && activeId!==current?.id)try{sessionStorage.removeItem('lasem-session:'+activeId)}catch{}
      activeId = current?.id;
      profileRequest.current++;
      setProfile(null);
      setUser(current);
      if (current) {
        setLoading(true);
        // Avoid awaiting a Supabase query while the auth callback holds its lock.
        queueMicrotask(() => { if (!disposed && activeId === current.id) void loadProfile(current.id); });
      } else {
        setLoading(false);
      }
    });
    return () => { disposed = true; profileRequest.current++; listener.subscription.unsubscribe(); };
  }, [loadProfile]);

  const login = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? translateError(error.message) : null };
  }, []);

  const register = useCallback(async (data: RegisterData) => {
    const { data: res, error } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        data: {
          nama_lengkap: data.nama_lengkap,
          nomor_wa: data.nomor_wa,
          alamat: data.alamat,
        },
      },
    });

    if (error) return { error: translateError(error.message), needVerify: false };

    // Jika project Supabase mengaktifkan konfirmasi email, session belum ada.
    const needVerify = !res.session;
    return { error: null, needVerify };
  }, []);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) await loadProfile(user.id);
  }, [user, loadProfile]);

  const updateProfile = useCallback(async (data: { nama_lengkap: string; nomor_wa: string; alamat: string }) => {
    if (!user) return { error: 'Sesi pengguna tidak ditemukan.' };
    const { error } = await supabase.from('profiles').update(data).eq('id', user.id);
    if (!error) await loadProfile(user.id);
    return { error: error?.message ?? null };
  }, [user, loadProfile]);

  const role = profile?.role ?? null;
  const isAdmin =
    !!profile?.aktif && (role === "superadmin" || role === "admin" || role === "pustakawan" || role === "kepala_desa");

  return (
    <AuthContext.Provider
      value={{ user, profile, loading, isAdmin, role, login, register, logout, refreshProfile, updateProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

function translateError(msg: string): string {
  if (msg.includes("Invalid login credentials")) return "Email atau password salah.";
  if (msg.includes("Email not confirmed"))
    return "Email belum dikonfirmasi. Silakan cek kotak masuk / folder spam Anda.";
  if (msg.includes("User already registered")) return "Email sudah terdaftar. Silakan login.";
  if (msg.includes("Password should be at least"))
    return "Password minimal 6 karakter.";
  if (msg.includes("valid email")) return "Format email tidak valid.";
  return msg;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth harus dipakai di dalam AuthProvider");
  return ctx;
}
