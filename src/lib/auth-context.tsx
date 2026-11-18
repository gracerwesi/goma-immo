import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  role: 'client' | 'commissioner' | 'admin' | null;
  roleLoading: boolean;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  role: null,
  roleLoading: true,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<AuthContextValue['role']>(null);
  const [roleLoading, setRoleLoading] = useState(true);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setUser(session?.user ?? null);
        setLoading(false);
      }
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        console.error('Impossible de récupérer la session Supabase.', error);
      } else {
        setUser(data.session?.user ?? null);
      }
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    setRole(null);

    if (!supabase || !user) {
      setRoleLoading(false);
      return () => { active = false; };
    }

    setRoleLoading(true);
    void supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error('Impossible de récupérer le rôle du compte.', error);
        } else if (data?.role === 'client' || data?.role === 'commissioner' || data?.role === 'admin') {
          setRole(data.role);
        }
        setRoleLoading(false);
      });

    return () => { active = false; };
  }, [user]);

  return <AuthContext.Provider value={{ user, loading, role, roleLoading }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
