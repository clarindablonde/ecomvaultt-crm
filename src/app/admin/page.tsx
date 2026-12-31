'use client';

import React, { useEffect, useState } from 'react';
import { collection, doc, getDocs, orderBy, query, setDoc } from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase/client';
import { snapshotToArray } from '@/lib/firebase/firestore';
import { logAuditEvent } from '@/lib/firebase/operations';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PermissionKey,
  Profile,
  UserRole,
} from '@/types/database';
import { useAuth } from '@/context/AuthContext';
import {
  Shield,
  UserPlus,
  Users,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Save,
} from 'lucide-react';

const PERMISSION_LABELS: Array<{ key: PermissionKey; label: string; sensitive?: boolean }> = [
  { key: 'sales.totals', label: 'View Sales Totals & Charts', sensitive: true },
  { key: 'analytics.view', label: 'Access Analytics & BI', sensitive: true },
  { key: 'financials.view', label: 'View Ad Spend, ROAS & Net Profit', sensitive: true },
  { key: 'products.cost', label: 'View Product Cost & Private Codes', sensitive: true },
  { key: 'expenses.approve', label: 'Approve / Reject Expenses', sensitive: true },
  { key: 'orders.delete', label: 'Delete / Archive Orders', sensitive: true },
  { key: 'staff.manage', label: 'Provision Staff & Edit Permissions', sensitive: true },
  { key: 'audit.view', label: 'View Audit Log & Export Backups' },
];

const EDITABLE_ROLES: Array<{ id: UserRole; label: string }> = [
  { id: 'representative', label: 'Sales Rep' },
  { id: 'logistics_officer', label: 'Logistics' },
  { id: 'warehouse_manager', label: 'Warehouse' },
  { id: 'finance', label: 'Finance' },
];

