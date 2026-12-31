'use client';

import React, { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase/client';
import { useRouter } from 'next/navigation';
import { Lock, Mail, Eye, EyeOff, ShieldCheck, ArrowRight, Loader2, Sparkles, Sun, Moon } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setStatusMsg(null);

    const rawIdentifier = email.trim().toLowerCase();
    const targetEmail = rawIdentifier.includes('@')
      ? rawIdentifier
      : `${rawIdentifier.replace(/\s+/g, '')}@staff.ecomvaultt.app`;

    try {
      const auth = getFirebaseAuth();
      const credential = await signInWithEmailAndPassword(auth, targetEmail, password);
      const idToken = await credential.user.getIdToken();

      const sessionRes = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });

      if (!sessionRes.ok) {
        const errBody = await sessionRes.json().catch(() => ({}));
        throw new Error(errBody.error || 'Failed to establish session cookie.');
      }

      setStatusMsg({
        type: 'success',
        text: 'Authentication successful. Redirecting to workspace…',
      });

      // Small tick for smooth UX before redirect
      setTimeout(() => {
        router.push('/dashboard');
        router.refresh();
      }, 500);
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err.message || 'Authentication failed. Please verify your email and password.',
      });
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100vw',
        display: 'grid',
        placeItems: 'center',
        background: isDark
          ? 'radial-gradient(circle at top, #111827 0%, #07090E 65%)'
          : 'linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 50%, #F1F5F9 100%)',
        padding: '24px',
        position: 'relative',
        overflow: 'hidden',
        transition: 'background 0.25s ease',
      }}
    >
      {/* Theme Toggle */}
      <button
        type="button"
        onClick={toggleTheme}
        title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        aria-label="Toggle theme mode"
        style={{
          position: 'absolute',
          top: '20px',
          right: '20px',
          zIndex: 20,
          height: '38px',
          padding: '0 14px',
          borderRadius: '10px',
          background: 'var(--card)',
          border: '1px solid var(--border)',
          color: 'var(--t2)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '12.5px',
          fontWeight: 600,
          boxShadow: 'var(--shadow-sm)',
          cursor: 'pointer',
        }}
      >
        {isDark ? <Sun size={14} color="var(--gold)" /> : <Moon size={14} color="var(--blue)" />}
        <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
      </button>

      {/* Subtle grid background texture */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: isDark
            ? 'radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px)'
            : 'radial-gradient(rgba(15, 23, 42, 0.07) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          opacity: 0.6,
          pointerEvents: 'none',
        }}
      />

      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: '16px',
          padding: '36px 32px',
          boxShadow: 'var(--shadow-lg)',
          position: 'relative',
          zIndex: 10,
        }}
      >
        {/* Brand Header */}
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              margin: '0 auto 16px',
              background: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
              borderRadius: '14px',
              display: 'grid',
              placeItems: 'center',
              boxShadow: '0 8px 20px rgba(37, 99, 235, 0.25)',
            }}
          >
            <Sparkles size={24} color="#FFFFFF" />
          </div>

          <h1
            style={{
              fontSize: '22px',
              fontWeight: 700,
              letterSpacing: '-0.02em',
              color: 'var(--t1)',
              marginBottom: '6px',
            }}
          >
            EcomVaultt
          </h1>

          <p
            style={{
              fontSize: '12.5px',
              color: 'var(--t3)',
              lineHeight: 1.5,
            }}
          >
            Clarinda Blonde Commerce OS · Internal Staff Portal
          </p>
        </div>

        {/* Dynamic Status Notification */}
        {statusMsg && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '12px',
              background: statusMsg.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(244, 63, 94, 0.12)',
              border: statusMsg.type === 'success' ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(244, 63, 94, 0.3)',
              color: statusMsg.type === 'success' ? 'var(--green)' : 'var(--red)',
              fontSize: '12.5px',
              lineHeight: 1.45,
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              animation: 'fadeIn 0.2s ease',
            }}
          >
            <span style={{ fontSize: '14px', flexShrink: 0 }}>
              {statusMsg.type === 'success' ? '✓' : '⚠️'}
            </span>
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* Unified Login Form (No Tabs) */}
        <form onSubmit={handleSignIn} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div className="field">
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Mail size={13} color="var(--t3)" />
              <span>User Number or Work Email</span>
            </label>
            <div style={{ position: 'relative' }}>
              <input
                className="inp"
                type="text"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. CB002 or admin@ecomvaultt.africa"
                style={{ height: '42px', fontSize: '13.5px' }}
              />
            </div>
          </div>

          <div className="field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Lock size={13} color="var(--t3)" />
                <span>Password</span>
              </label>
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  fontSize: '11.5px',
                  color: 'var(--blue)',
                  fontWeight: 500,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                {showPassword ? <EyeOff size={12} /> : <Eye size={12} />}
                <span>{showPassword ? 'Hide' : 'Show'}</span>
              </button>
            </div>
            <div style={{ position: 'relative' }}>
              <input
                className="inp"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password or temporary key"
                style={{ height: '42px', fontSize: '13.5px', paddingRight: '40px' }}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-pri"
            disabled={loading}
            style={{
              width: '100%',
              height: '44px',
              marginTop: '6px',
              fontSize: '13.5px',
              fontWeight: 600,
              gap: '8px',
            }}
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Verifying credentials…</span>
              </>
            ) : (
              <>
                <span>Sign In to EcomVaultt</span>
                <ArrowRight size={15} />
              </>
            )}
          </button>
        </form>

        {/* Security Policy Badge */}
        <div
          style={{
            marginTop: '24px',
            padding: '12px 14px',
            borderRadius: '12px',
            background: 'var(--bg-subtle)',
            border: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
          }}
        >
          <ShieldCheck size={16} color="var(--green)" style={{ flexShrink: 0, marginTop: '2px' }} />
          <p style={{ fontSize: '11.5px', color: 'var(--t3)', lineHeight: 1.45, margin: 0 }}>
            <b style={{ color: 'var(--t2)' }}>Staff & Owner Sign-In:</b> Staff can sign in with their assigned User Number (e.g. <code>CB002</code>); Owners & Admins can use their email. Role permissions load automatically.
          </p>
        </div>
      </div>
    </div>
  );
}
