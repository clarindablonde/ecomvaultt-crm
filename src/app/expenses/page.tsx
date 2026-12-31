'use client';

import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
} from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import { snapshotToArray } from '@/lib/firebase/firestore';
import { compressImageToDataUrl } from '@/lib/image';
import { useAuth } from '@/context/AuthContext';
import { Expense } from '@/types/database';
import {
  DollarSign,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Upload,
  Image as ImageIcon,
  X,
} from 'lucide-react';

export default function ExpensesPage() {
  const { profile, isSuperAdmin } = useAuth();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [lightboxPhotos, setLightboxPhotos] = useState<string[] | null>(null);

  // Form state
  const [formCategory, setFormCategory] = useState<string>('logistics');
  const [formDesc, setFormDesc] = useState('');
  const [formVendor, setFormVendor] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formMethod, setFormMethod] = useState('Bank Transfer');
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [receiptPhotos, setReceiptPhotos] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const db = getFirebaseDb();
    const unsubscribe = onSnapshot(
      query(collection(db, 'expenses'), orderBy('created_at', 'desc')),
      (snap) => {
        setExpenses(snapshotToArray<Expense>(snap));
        setLoading(false);
      },
      (err) => {
        console.error('Could not query expenses from Firestore:', err);
        setExpenses([]);
        setLoading(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, []);

  const approvedExpenses = expenses.filter((e) => e.status === 'approved');
  const pendingExpenses = expenses.filter((e) => e.status === 'pending');
  const rejectedExpenses = expenses.filter((e) => e.status === 'rejected');

  const totalApproved = approvedExpenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const totalPending = pendingExpenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const totalAll = expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const filteredExpenses = expenses.filter((item) => {
    const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
    const matchesCat = categoryFilter === 'all' || item.category === categoryFilter;
    const matchesSearch =
      searchQuery === '' ||
      (item.code && item.code.toLowerCase().includes(searchQuery.toLowerCase())) ||
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.vendor && item.vendor.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (item.recorded_by && item.recorded_by.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesStatus && matchesCat && matchesSearch;
  });

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 4 - receiptPhotos.length);
    for (const file of files) {
      try {
        const dataUrl = await compressImageToDataUrl(file, 720, 0.75);
        setReceiptPhotos((prev) => (prev.length < 4 ? [...prev, dataUrl] : prev));
      } catch (err) {
        console.error('Receipt image compression error:', err);
      }
    }
    e.target.value = '';
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDesc || !formAmount) return;
    setSaving(true);

    try {
      const db = getFirebaseDb();
      const now = new Date().toISOString();
      const code = `EXP-${Math.floor(1000 + Math.random() * 9000)}`;

      await addDoc(collection(db, 'expenses'), {
        code,
        title: formDesc.trim(),
        vendor: formVendor.trim(),
        category: formCategory,
        amount: Math.max(0, parseFloat(formAmount) || 0),
        paid_via: formMethod,
        recorded_by: profile?.full_name || 'Staff',
        status: 'pending',
        receipt_photos: receiptPhotos,
        expense_date: formDate || now.slice(0, 10),
        created_at: now,
      });

      setFormDesc('');
      setFormVendor('');
      setFormAmount('');
      setReceiptPhotos([]);
      setIsModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleReviewExpense = async (expenseId: string, nextStatus: 'approved' | 'rejected') => {
    const db = getFirebaseDb();
    await updateDoc(doc(db, 'expenses', expenseId), {
      status: nextStatus,
      approved_by: profile?.full_name || 'Super Admin',
      approved_at: new Date().toISOString(),
    });
  };

  return (
    <section className="page on" id="page-expenses">
      <div className="phead">
        <div>
          <div className="crumb">
            <b>FINANCE</b> · Operational Expenses & Approvals
          </div>
          <h1>Expenses & Disbursement Approval Ledger</h1>
          <p>
            Submit expenses with receipt proofs. Only <b>Approved</b> expenses count toward realized OPEX and Net Profit.
          </p>
        </div>
        <button className="btn btn-pri" onClick={() => setIsModalOpen(true)}>
          <Plus size={15} />
          <span>Record Expense</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid g4" style={{ marginBottom: '22px' }}>
        <div className="card kpi green lift">
          <div className="lbl">
            <span>Approved OPEX</span>
            <CheckCircle2 size={14} color="var(--green)" />
          </div>
          <div className="val">₦{totalApproved.toLocaleString()}</div>
          <span className="chg up">{approvedExpenses.length} approved disbursements</span>
        </div>

        <div className="card kpi gold lift">
          <div className="lbl">
            <span>Awaiting Approval</span>
            <Clock size={14} color="var(--gold)" />
          </div>
          <div className="val">₦{totalPending.toLocaleString()}</div>
          <span className="chg dn">{pendingExpenses.length} pending review</span>
        </div>

        <div className="card kpi lift">
          <div className="lbl">
            <span>Total Submitted</span>
            <DollarSign size={14} color="var(--blue)" />
          </div>
          <div className="val">₦{totalAll.toLocaleString()}</div>
          <span className="chg">{expenses.length} total entries</span>
        </div>

        <div className="card kpi red lift">
          <div className="lbl">
            <span>Rejected</span>
            <XCircle size={14} color="var(--red)" />
          </div>
          <div className="val">{rejectedExpenses.length}</div>
          <span className="chg">Excluded from profit</span>
        </div>
      </div>

      {/* Filters */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
          marginBottom: '18px',
        }}
      >
        <div className="tabs">
          <button className={statusFilter === 'all' ? 'on' : ''} onClick={() => setStatusFilter('all')}>
            All ({expenses.length})
          </button>
          <button className={statusFilter === 'pending' ? 'on' : ''} onClick={() => setStatusFilter('pending')}>
            Pending ({pendingExpenses.length})
          </button>
          <button className={statusFilter === 'approved' ? 'on' : ''} onClick={() => setStatusFilter('approved')}>
            Approved ({approvedExpenses.length})
          </button>
          <button className={statusFilter === 'rejected' ? 'on' : ''} onClick={() => setStatusFilter('rejected')}>
            Rejected ({rejectedExpenses.length})
          </button>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            className="inp"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            style={{ width: '160px', height: '36px', fontSize: '12.5px' }}
          >
            <option value="all">All Categories</option>
            <option value="logistics">Logistics / Riders</option>
            <option value="packaging">Packaging</option>
            <option value="marketing">Marketing</option>
            <option value="warehousing">Warehousing</option>
            <option value="utilities">Utilities / Office</option>
            <option value="salaries">Salaries / Commission</option>
          </select>

          <div style={{ position: 'relative', width: '220px' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--t3)' }}
            />
            <input
              className="inp"
              placeholder="Search expenses…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '30px', height: '36px', fontSize: '12.5px' }}
            />
          </div>
        </div>
      </div>

      {/* Expenses Table */}
      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>Code & Title</th>
              <th>Category</th>
              <th>Amount</th>
              <th>Proof</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '32px', color: 'var(--t3)' }}>
                  Loading expenses…
                </td>
              </tr>
            ) : filteredExpenses.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '36px', color: 'var(--t3)' }}>
                  No expenses match this filter. Click <b>Record Expense</b> to submit a disbursement.
                </td>
              </tr>
            ) : (
              filteredExpenses.map((item) => (
                <tr key={item.id}>
                  <td>
                    <b style={{ color: 'var(--t1)' }}>{item.title}</b>
                    <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '2px' }}>
                      <span className="mono">{item.code}</span> · {item.paid_via || 'Transfer'}
                      {item.vendor ? ` · Paid to: ${item.vendor}` : ''} · By {item.recorded_by || 'Staff'}
                    </div>
                  </td>
                  <td>
                    <span className="badge b-blue" style={{ textTransform: 'capitalize' }}>
                      {item.category}
                    </span>
                  </td>
                  <td className="mono">
                    <b>₦{Number(item.amount).toLocaleString()}</b>
                  </td>
                  <td>
                    {item.receipt_photos && item.receipt_photos.length > 0 ? (
                      <button
                        className="btn btn-sec btn-sm"
                        onClick={() => setLightboxPhotos(item.receipt_photos || null)}
                      >
                        <ImageIcon size={12} /> {item.receipt_photos.length} photo
                        {item.receipt_photos.length > 1 ? 's' : ''}
                      </button>
                    ) : (
                      <span style={{ fontSize: '11.5px', color: 'var(--t3)' }}>None</span>
                    )}
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        item.status === 'approved'
                          ? 'b-green'
                          : item.status === 'rejected'
                          ? 'b-red'
                          : 'b-gold'
                      }`}
                    >
                      {item.status}
                    </span>
                  </td>
                  <td>
                    {item.status === 'pending' && isSuperAdmin ? (
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          className="btn btn-pri btn-sm"
                          style={{ background: 'var(--green)', borderColor: 'var(--green)' }}
                          onClick={() => handleReviewExpense(item.id, 'approved')}
                        >
                          <CheckCircle2 size={12} /> Approve
                        </button>
                        <button
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--red)' }}
                          onClick={() => handleReviewExpense(item.id, 'rejected')}
                        >
                          <XCircle size={12} /> Reject
                        </button>
                      </div>
                    ) : (
                      <span style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
                        {item.approved_by ? `Reviewed by ${item.approved_by}` : '—'}
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Record Expense Modal */}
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
          <div
            className="card modal-card"
            style={{ width: '100%', maxWidth: '520px', maxHeight: '90vh', overflowY: 'auto', background: 'var(--card)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h2 style={{ fontSize: '18px', fontWeight: 800 }}>Record Operational Expense</h2>
                <p style={{ fontSize: '12px', color: 'var(--t3)' }}>
                  Submitted expenses enter Pending Approval until reviewed by Super Admin.
                </p>
              </div>
              <button className="icon-btn" onClick={() => setIsModalOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateExpense} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field">
                <label>Description / Title *</label>
                <input
                  className="inp"
                  required
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="e.g. Dispatch Rider Fuel & Maintenance"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Category</label>
                  <select className="inp" value={formCategory} onChange={(e) => setFormCategory(e.target.value)}>
                    <option value="logistics">Logistics / Riders</option>
                    <option value="packaging">Packaging</option>
                    <option value="marketing">Marketing</option>
                    <option value="warehousing">Warehousing</option>
                    <option value="utilities">Utilities / Office</option>
                    <option value="salaries">Salaries / Commission</option>
                  </select>
                </div>
                <div className="field">
                  <label>Amount (₦) *</label>
                  <input
                    className="inp mono"
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    placeholder="25000"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Paid Via</label>
                  <select className="inp" value={formMethod} onChange={(e) => setFormMethod(e.target.value)}>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash / Petty Cash</option>
                    <option value="POS / Card">POS / Card</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="field">
                  <label>Vendor / Paid To</label>
                  <input
                    className="inp"
                    value={formVendor}
                    onChange={(e) => setFormVendor(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
                <div className="field">
                  <label>Expense Date</label>
                  <input
                    className="inp"
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Receipt Photos Upload (up to 4) */}
              <div className="field">
                <label>Proof of Payment / Receipts (Up to 4 photos)</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  {receiptPhotos.map((src, idx) => (
                    <div key={idx} style={{ position: 'relative' }}>
                      <img
                        src={src}
                        alt={`Receipt ${idx + 1}`}
                        style={{
                          width: '56px',
                          height: '56px',
                          borderRadius: '8px',
                          objectFit: 'cover',
                          border: '1px solid var(--border)',
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setReceiptPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        style={{
                          position: 'absolute',
                          top: '-6px',
                          right: '-6px',
                          width: '18px',
                          height: '18px',
                          borderRadius: '50%',
                          background: 'var(--red)',
                          color: '#fff',
                          fontSize: '10px',
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {receiptPhotos.length < 4 && (
                    <label className="btn btn-sec btn-sm" style={{ cursor: 'pointer', gap: '6px' }}>
                      <Upload size={13} /> Upload Receipt
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleReceiptUpload}
                        style={{ display: 'none' }}
                      />
                    </label>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setIsModalOpen(false)} style={{ flex: 1 }}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-pri" disabled={saving} style={{ flex: 2, justifyContent: 'center' }}>
                  {saving ? 'Submitting…' : 'Submit for Approval →'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Photo Lightbox */}
      {lightboxPhotos && (
        <div
          onClick={() => setLightboxPhotos(null)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.8)',
            zIndex: 120,
            display: 'grid',
            placeItems: 'center',
            padding: '24px',
          }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '720px', width: '100%', maxHeight: '90vh', overflowY: 'auto', background: 'var(--card)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <b>Payment Receipt Proofs ({lightboxPhotos.length})</b>
              <button className="icon-btn" onClick={() => setLightboxPhotos(null)}>
                <X size={16} />
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              {lightboxPhotos.map((src, i) => (
                <img
                  key={i}
                  src={src}
                  alt={`Receipt ${i + 1}`}
                  style={{ width: '100%', borderRadius: '10px', border: '1px solid var(--border)' }}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