export default function AdminPage() {
  const { isSuperAdmin, profile, rolePermissions } = useAuth();
  const [activeTab, setActiveTab] = useState<'staff' | 'permissions'>('staff');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  // Staff provisioning form states
  const [fullName, setFullName] = useState('');
  const [userNumber, setUserNumber] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('representative');
  const [tempPassword, setTempPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Permissions matrix state
  const [matrix, setMatrix] = useState(DEFAULT_ROLE_PERMISSIONS);
  const [savingPerms, setSavingPerms] = useState(false);

  useEffect(() => {
    setMatrix(rolePermissions);
  }, [rolePermissions]);

  const generateRandomPassword = () => {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let pw = '';
    for (let i = 0; i < 8; i++) {
      pw += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setTempPassword(pw);
  };

  useEffect(() => {
    generateRandomPassword();
    loadStaff();
  }, []);

  const loadStaff = async () => {
    try {
      const db = getFirebaseDb();
      const snap = await getDocs(query(collection(db, 'profiles'), orderBy('created_at', 'desc')));
      const list = snapshotToArray<Profile>(snap);
      setProfiles(list);
      setUserNumber(`CB${String(list.length + 1).padStart(3, '0')}`);
    } catch (err) {
      console.error('Error fetching staff list:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMsg(null);

    try {
      const auth = getFirebaseAuth();
      const idToken = await auth.currentUser?.getIdToken();

      const res = await fetch('/api/admin/staff', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          staff_user_number: userNumber.trim().toUpperCase(),
          staff_email: email.trim().toLowerCase(),
          staff_password: tempPassword.trim(),
          staff_full_name: fullName.trim(),
          staff_role: role,
          staff_phone: phone.trim() || null,
        }),
      });

      const data = await res.json();

      if (!res.ok || data.success === false) {
        throw new Error(data.error || 'Failed to register staff member.');
      }

      const loginId = data.user_number || data.email;
      setStatusMsg({
        type: 'success',
        text: `Staff account created! Login ID: ${loginId} · Temporary Password: ${tempPassword}`,
      });

      setFullName('');
      setEmail('');
      setPhone('');
      generateRandomPassword();
      loadStaff();
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err.message || 'Failed to register staff member.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const togglePerm = (r: UserRole, key: PermissionKey) => {
    setMatrix((prev) => ({
      ...prev,
      [r]: {
        ...prev[r],
        [key]: !prev[r][key],
      },
    }));
  };

  const handleSavePermissions = async () => {
    setSavingPerms(true);
    setStatusMsg(null);
    try {
      const db = getFirebaseDb();
      await setDoc(doc(db, 'settings', 'permissions'), matrix, { merge: true });
      await logAuditEvent({
        action: 'permissions.updated',
        entityType: 'roles',
        details: 'Updated role permissions matrix',
        userId: profile?.id,
        userName: profile?.full_name || 'Super Admin',
      });
      setStatusMsg({ type: 'success', text: 'Role permissions matrix saved to Firestore!' });
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to save permissions.' });
    } finally {
      setSavingPerms(false);
    }
  };

  return (
    <section className="page on" id="page-admin">
      <div className="phead">
        <div>
          <div className="crumb">
            <b>System Control</b> · Administration & Governance
          </div>
          <h1>Staff Provisioning & Role Permissions</h1>
          <p>
            Provision internal staff with User Numbers (e.g. <code>CB002</code>) or work emails, and manage granular role permissions.
          </p>
        </div>

        <div className="tabs">
          <button className={activeTab === 'staff' ? 'on' : ''} onClick={() => setActiveTab('staff')}>
            <Users size={13} /> Staff Accounts ({profiles.length})
          </button>
          <button
            className={activeTab === 'permissions' ? 'on' : ''}
            onClick={() => setActiveTab('permissions')}
          >
            <Shield size={13} /> Roles & Permissions
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          style={{
            padding: '12px 14px',
            borderRadius: '12px',
            background: statusMsg.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(244, 63, 94, 0.12)',
            border: statusMsg.type === 'success' ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(244, 63, 94, 0.35)',
            color: statusMsg.type === 'success' ? 'var(--green)' : 'var(--red)',
            fontSize: '12.5px',
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          {statusMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {activeTab === 'staff' ? (
        <div className="grid g23">
          {/* Left: Provision New Staff Form */}
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: 'var(--blue-dim)',
                  display: 'grid',
                  placeItems: 'center',
                  color: 'var(--blue)',
                }}
              >
                <UserPlus size={16} />
              </div>
              <div>
                <h3 style={{ fontSize: '15px', margin: 0 }}>Register Internal Staff Member</h3>
                <p style={{ color: 'var(--t3)', fontSize: '12px', margin: 0 }}>
                  Assign a simple User Number (no email required) or a work email + temporary password.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateStaff} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px' }}>
                <div className="field">
                  <label>Staff Full Name *</label>
                  <input
                    className="inp"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Mary Adeleke"
                  />
                </div>
                <div className="field">
                  <label>User Number</label>
                  <input
                    className="inp mono"
                    value={userNumber}
                    onChange={(e) => setUserNumber(e.target.value)}
                    placeholder="CB002"
                  />
                </div>
              </div>

              <div className="form-grid-2" style={{ gap: '12px' }}>
                <div className="field">
                  <label>Work Email (Optional if User Number set)</label>
                  <input
                    className="inp"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Leave blank to use User Number"
                  />
                </div>
                <div className="field">
                  <label>WhatsApp / Phone (Optional)</label>
                  <input
                    className="inp"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+234 803 000 0000"
                  />
                </div>
              </div>

              <div className="field">
                <label>Department Role & Access Level</label>
                <select
                  className="inp"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  style={{ height: '42px' }}
                >
                  <option value="representative">Sales Representative</option>
                  <option value="logistics_officer">Logistics Officer</option>
                  <option value="warehouse_manager">Warehouse Manager</option>
                  <option value="finance">Finance Officer</option>
                  <option value="super_admin">Super Admin (Full Access)</option>
                </select>
              </div>

              <div className="field">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label>Assigned Temporary Password *</label>
                  <button
                    type="button"
                    onClick={generateRandomPassword}
                    style={{ fontSize: '11.5px', color: 'var(--blue)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <RefreshCw size={11} />
                    <span>Regenerate</span>
                  </button>
                </div>
                <input
                  className="inp mono"
                  required
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                />
              </div>

              <button
                type="submit"
                className="btn btn-pri"
                disabled={submitting || !isSuperAdmin}
                style={{ justifyContent: 'center', padding: '12px', marginTop: '4px' }}
              >
                {submitting ? 'Creating User in Firebase…' : '＋ Provision Staff Member →'}
              </button>
            </form>
          </div>

          {/* Right: Active Staff Directory */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Users size={16} color="var(--blue)" />
                <h3 style={{ fontSize: '15px', margin: 0 }}>Active Personnel Directory</h3>
              </div>
              <span className="badge b-blue">{profiles.length} staff</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {loading ? (
                <div style={{ color: 'var(--t3)', textAlign: 'center', padding: '32px' }}>Loading staff…</div>
              ) : profiles.length === 0 ? (
                <div style={{ color: 'var(--t3)', textAlign: 'center', padding: '32px' }}>
                  No staff accounts found.
                </div>
              ) : (
                profiles.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '12px 14px',
                      borderRadius: '12px',
                      background: 'var(--bg-subtle)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div className={`av ${p.avatar_color || 'a1'}`} style={{ width: '32px', height: '32px', fontSize: '11px' }}>
                      {p.avatar_code || p.full_name?.substring(0, 2).toUpperCase() || 'ST'}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b style={{ fontSize: '13px', color: 'var(--t1)' }}>
                        {p.full_name}{' '}
                        {p.user_number && (
                          <span className="badge b-blue mono" style={{ fontSize: '10px', marginLeft: '6px' }}>
                            {p.user_number}
                          </span>
                        )}
                      </b>
                      <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '2px' }}>
                        {p.role?.replace(/_/g, ' ')} {p.phone_number ? `· ${p.phone_number}` : ''}
                      </div>
                    </div>
                    <span
                      className={`badge ${
                        p.role === 'super_admin'
                          ? 'b-purple'
                          : p.role === 'representative'
                          ? 'b-green'
                          : p.role === 'logistics_officer'
                          ? 'b-gold'
                          : 'b-blue'
                      }`}
                      style={{ fontSize: '11px' }}
                    >
                      {p.role?.replace(/_/g, ' ')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="tbl-wrap">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <b style={{ fontSize: '14.5px' }}>Granular Role Permissions Matrix</b>
              <div style={{ fontSize: '12px', color: 'var(--t3)', marginTop: '2px' }}>
                Super Admin always has full access. Configure what each department role can see and perform.
              </div>
            </div>
            <button
              className="btn btn-pri btn-sm"
              onClick={handleSavePermissions}
              disabled={savingPerms || !isSuperAdmin}
              style={{ gap: '6px' }}
            >
              <Save size={13} /> {savingPerms ? 'Saving…' : 'Save Permissions'}
            </button>
          </div>

          <table>
            <thead>
              <tr>
                <th>Permission</th>
                {EDITABLE_ROLES.map((r) => (
                  <th key={r.id} style={{ textAlign: 'center' }}>
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERMISSION_LABELS.map((perm) => (
                <tr key={perm.key}>
                  <td>
                    <b style={{ fontSize: '13px', color: 'var(--t1)' }}>{perm.label}</b>
                    <div className="mono" style={{ fontSize: '11px', color: 'var(--t3)' }}>
                      {perm.key} {perm.sensitive ? '· ⚠️ Sensitive' : ''}
                    </div>
                  </td>
                  {EDITABLE_ROLES.map((r) => (
                    <td key={r.id} style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(matrix[r.id]?.[perm.key])}
                        disabled={!isSuperAdmin}
                        onChange={() => togglePerm(r.id, perm.key)}
                        style={{ width: '17px', height: '17px', cursor: isSuperAdmin ? 'pointer' : 'not-allowed' }}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
