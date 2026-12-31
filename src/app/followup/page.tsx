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
  updateDoc,
} from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import { snapshotToArray } from '@/lib/firebase/firestore';
import { getCompanySettings } from '@/lib/firebase/operations';
import {
  CompanySettings,
  Customer,
  DEFAULT_COMPANY_SETTINGS,
  FollowUpItem,
  FollowUpStage,
  Order,
  SavedMessageTemplate,
} from '@/types/database';
import {
  PhoneCall,
  MessageSquare,
  Plus,
  CheckCircle2,
  Clock,
  Trash2,
  X,
  FileText,
  ArrowRight,
} from 'lucide-react';

const STAGES: Array<{ id: FollowUpStage; label: string; step: number }> = [
  { id: 'welcome', label: '1. Welcome & Thank You', step: 1 },
  { id: 'confirm_order', label: '2. Confirm Order', step: 2 },
  { id: 'on_the_way', label: '3. Package On Its Way', step: 3 },
  { id: 'delivery_day', label: '4. Delivery Day', step: 4 },
  { id: 'after_delivery', label: '5. After Delivery & Feedback', step: 5 },
  { id: 'repurchase_due', label: '6. Due for Repurchase', step: 6 },
  { id: 'completed', label: '7. Completed', step: 7 },
];

function fillTemplate(
  body: string,
  vars: { name?: string; company?: string; order?: string; total?: string }
) {
  return body
    .replace(/\{name\}/gi, vars.name || 'Customer')
    .replace(/\{company\}/gi, vars.company || 'Clarinda Blonde')
    .replace(/\{order\}/gi, vars.order || '')
    .replace(/\{total\}/gi, vars.total || '');
}

