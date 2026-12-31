'use client';

import React, { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import { snapshotToArray } from '@/lib/firebase/firestore';
import { getCompanySettings } from '@/lib/firebase/operations';
import {
  CompanySettings,
  Customer,
  DEFAULT_COMPANY_SETTINGS,
  Order,
  SavedMessageTemplate,
} from '@/types/database';
import {
  RefreshCw,
  MessageSquare,
  PhoneCall,
  DollarSign,
  Clock,
  Users,
} from 'lucide-react';

interface ReorderCandidate {
  customer: Customer;
  lastOrderDate: string;
  daysSincePurchase: number;
  daysUntilDue: number;
  avgOrderValue: number;
}

export default function ReorderPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [templates, setTemplates] = useState<SavedMessageTemplate[]>([]);
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_COMPANY_SETTINGS);
  const [restockDays, setRestockDays] = useState<number>(30);
  const [filterMode, setFilterMode] = useState<'due_now' | 'next_7' | 'all'>('due_now');

  useEffect(() => {
    getCompanySettings().then((cfg) => {
      setSettings(cfg);
      if (cfg.reorder_reminder_days) setRestockDays(cfg.reorder_reminder_days);
    });

    const db = getFirebaseDb();
    const unsubCust = onSnapshot(collection(db, 'customers'), (snap) =>
      setCustomers(snapshotToArray<Customer>(snap))
    );
    const unsubOrd = onSnapshot(collection(db, 'orders'), (snap) =>
      setOrders(snapshotToArray<Order>(snap))
    );
    const unsubTpl = onSnapshot(collection(db, 'saved_messages'), (snap) =>
      setTemplates(snapshotToArray<SavedMessageTemplate>(snap))
    );

    return () => {
      unsubCust();
      unsubOrd();
      unsubTpl();
    };
  }, []);

  const curr = settings.currency_symbol || '₦';
  const nowMs = Date.now();

  const candidates: ReorderCandidate[] = customers
    .map((cust) => {
      const deliveredOrders = orders.filter(
        (o) =>
          o.customer_id === cust.id &&
          (o.status === 'delivered_paid' || o.status === 'transferred_to_bank')
      );

      const latestOrderDate =
        deliveredOrders.length > 0
          ? deliveredOrders
              .map((o) => o.created_at)
              .sort()
              .reverse()[0]
          : cust.last_purchase_date;

      if (!latestOrderDate) return null;

      const daysSince = Math.max(
        0,
        Math.floor((nowMs - new Date(latestOrderDate).getTime()) / (1000 * 60 * 60 * 24))
      );
      const avgOrder =
        deliveredOrders.length > 0
          ? Math.round(
              deliveredOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0) /
                deliveredOrders.length
            )
          : cust.lifetime_orders > 0
          ? Math.round(Number(cust.lifetime_spend || 0) / cust.lifetime_orders)
          : 0;

      return {
        customer: cust,
        lastOrderDate: latestOrderDate,
        daysSincePurchase: daysSince,
        daysUntilDue: restockDays - daysSince,
        avgOrderValue: avgOrder,
      };
    })
    .filter((x): x is ReorderCandidate => x !== null)
    .sort((a, b) => a.daysUntilDue - b.daysUntilDue);

  const dueNow = candidates.filter((c) => c.daysUntilDue <= 0);
  const dueNext7 = candidates.filter((c) => c.daysUntilDue > 0 && c.daysUntilDue <= 7);

  const visible =
    filterMode === 'due_now' ? dueNow : filterMode === 'next_7' ? dueNext7 : candidates;

  const potentialRevenue = dueNow.reduce((sum, c) => sum + c.avgOrderValue, 0);

  const sendReorderWhatsApp = (cand: ReorderCandidate) => {
    const cleanPhone = cand.customer.phone_number.replace(/[^\d]/g, '');
    const reorderTpl = templates.find((t) => t.stage === 'reorder' || t.stage === 'repurchase_due');
    const text = reorderTpl
      ? reorderTpl.body
          .replace(/\{name\}/gi, cand.customer.full_name)
          .replace(/\{company\}/gi, settings.company_name)
      : `Hello ${cand.customer.full_name}! It's been ${cand.daysSincePurchase} days since your last order with ${settings.company_name}. Ready for a restock? Reply here and we'll prioritize your delivery today!`;
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <section className="page on" id="page-reorder">
      <div className="phead">
        <div>
          <div className="crumb">
            <b>Commerce Retention</b> · Automated Repurchase Cycle
          </div>
          <h1>30-Day Reorder Engine</h1>
          <p>
            Automatically identifies past buyers who are due to restock based on their last delivered purchase date.
          </p>
        </div>

        <div className="sp" style={{ alignItems: 'center' }}>
          <label style={{ fontSize: '12px', color: 'var(--t3)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>Restock cycle (days):</span>
            <input
              className="inp mono"
              type="number"
              min="7"
              max="180"
              value={restockDays}
              onChange={(e) => setRestockDays(Math.max(1, Number(e.target.value) || 30))}
              style={{ width: '76px', height: '34px' }}
            />
          </label>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid g4" style={{ marginBottom: '20px' }}>
        <div className="card kpi gold lift">
          <div className="lbl">
            <span>Due to Restock Now</span>
            <RefreshCw size={14} color="var(--gold)" />
          </div>
          <div className="val">{dueNow.length}</div>
          <span className="chg dn">{restockDays}+ days since last purchase</span>
        </div>

        <div className="card kpi lift">
          <div className="lbl">
            <span>Due in Next 7 Days</span>
            <Clock size={14} color="var(--blue)" />
          </div>
          <div className="val">{dueNext7.length}</div>
          <span className="chg">Upcoming restock window</span>
        </div>

        <div className="card kpi green lift">
          <div className="lbl">
            <span>Potential Repeat Revenue</span>
            <DollarSign size={14} color="var(--green)" />
          </div>
          <div className="val">
            {curr}
            {potentialRevenue.toLocaleString()}
          </div>
          <span className="chg up">Based on avg order value</span>
        </div>

        <div className="card kpi purple lift">
          <div className="lbl">
            <span>Tracked Buyers</span>
            <Users size={14} color="var(--purple)" />
          </div>
          <div className="val">{candidates.length}</div>
          <span className="chg">With delivered history</span>
        </div>
      </div>

      <div style={{ marginBottom: '16px' }}>
        <div className="tabs">
          <button className={filterMode === 'due_now' ? 'on' : ''} onClick={() => setFilterMode('due_now')}>
            Due Now ({dueNow.length})
          </button>
          <button className={filterMode === 'next_7' ? 'on' : ''} onClick={() => setFilterMode('next_7')}>
            Due in Next 7 Days ({dueNext7.length})
          </button>
          <button className={filterMode === 'all' ? 'on' : ''} onClick={() => setFilterMode('all')}>
            All Past Buyers ({candidates.length})
          </button>
        </div>
      </div>

      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Last Delivered</th>
              <th>Restock Status</th>
              <th>Avg Order / LTV</th>
              <th>Outreach</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', padding: '36px', color: 'var(--t3)' }}>
                  No customers match this reorder window yet. Delivered orders automatically populate this engine.
                </td>
              </tr>
            ) : (
              visible.map((c) => (
                <tr key={c.customer.id}>
                  <td>
                    <b>{c.customer.full_name}</b>
                    <div style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
                      {c.customer.phone_number} {c.customer.city ? `· ${c.customer.city}` : ''}
                    </div>
                  </td>
                  <td className="mono" style={{ fontSize: '12px' }}>
                    {new Date(c.lastOrderDate).toLocaleDateString()}
                    <div style={{ fontSize: '11px', color: 'var(--t3)' }}>
                      {c.daysSincePurchase} days ago
                    </div>
                  </td>
                  <td>
                    {c.daysUntilDue <= 0 ? (
                      <span className="badge b-gold">Overdue by {Math.abs(c.daysUntilDue)}d</span>
                    ) : (
                      <span className="badge b-blue">Due in {c.daysUntilDue}d</span>
                    )}
                  </td>
                  <td className="mono">
                    <b>{curr}{c.avgOrderValue.toLocaleString()}</b>
                    <div style={{ fontSize: '11px', color: 'var(--t3)' }}>
                      LTV: {curr}{Number(c.customer.lifetime_spend || 0).toLocaleString()}
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button className="btn btn-pri btn-sm" onClick={() => sendReorderWhatsApp(c)}>
                        <MessageSquare size={12} /> Send Reorder WhatsApp
                      </button>
                      <a href={`tel:${c.customer.phone_number}`} className="btn btn-sec btn-sm">
                        <PhoneCall size={12} /> Call
                      </a>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
