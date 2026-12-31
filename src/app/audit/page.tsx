'use client';

import React, { useEffect, useState } from 'react';
import { collection, getDocs, onSnapshot, orderBy, query } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import { snapshotToArray } from '@/lib/firebase/firestore';
import { downloadJsonBackup, exportToCsv } from '@/lib/csv';
import { useAuth } from '@/context/AuthContext';
import { AuditLogEntry } from '@/types/database';
import {
  ShieldCheck,
  Download,
  Database,
  Search,
  Clock,
  FileSpreadsheet,
} from 'lucide-react';

const BACKUP_COLLECTIONS = [
  'settings',
  'profiles',
  'warehouses',
  'products',
  'product_categories',
  'inventory',
  'inventory_intakes',
  'stock_transfers',
  'stock_adjustments',
  'customers',
  'orders',
  'deleted_orders',
  'web_orders',
  'expenses',
  'ad_spend',
  'follow_ups',
  'saved_messages',
  'staff_roster',
  'attendance',
  'leave_requests',
];

export default function AuditPage() {
  const { can, isSuperAdmin } = useAuth();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [entityFilter, setEntityFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [exportingBackup, setExportingBackup] = useState(false);

  useEffect(() => {
    const db = getFirebaseDb();
    const unsub = onSnapshot(
      query(collection(db, 'audit_logs'), orderBy('created_at', 'desc')),
      (snap) => {
        setLogs(snapshotToArray<AuditLogEntry>(snap));
        setLoading(false);
      },
      (err) => {
        console.error('Error loading audit logs:', err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const entityTypes = Array.from(new Set(logs.map((l) => l.entity_type).filter(Boolean)));

  const filtered = logs.filter((l) => {
    const matchEntity = entityFilter === 'all' || l.entity_type === entityFilter;
    const matchSearch =
      searchQuery === '' ||
      l.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (l.details || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (l.user_name || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchEntity && matchSearch;
  });

  const handleExportCsv = () => {
    exportToCsv(
      `ecomvaultt-audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
      filtered.map((l) => ({
        Timestamp: l.created_at,
        Actor: l.user_name || l.user_id || 'System',
        Entity: l.entity_type,
        Action: l.action,
        Details: l.details || '',
      }))
    );
  };

  const handleFullBackup = async () => {
    setExportingBackup(true);
    try {
      const db = getFirebaseDb();
      const backup: Record<string, unknown> = {
        exported_at: new Date().toISOString(),
        collections: {} as Record<string, unknown[]>,
      };

      const colsObj = backup.collections as Record<string, unknown[]>;
      await Promise.all(
        BACKUP_COLLECTIONS.map(async (colName) => {
          try {
            const snap = await getDocs(collection(db, colName));
            colsObj[colName] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          } catch {
            colsObj[colName] = [];
          }
        })
      );

      downloadJsonBackup(
        `ecomvaultt-full-backup-${new Date().toISOString().slice(0, 10)}.json`,
        backup
      );
    } finally {
      setExportingBackup(false);
    }
  };

  return (
    <section className="page on" id="page-audit">
      <div className="phead">
        <div>
          <div className="crumb">
            <b>SYSTEM GOVERNANCE</b> · Security & Compliance
          </div>
          <h1>Immutable Audit Log & Data Backup</h1>
          <p>
            Track sensitive administrative actions across the workspace and download full JSON backups of your Firestore database.
          </p>
        </div>

        <div className="sp">
          <button
            className="btn btn-sec"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            style={{ gap: '6px' }}
          >
            <FileSpreadsheet size={14} /> Export Audit CSV
          </button>
          {(isSuperAdmin || can('audit.view')) && (
            <button
              className="btn btn-pri"
              onClick={handleFullBackup}
              disabled={exportingBackup}
              style={{ gap: '6px' }}
            >
              <Database size={14} />
              <span>{exportingBackup ? 'Building Backup…' : 'Download Full JSON Backup'}</span>
            </button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid g3" style={{ marginBottom: '20px' }}>
        <div className="card kpi lift">
          <div className="lbl">
            <span>Recorded Audit Events</span>
            <ShieldCheck size={14} color="var(--blue)" />
          </div>
          <div className="val">{logs.length}</div>
          <span className="chg">Immutable append-only trail</span>
        </div>

        <div className="card kpi purple lift">
          <div className="lbl">
            <span>Audited Modules</span>
            <Clock size={14} color="var(--purple)" />
          </div>
          <div className="val">{entityTypes.length}</div>
          <span className="chg">Active areas tracked</span>
        </div>

        <div className="card kpi green lift">
          <div className="lbl">
            <span>Backup Coverage</span>
            <Download size={14} color="var(--green)" />
          </div>
          <div className="val">{BACKUP_COLLECTIONS.length} collections</div>
          <span className="chg up">1-click full JSON snapshot</span>
        </div>
      </div>

      {/* Filters */}
      <div
        style={{
          display: 'flex',
          gap: '12px',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '18px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', width: '280px' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--t3)' }}
            />
            <input
              className="inp"
              placeholder="Search action, actor, details…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '32px', height: '36px', fontSize: '12.5px' }}
            />
          </div>

          <select
            className="inp"
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            style={{ width: '180px', height: '36px', fontSize: '12.5px' }}
          >
            <option value="all">All Areas</option>
            {entityTypes.map((et) => (
              <option key={et} value={et}>
                {et}
              </option>
            ))}
          </select>
        </div>

        <span style={{ fontSize: '12px', color: 'var(--t3)' }}>
          Showing <b>{filtered.length}</b> events
        </span>
      </div>

      {/* Table */}
      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Actor</th>
              <th>Area</th>
              <th>Action</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', padding: '32px', color: 'var(--t3)' }}>
                  Loading audit trail…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', padding: '36px', color: 'var(--t3)' }}>
                  No audit events logged yet. Staff provisioning, permission updates, and order deletions appear here automatically.
                </td>
              </tr>
            ) : (
              filtered.map((entry) => (
                <tr key={entry.id}>
                  <td className="mono" style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
                    {new Date(entry.created_at).toLocaleString()}
                  </td>
                  <td>
                    <b>{entry.user_name || 'System'}</b>
                  </td>
                  <td>
                    <span className="badge b-blue">{entry.entity_type}</span>
                  </td>
                  <td className="mono" style={{ fontSize: '12px', color: 'var(--t1)' }}>
                    {entry.action}
                  </td>
                  <td style={{ fontSize: '12.5px', color: 'var(--t2)' }}>{entry.details || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
