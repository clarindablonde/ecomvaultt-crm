'use client';

import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import { snapshotToArray } from '@/lib/firebase/firestore';
import { getCompanySettings } from '@/lib/firebase/operations';
import { useAuth } from '@/context/AuthContext';
import {
  AdSpendEntry,
  CompanySettings,
  DEFAULT_COMPANY_SETTINGS,
  Expense,
  Order,
} from '@/types/database';
import {
  TrendingUp,
  DollarSign,
  Plus,
  Trash2,
  X,
  BarChart3,
  Target,
  ShoppingBag,
} from 'lucide-react';

const PLATFORMS = ['Facebook / Instagram', 'TikTok', 'Google', 'Influencer', 'Other'] as const;

export default function AdSpendPage() {
  const { profile } = useAuth();
  const [entries, setEntries] = useState<AdSpendEntry[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_COMPANY_SETTINGS);
  const [rangeDays, setRangeDays] = useState<number>(30);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form state
  const [spendDate, setSpendDate] = useState(new Date().toISOString().slice(0, 10));
  const [platform, setPlatform] = useState<string>('Facebook / Instagram');
  const [campaignName, setCampaignName] = useState('');
  const [amount, setAmount] = useState('');
  const [reportedOrders, setReportedOrders] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getCompanySettings().then(setSettings);
    const db = getFirebaseDb();

    const unsubAd = onSnapshot(
      query(collection(db, 'ad_spend'), orderBy('spend_date', 'desc')),
      (snap) => setEntries(snapshotToArray<AdSpendEntry>(snap))
    );
    const unsubOrd = onSnapshot(collection(db, 'orders'), (snap) =>
      setOrders(snapshotToArray<Order>(snap))
    );
    const unsubExp = onSnapshot(collection(db, 'expenses'), (snap) =>
      setExpenses(snapshotToArray<Expense>(snap))
    );

    return () => {
      unsubAd();
      unsubOrd();
      unsubExp();
    };
  }, []);

  const curr = settings.currency_symbol || '₦';
  const cutoffMs = rangeDays > 0 ? Date.now() - rangeDays * 24 * 60 * 60 * 1000 : 0;

  const filteredAd = entries.filter((e) => !cutoffMs || new Date(e.spend_date).getTime() >= cutoffMs);
  const filteredOrders = orders.filter(
    (o) => !cutoffMs || new Date(o.created_at).getTime() >= cutoffMs
  );
  const filteredApprovedExpenses = expenses.filter(
    (ex) =>
      ex.status === 'approved' &&
      (!cutoffMs || new Date(ex.expense_date || ex.created_at || 0).getTime() >= cutoffMs)
  );

  const totalAdSpend = filteredAd.reduce((s, e) => s + Number(e.amount || 0), 0);
  const deliveredOrders = filteredOrders.filter(
    (o) => o.status === 'delivered_paid' || o.status === 'transferred_to_bank'
  );
  const deliveredRevenue = deliveredOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const approvedOpex = filteredApprovedExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);

  const roas = totalAdSpend > 0 ? deliveredRevenue / totalAdSpend : 0;
  const cpo = filteredOrders.length > 0 ? Math.round(totalAdSpend / filteredOrders.length) : 0;
  const cpdo = deliveredOrders.length > 0 ? Math.round(totalAdSpend / deliveredOrders.length) : 0;
  const netProfit = deliveredRevenue - totalAdSpend - approvedOpex;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || !campaignName.trim()) return;
    setSaving(true);
    try {
      const db = getFirebaseDb();
      await addDoc(collection(db, 'ad_spend'), {
        spend_date: spendDate,
        platform,
        campaign_name: campaignName.trim(),
        amount: Math.max(0, parseFloat(amount) || 0),
        reported_orders: Math.max(0, parseInt(reportedOrders, 10) || 0),
        notes: notes.trim(),
        recorded_by: profile?.full_name || 'Staff',
        created_at: new Date().toISOString(),
      });
      setCampaignName('');
      setAmount('');
      setReportedOrders('');
      setNotes('');
      setIsModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this ad spend entry?')) return;
    const db = getFirebaseDb();
    await deleteDoc(doc(db, 'ad_spend', id));
  };

  const platformBreakdown = PLATFORMS.map((plat) => {
    const platSpend = filteredAd
      .filter((e) => e.platform === plat)
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const pct = totalAdSpend > 0 ? Math.round((platSpend / totalAdSpend) * 100) : 0;
    return { platform: plat, spend: platSpend, pct };
  }).filter((p) => p.spend > 0);

  return (
    <section className="page on" id="page-adspend">
      <div className="phead">
        <div>
          <div className="crumb">
            <b>FINANCE & GROWTH</b> · ROAS & Net Profit
          </div>
          <h1>Ad Spend, ROAS & Real Profit Tracker</h1>
          <p>
            Compare daily ad spend across Meta, TikTok & Google against live delivered revenue and approved expenses.
          </p>
        </div>

        <div className="sp">
          <div className="tabs">
            <button className={rangeDays === 7 ? 'on' : ''} onClick={() => setRangeDays(7)}>
              7d
            </button>
            <button className={rangeDays === 30 ? 'on' : ''} onClick={() => setRangeDays(30)}>
              30d
            </button>
            <button className={rangeDays === 90 ? 'on' : ''} onClick={() => setRangeDays(90)}>
              90d
            </button>
            <button className={rangeDays === 0 ? 'on' : ''} onClick={() => setRangeDays(0)}>
              All
            </button>
          </div>
          <button className="btn btn-pri" onClick={() => setIsModalOpen(true)}>
            <Plus size={15} /> Record Ad Spend
          </button>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="grid g4" style={{ marginBottom: '20px' }}>
        <div className="card kpi gold lift">
          <div className="lbl">
            <span>Total Ad Spend</span>
            <Target size={14} color="var(--gold)" />
          </div>
          <div className="val">
            {curr}
            {totalAdSpend.toLocaleString()}
          </div>
          <span className="chg">{filteredAd.length} logged spend entries</span>
        </div>

        <div className="card kpi green lift">
          <div className="lbl">
            <span>ROAS (Delivered Rev ÷ Ads)</span>
            <TrendingUp size={14} color="var(--green)" />
          </div>
          <div className="val">{roas.toFixed(2)}×</div>
          <span className="chg up">
            Delivered: {curr}
            {deliveredRevenue.toLocaleString()}
          </span>
        </div>

        <div className="card kpi lift">
          <div className="lbl">
            <span>Cost Per Delivered Order</span>
            <ShoppingBag size={14} color="var(--blue)" />
          </div>
          <div className="val">
            {curr}
            {cpdo.toLocaleString()}
          </div>
          <span className="chg">
            CPO (all orders): {curr}
            {cpo.toLocaleString()}
          </span>
        </div>

        <div className={`card kpi lift ${netProfit >= 0 ? 'green' : 'red'}`}>
          <div className="lbl">
            <span>Net Profit (After Ads & OPEX)</span>
            <DollarSign size={14} color={netProfit >= 0 ? 'var(--green)' : 'var(--red)'} />
          </div>
          <div className="val">
            {netProfit < 0 ? '-' : ''}
            {curr}
            {Math.abs(netProfit).toLocaleString()}
          </div>
          <span className={netProfit >= 0 ? 'chg up' : 'chg dn'}>
            Approved OPEX: {curr}
            {approvedOpex.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Platform Breakdown */}
      {platformBreakdown.length > 0 && (
        <div className="card" style={{ marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
            <BarChart3 size={16} color="var(--blue)" />
            <h3 style={{ fontSize: '15px', margin: 0 }}>Spend Breakdown by Platform</h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {platformBreakdown.map((p) => (
              <div key={p.platform}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', marginBottom: '5px' }}>
                  <b>{p.platform}</b>
                  <span className="mono">
                    {curr}
                    {p.spend.toLocaleString()} ({p.pct}%)
                  </span>
                </div>
                <div className="bar">
                  <i style={{ width: `${p.pct}%`, background: 'var(--blue)' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ad Spend Ledger */}
      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Platform</th>
              <th>Campaign</th>
              <th>Amount Spent</th>
              <th>Platform Orders</th>
              <th>Recorded By</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredAd.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '36px', color: 'var(--t3)' }}>
                  No ad spend recorded in this period. Click <b>Record Ad Spend</b> to start tracking ROAS.
                </td>
              </tr>
            ) : (
              filteredAd.map((e) => (
                <tr key={e.id}>
                  <td className="mono" style={{ fontSize: '12px' }}>
                    {e.spend_date}
                  </td>
                  <td>
                    <span className="badge b-blue">{e.platform}</span>
                  </td>
                  <td>
                    <b>{e.campaign_name}</b>
                    {e.notes && <div style={{ fontSize: '11px', color: 'var(--t3)' }}>{e.notes}</div>}
                  </td>
                  <td className="mono">
                    <b>
                      {curr}
                      {Number(e.amount).toLocaleString()}
                    </b>
                  </td>
                  <td className="mono">{e.reported_orders || 0}</td>
                  <td style={{ fontSize: '12px', color: 'var(--t3)' }}>{e.recorded_by || 'Staff'}</td>
                  <td>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleDelete(e.id)}
                      style={{ color: 'var(--red)' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Record Ad Spend Modal */}
      {isModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(6px)',
            zIndex: 100,
            display: 'grid',
            placeItems: 'center',
            padding: '20px',
          }}
        >
          <div className="card modal-card" style={{ width: '100%', maxWidth: '480px', background: 'var(--card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h2 style={{ fontSize: '17px', fontWeight: 800 }}>Record Daily Ad Spend</h2>
              <button className="icon-btn" onClick={() => setIsModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Spend Date *</label>
                  <input
                    className="inp"
                    type="date"
                    required
                    value={spendDate}
                    onChange={(e) => setSpendDate(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Platform *</label>
                  <select className="inp" value={platform} onChange={(e) => setPlatform(e.target.value)}>
                    {PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label>Campaign Name *</label>
                <input
                  className="inp"
                  required
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  placeholder="e.g. WhatsApp Click-to-Chat Lagos Conversion"
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Amount Spent ({curr}) *</label>
                  <input
                    className="inp mono"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="50000"
                  />
                </div>
                <div className="field">
                  <label>Platform-Reported Orders</label>
                  <input
                    className="inp mono"
                    type="number"
                    min="0"
                    value={reportedOrders}
                    onChange={(e) => setReportedOrders(e.target.value)}
                    placeholder="0"
                  />
                </div>
              </div>
              <div className="field">
                <label>Notes (Optional)</label>
                <input
                  className="inp"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ad set or creative notes"
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setIsModalOpen(false)} style={{ flex: 1 }}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-pri" disabled={saving} style={{ flex: 2, justifyContent: 'center' }}>
                  {saving ? 'Saving…' : 'Save Ad Spend →'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
