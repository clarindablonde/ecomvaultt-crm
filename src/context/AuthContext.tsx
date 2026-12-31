'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut, type User } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase/client';
import { docToData } from '@/lib/firebase/firestore';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PermissionKey,
  Profile,
  UserRole,
} from '@/types/database';

type RolePermissionsMap = Record<UserRole, Record<PermissionKey, boolean>>;

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  isSuperAdmin: boolean;
  rolePermissions: RolePermissionsMap;
  can: (permission: PermissionKey) => boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  signOut: async () => {},
  isSuperAdmin: false,
  rolePermissions: DEFAULT_ROLE_PERMISSIONS,
  can: () => false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [rolePermissions, setRolePermissions] = useState<RolePermissionsMap>(
    DEFAULT_ROLE_PERMISSIONS
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const auth = getFirebaseAuth();
    const db = getFirebaseDb();

    let unsubPerms: (() => void) | null = null;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);

      if (unsubPerms) {
        unsubPerms();
        unsubPerms = null;
      }

      if (firebaseUser) {
        // Subscribe to dynamic role permissions matrix
        unsubPerms = onSnapshot(
          doc(db, 'settings', 'permissions'),
          (snap) => {
            if (snap.exists()) {
              const data = snap.data() as Partial<RolePermissionsMap>;
              setRolePermissions({
                super_admin: { ...DEFAULT_ROLE_PERMISSIONS.super_admin, ...(data.super_admin || {}) },
                finance: { ...DEFAULT_ROLE_PERMISSIONS.finance, ...(data.finance || {}) },
                warehouse_manager: {
                  ...DEFAULT_ROLE_PERMISSIONS.warehouse_manager,
                  ...(data.warehouse_manager || {}),
                },
                logistics_officer: {
                  ...DEFAULT_ROLE_PERMISSIONS.logistics_officer,
                  ...(data.logistics_officer || {}),
                },
                representative: {
                  ...DEFAULT_ROLE_PERMISSIONS.representative,
                  ...(data.representative || {}),
                },
              });
            }
          },
          () => {}
        );

        try {
          const snap = await getDoc(doc(db, 'profiles', firebaseUser.uid));
          const prof = docToData<Profile>(snap);

          if (prof) {
            setProfile(prof);
          } else {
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
      if (unsubPerms) unsubPerms();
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

  const can = (permission: PermissionKey): boolean => {
    if (!profile) return false;
    if (profile.role === 'super_admin') return true;
    if (profile.permissions && typeof profile.permissions[permission] === 'boolean') {
      return Boolean(profile.permissions[permission]);
    }
    const roleMap = rolePermissions[profile.role] || DEFAULT_ROLE_PERMISSIONS.representative;
    return Boolean(roleMap[permission]);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        signOut,
        isSuperAdmin,
        rolePermissions,
        can,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