export default function FollowUpPage() {
  const [activeTab, setActiveTab] = useState<'pipeline' | 'calls' | 'templates'>('pipeline');
  const [followUps, setFollowUps] = useState<FollowUpItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [templates, setTemplates] = useState<SavedMessageTemplate[]>([]);
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_COMPANY_SETTINGS);
  const [dueOnly, setDueOnly] = useState(false);

  // Add Follow-Up Modal
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [fName, setFName] = useState('');
  const [fPhone, setFPhone] = useState('');
  const [fStage, setFStage] = useState<FollowUpStage>('confirm_order');
  const [fRemindAt, setFRemindAt] = useState('');
  const [fNote, setFNote] = useState('');

  // Template form
  const [tplTitle, setTplTitle] = useState('');
  const [tplStage, setTplStage] = useState<string>('confirm_order');
  const [tplBody, setTplBody] = useState('');

  useEffect(() => {
    getCompanySettings().then(setSettings);
    const db = getFirebaseDb();

    const unsubFu = onSnapshot(
      query(collection(db, 'follow_ups'), orderBy('created_at', 'desc')),
      (snap) => setFollowUps(snapshotToArray<FollowUpItem>(snap))
    );
    const unsubCust = onSnapshot(collection(db, 'customers'), (snap) =>
      setCustomers(snapshotToArray<Customer>(snap))
    );
    const unsubOrd = onSnapshot(
      query(collection(db, 'orders'), orderBy('created_at', 'desc')),
      (snap) => setOrders(snapshotToArray<Order>(snap))
    );
    const unsubTpl = onSnapshot(
      query(collection(db, 'saved_messages'), orderBy('created_at', 'desc')),
      (snap) => setTemplates(snapshotToArray<SavedMessageTemplate>(snap))
    );

    return () => {
      unsubFu();
      unsubCust();
      unsubOrd();
      unsubTpl();
    };
  }, []);

  const curr = settings.currency_symbol || '₦';

  const handleOrderSelect = (ordId: string) => {
    setSelectedOrderId(ordId);
    const ord = orders.find((o) => o.id === ordId);
    if (ord) {
      const cust = customers.find((c) => c.id === ord.customer_id);
      if (cust) {
        setFName(cust.full_name);
        setFPhone(cust.phone_number);
      }
    }
  };

  const handleCreateFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fName.trim() || !fPhone.trim()) return;
    const ord = orders.find((o) => o.id === selectedOrderId);
    const db = getFirebaseDb();
    const now = new Date().toISOString();

    await addDoc(collection(db, 'follow_ups'), {
      order_id: ord?.id || '',
      order_code: ord?.order_code || '',
      customer_id: ord?.customer_id || '',
      customer_name: fName.trim(),
      phone_number: fPhone.trim(),
      total_amount: ord?.total_amount || 0,
      stage: fStage,
      remind_at: fRemindAt || now.slice(0, 10),
      note: fNote.trim(),
      is_active: true,
      created_at: now,
      updated_at: now,
    });

    setIsAddOpen(false);
    setSelectedOrderId('');
    setFName('');
    setFPhone('');
    setFNote('');
  };

  const advanceStage = async (item: FollowUpItem) => {
    const idx = STAGES.findIndex((s) => s.id === item.stage);
    const next = STAGES[Math.min(STAGES.length - 1, idx + 1)];
    const db = getFirebaseDb();
    await updateDoc(doc(db, 'follow_ups', item.id), {
      stage: next.id,
      is_active: next.id !== 'completed',
      updated_at: new Date().toISOString(),
    });
  };

  const stopFollowUp = async (item: FollowUpItem) => {
    const db = getFirebaseDb();
    await updateDoc(doc(db, 'follow_ups', item.id), {
      is_active: false,
      updated_at: new Date().toISOString(),
    });
  };

  const openWhatsAppWithStage = (
    phone: string,
    name: string,
    stage: string,
    orderCode?: string,
    total?: number
  ) => {
    const cleanPhone = phone.replace(/[^\d]/g, '');
    const matchTpl = templates.find((t) => t.stage === stage) || templates[0];
    const defaultText = `Hello ${name}, checking in from ${settings.company_name}${
      orderCode ? ` regarding order ${orderCode}` : ''
    }!`;
    const body = matchTpl
      ? fillTemplate(matchTpl.body, {
          name,
          company: settings.company_name,
          order: orderCode || '',
          total: total ? `${curr}${Number(total).toLocaleString()}` : '',
        })
      : defaultText;
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(body)}`, '_blank');
  };

  const handleLogCall = async (cust: Customer) => {
    const db = getFirebaseDb();
    await updateDoc(doc(db, 'customers', cust.id), {
      call_attempts: (Number(cust.call_attempts) || 0) + 1,
      updated_at: new Date().toISOString(),
    });
  };

  const handleUpdateCallStatus = async (cust: Customer, status: Customer['call_status']) => {
    const db = getFirebaseDb();
    await updateDoc(doc(db, 'customers', cust.id), {
      call_status: status,
      updated_at: new Date().toISOString(),
    });
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplTitle.trim() || !tplBody.trim()) return;
    const db = getFirebaseDb();
    await addDoc(collection(db, 'saved_messages'), {
      title: tplTitle.trim(),
      stage: tplStage,
      body: tplBody.trim(),
      created_at: new Date().toISOString(),
    });
    setTplTitle('');
    setTplBody('');
  };

  const handleDeleteTemplate = async (id: string) => {
    const db = getFirebaseDb();
    await deleteDoc(doc(db, 'saved_messages', id));
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const activeFollowUps = followUps.filter((f) => f.is_active !== false && f.stage !== 'completed');
  const dueNowCount = activeFollowUps.filter((f) => !f.remind_at || f.remind_at <= todayStr).length;

  const visibleFollowUps = dueOnly
    ? activeFollowUps.filter((f) => !f.remind_at || f.remind_at <= todayStr)
    : activeFollowUps;

  const customersToCall = customers.filter(
    (c) =>
      c.call_status === 'not_picking' ||
      c.call_status === 'not_ready' ||
      c.call_status === 'postponed' ||
      c.call_status === 'new' ||
      c.tags?.includes('follow_up') ||
      c.tags?.includes('at_risk') ||
      (c.lifetime_orders || 0) === 0
  );

  return (
    <section className="page on" id="page-followup">
      <div className="phead">
        <div>
          <div className="crumb">
            <b>Commerce Retention</b> · 7-Stage Customer Journey
          </div>
          <h1>Follow-Up Pipeline & Saved WhatsApp Templates</h1>
          <p>
            Guide every customer from order confirmation to repeat purchase with scheduled reminders and 1-tap WhatsApp templates.
          </p>
        </div>
        <div className="sp">
          <div className="tabs">
            <button className={activeTab === 'pipeline' ? 'on' : ''} onClick={() => setActiveTab('pipeline')}>
              Follow-Ups ({activeFollowUps.length})
            </button>
            <button className={activeTab === 'calls' ? 'on' : ''} onClick={() => setActiveTab('calls')}>
              Customers to Call ({customersToCall.length})
            </button>
            <button className={activeTab === 'templates' ? 'on' : ''} onClick={() => setActiveTab('templates')}>
              Saved Messages ({templates.length})
            </button>
          </div>
          <button className="btn btn-pri" onClick={() => setIsAddOpen(true)}>
            <Plus size={15} /> Add Follow-Up
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid g4" style={{ marginBottom: '20px' }}>
        <div className="card kpi lift">
          <div className="lbl">
            <span>Active Follow-Ups</span>
            <Clock size={14} color="var(--blue)" />
          </div>
          <div className="val">{activeFollowUps.length}</div>
          <span className="chg">Across 7 journey stages</span>
        </div>
        <div className="card kpi gold lift">
          <div className="lbl">
            <span>Due Now / Today</span>
            <PhoneCall size={14} color="var(--gold)" />
          </div>
          <div className="val">{dueNowCount}</div>
          <span className="chg dn">Needs immediate outreach</span>
        </div>
        <div className="card kpi purple lift">
          <div className="lbl">
            <span>Call Queue</span>
            <PhoneCall size={14} color="var(--purple)" />
          </div>
          <div className="val">{customersToCall.length}</div>
          <span className="chg">Leads & unconfirmed buyers</span>
        </div>
        <div className="card kpi green lift">
          <div className="lbl">
            <span>Saved Templates</span>
            <FileText size={14} color="var(--green)" />
          </div>
          <div className="val">{templates.length}</div>
          <span className="chg up">1-tap WhatsApp scripts</span>
        </div>
      </div>

      {/* TAB 1: FOLLOW-UP PIPELINE */}
      {activeTab === 'pipeline' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <button
              className={`btn btn-sm ${dueOnly ? 'btn-pri' : 'btn-sec'}`}
              onClick={() => setDueOnly(!dueOnly)}
            >
              <Clock size={13} /> {dueOnly ? 'Showing Due Now Only' : `Filter: Due Now (${dueNowCount})`}
            </button>
          </div>

          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>Customer & Order</th>
                  <th>Current Stage</th>
                  <th>Remind Date</th>
                  <th>Note</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleFollowUps.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: '36px', color: 'var(--t3)' }}>
                      No active follow-ups yet. Click <b>Add Follow-Up</b> to start tracking a customer journey.
                    </td>
                  </tr>
                ) : (
                  visibleFollowUps.map((item) => {
                    const st = STAGES.find((s) => s.id === item.stage) || STAGES[0];
                    const isDue = !item.remind_at || item.remind_at <= todayStr;
                    return (
                      <tr key={item.id}>
                        <td>
                          <b>{item.customer_name}</b>
                          <div style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
                            {item.phone_number} {item.order_code ? `· ${item.order_code}` : ''}
                          </div>
                        </td>
                        <td>
                          <span className="badge b-blue">{st.label}</span>
                        </td>
                        <td className="mono" style={{ fontSize: '12px' }}>
                          <span className={`badge ${isDue ? 'b-gold' : 'b-green'}`}>
                            {item.remind_at || 'Today'}
                          </span>
                        </td>
                        <td style={{ fontSize: '12px', color: 'var(--t2)' }}>{item.note || '—'}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              className="btn btn-sec btn-sm"
                              onClick={() =>
                                openWhatsAppWithStage(
                                  item.phone_number,
                                  item.customer_name,
                                  item.stage,
                                  item.order_code,
                                  item.total_amount
                                )
                              }
                            >
                              <MessageSquare size={12} color="var(--green)" /> WhatsApp
                            </button>
                            <a href={`tel:${item.phone_number}`} className="btn btn-sec btn-sm">
                              <PhoneCall size={12} /> Call
                            </a>
                            <button className="btn btn-pri btn-sm" onClick={() => advanceStage(item)}>
                              Done <ArrowRight size={12} />
                            </button>
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => stopFollowUp(item)}
                              title="Stop Follow-Up"
                              style={{ color: 'var(--red)' }}
                            >
                              <X size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TAB 2: CUSTOMERS TO CALL */}
      {activeTab === 'calls' && (
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Call Status</th>
                <th>Attempts</th>
                <th>Quick Actions</th>
              </tr>
            </thead>
            <tbody>
              {customersToCall.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: '36px', color: 'var(--t3)' }}>
                    Call queue is empty.
                  </td>
                </tr>
              ) : (
                customersToCall.map((cust) => (
                  <tr key={cust.id}>
                    <td>
                      <b>{cust.full_name}</b>
                      <div style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
                        {cust.phone_number} {cust.city ? `· ${cust.city}` : ''}
                      </div>
                    </td>
                    <td>
                      <select
                        className="inp"
                        value={cust.call_status || 'new'}
                        onChange={(e) =>
                          handleUpdateCallStatus(cust, e.target.value as Customer['call_status'])
                        }
                        style={{ width: '160px', height: '34px', fontSize: '12px' }}
                      >
                        <option value="new">New — Unconfirmed</option>
                        <option value="not_picking">Not Picking</option>
                        <option value="not_ready">Not Ready</option>
                        <option value="postponed">Postponed</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="delivered">Delivered</option>
                      </select>
                    </td>
                    <td className="mono">
                      <span className="badge b-purple">{cust.call_attempts || 0} calls</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button className="btn btn-sec btn-sm" onClick={() => handleLogCall(cust)}>
                          +1 Call
                        </button>
                        <a href={`tel:${cust.phone_number}`} className="btn btn-sec btn-sm">
                          <PhoneCall size={12} /> Call
                        </a>
                        <button
                          className="btn btn-pri btn-sm"
                          onClick={() => openWhatsAppWithStage(cust.phone_number, cust.full_name, 'confirm_order')}
                        >
                          <MessageSquare size={12} /> WhatsApp
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: SAVED TEMPLATES */}
      {activeTab === 'templates' && (
        <div className="grid g2" style={{ gap: '20px', alignItems: 'start' }}>
          <div className="card">
            <h3 style={{ fontSize: '15px', marginBottom: '6px' }}>Create Saved WhatsApp Template</h3>
            <p style={{ fontSize: '12px', color: 'var(--t3)', marginBottom: '14px' }}>
              Supported placeholders: <code>{'{name}'}</code>, <code>{'{company}'}</code>,{' '}
              <code>{'{order}'}</code>, <code>{'{total}'}</code>
            </p>
            <form onSubmit={handleCreateTemplate} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field">
                <label>Template Title</label>
                <input
                  className="inp"
                  required
                  value={tplTitle}
                  onChange={(e) => setTplTitle(e.target.value)}
                  placeholder="e.g. Order Confirmation Message"
                />
              </div>
              <div className="field">
                <label>Journey Stage</label>
                <select className="inp" value={tplStage} onChange={(e) => setTplStage(e.target.value)}>
                  {STAGES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                  <option value="reorder">Reorder Reminder</option>
                </select>
              </div>
              <div className="field">
                <label>Message Body</label>
                <textarea
                  className="inp"
                  rows={4}
                  required
                  value={tplBody}
                  onChange={(e) => setTplBody(e.target.value)}
                  placeholder="Hi {name}! Thank you for ordering from {company}. Your order {order} ({total}) is confirmed and will be dispatched shortly."
                />
              </div>
              <button type="submit" className="btn btn-pri" style={{ justifyContent: 'center' }}>
                <CheckCircle2 size={14} /> Save Template
              </button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ fontSize: '15px', marginBottom: '14px' }}>Saved Templates ({templates.length})</h3>
            {templates.length === 0 ? (
              <div style={{ padding: '28px', textAlign: 'center', color: 'var(--t3)', fontSize: '13px' }}>
                No templates saved yet. Create reusable WhatsApp scripts on the left.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {templates.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      padding: '12px 14px',
                      borderRadius: '10px',
                      background: 'var(--bg-subtle)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <div>
                        <b style={{ fontSize: '13px' }}>{t.title}</b>{' '}
                        <span className="badge b-blue" style={{ fontSize: '10px' }}>
                          {t.stage.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <button className="icon-btn" onClick={() => handleDeleteTemplate(t.id)}>
                        <Trash2 size={13} color="var(--red)" />
                      </button>
                    </div>
                    <p style={{ fontSize: '12px', color: 'var(--t2)', whiteSpace: 'pre-wrap' }}>{t.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Follow-Up Modal */}
      {isAddOpen && (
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
              <h2 style={{ fontSize: '17px', fontWeight: 800 }}>Schedule Customer Follow-Up</h2>
              <button className="icon-btn" onClick={() => setIsAddOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateFollowUp} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {orders.length > 0 && (
                <div className="field">
                  <label>Link to Existing Order (Optional)</label>
                  <select className="inp" value={selectedOrderId} onChange={(e) => handleOrderSelect(e.target.value)}>
                    <option value="">Manual entry</option>
                    {orders.slice(0, 30).map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.order_code} — {curr}{Number(o.total_amount).toLocaleString()}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Customer Name *</label>
                  <input className="inp" required value={fName} onChange={(e) => setFName(e.target.value)} />
                </div>
                <div className="field">
                  <label>Phone / WhatsApp *</label>
                  <input className="inp" required value={fPhone} onChange={(e) => setFPhone(e.target.value)} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Journey Stage</label>
                  <select className="inp" value={fStage} onChange={(e) => setFStage(e.target.value as FollowUpStage)}>
                    {STAGES.filter((s) => s.id !== 'completed').map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Remind Me On</label>
                  <input
                    className="inp"
                    type="date"
                    value={fRemindAt}
                    onChange={(e) => setFRemindAt(e.target.value)}
                  />
                </div>
              </div>
              <div className="field">
                <label>Note</label>
                <input
                  className="inp"
                  value={fNote}
                  onChange={(e) => setFNote(e.target.value)}
                  placeholder="e.g. Confirm lekki delivery address before dispatch"
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setIsAddOpen(false)} style={{ flex: 1 }}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-pri" style={{ flex: 2, justifyContent: 'center' }}>
                  Add to Pipeline →
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
