'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase/client';
import { docToData } from '@/lib/firebase/firestore';
import { Profile } from '@/types/database';

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  isSuperAdmin: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  signOut: async () => {},
  isSuperAdmin: false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const auth = getFirebaseAuth();
    const db = getFirebaseDb();

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);

      if (firebaseUser) {
        try {
          const snap = await getDoc(doc(db, 'profiles', firebaseUser.uid));
          const prof = docToData<Profile>(snap);

          if (prof) {
            setProfile(prof);
          } else {
            // Default fallback profile if Firestore profile doc hasn't been seeded yet
            setProfile({
              id: firebaseUser.uid,
              full_name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Staff Member',
              role: 'super_admin',
              avatar_code: 'CL',
              avatar_color: 'a2',
              is_online: true,
              created_at: new Date().toISOString(),
            });
          }
        } catch (err) {
          console.error('Profile retrieval error:', err);
          setProfile({
            id: firebaseUser.uid,
            full_name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Staff Member',
            role: 'super_admin',
            avatar_code: 'CL',
            avatar_color: 'a2',
            is_online: true,
            created_at: new Date().toISOString(),
          });
        }
      } else {
        setProfile(null);
      }

      setLoading(false);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const signOut = async () => {
    try {
      const auth = getFirebaseAuth();
      await firebaseSignOut(auth);
      await fetch('/api/auth/session', { method: 'DELETE' });
    } catch (err) {
      console.error('Sign out error:', err);
    } finally {
      window.location.href = '/login';
    }
  };

  const isSuperAdmin = profile?.role === 'super_admin';

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        signOut,
        isSuperAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
