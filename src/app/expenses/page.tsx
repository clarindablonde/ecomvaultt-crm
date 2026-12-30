'use client';

import React, { useEffect, useState } from 'react';
import { addDoc, collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import { snapshotToArray } from '@/lib/firebase/firestore';
import { useAuth } from '@/context/AuthContext';
import { Expense } from '@/types/database';
import {
  Receipt,
  DollarSign,
  TrendingUp,
  Plus,
  Search,
  Filter,
  Truck,
  Package,
  Megaphone,
  CheckCircle2,
  Calendar,
  X,
} from 'lucide-react';

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { profile } = useAuth();

  // Form state
  const [formCategory, setFormCategory] = useState<string>('logistics');
  const [formDesc, setFormDesc] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formMethod, setFormMethod] = useState('Zenith Corporate Transfer');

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

  const totalOpex = expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const logisticsTotal = expenses
    .filter((e) => e.category === 'logistics' || e.category === 'dispatch_fuel_repairs')
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const packagingTotal = expenses
    .filter((e) => e.category === 'packaging')
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const marketingTotal = expenses
    .filter((e) => e.category === 'marketing' || e.category === 'advertising')
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const filteredExpenses = expenses.filter((item) => {
    const matchesCat = categoryFilter === 'all' || item.category === categoryFilter;
    const matchesSearch =
      searchQuery === '' ||
      (item.code && item.code.toLowerCase().includes(searchQuery.toLowerCase())) ||
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.recorded_by && item.recorded_by.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCat && matchesSearch;
  });

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDesc || !formAmount) return;

    const code = `EXP-${Math.floor(1000 + Math.random() * 9000)}`;
    const newRecord = {
      code,
      title: formDesc,
      category: formCategory,
      amount: parseFloat(formAmount) || 0,
      paid_via: formMethod,
      recorded_by: profile?.full_name || 'Clarinda O.',
      status: 'approved',
    };

    try {
      const db = getFirebaseDb();
      const now = new Date().toISOString();
      await addDoc(collection(db, 'expenses'), {
        ...newRecord,
        expense_date: now,
        created_at: now,
      });
    } catch {
      setExpenses([{ id: Date.now().toString(), ...newRecord, created_at: new Date().toISOString() }, ...expenses]);
    }

    setFormDesc('');
    setFormAmount('');
    setIsModalOpen(false);
  };

  return (
    <section className="page on" id="page-expenses">
      <div className="phead">
        <div>
          <div className="crumb">
            <b>FINANCE</b> · Operational Expenses
          </div>
          <h1>Expenses & Disbursement Ledger</h1>
          <p>Live database ledger of operational overhead, rider logistics stipends, packaging supplies, and ad spend.</p>
        </div>
        <button className="btn btn-pri" onClick={() => setIsModalOpen(true)}>
          <Plus size={15} />
          <span>Record Expense</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid g4" style={{ marginBottom: '24px' }}>
        <div className="card kpi lift">
          <div className="lbl">
            <span>Total Operational OPEX</span>
            <DollarSign size={14} color="var(--blue)" />
          </div>
          <div className="val">₦{totalOpex.toLocaleString()}</div>
          <span className="chg dn">{expenses.length} recorded disbursements</span>
        </div>

        <div className="card kpi lift">
          <div className="lbl">
            <span>Rider Logistics & Fuel</span>
            <Truck size={14} color="var(--gold)" />
          </div>
          <div className="val">₦{logisticsTotal.toLocaleString()}</div>
          <span className="chg up">Fleet mobility costs</span>
        </div>

        <div className="card kpi lift">
          <div className="lbl">
            <span>Packaging & Cartons</span>
            <Package size={14} color="var(--purple)" />
          </div>
          <div className="val">₦{packagingTotal.toLocaleString()}</div>
          <span className="chg up">Fulfillment supplies</span>
        </div>

        <div className="card kpi lift">
          <div className="lbl">
            <span>Marketing & Ad Spend</span>
            <Megaphone size={14} color="var(--green)" />
          </div>
          <div className="val">₦{marketingTotal.toLocaleString()}</div>
          <span className="chg up">WhatsApp Click-to-Chat</span>
        </div>
      </div>

      {/* Filters and Controls */}
      <div
        style={{
          display: 'flex',
          gap: '12px',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '20px',
          background: 'var(--card)',
          padding: '12px 16px',
          borderRadius: 'var(--r-lg)',
          border: '1px solid var(--border)',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--t3)', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Filter size={13} /> Category:
          </span>
          <button
            className={`btn btn-sm ${categoryFilter === 'all' ? 'btn-pri' : 'btn-ghost'}`}
            onClick={() => setCategoryFilter('all')}
          >
            All Categories ({expenses.length})
          </button>
          <button
            className={`btn btn-sm ${categoryFilter === 'logistics' ? 'btn-pri' : 'btn-ghost'}`}
            onClick={() => setCategoryFilter('logistics')}
          >
            Logistics & Fuel
          </button>
          <button
            className={`btn btn-sm ${categoryFilter === 'packaging' ? 'btn-pri' : 'btn-ghost'}`}
            onClick={() => setCategoryFilter('packaging')}
          >
            Packaging
          </button>
          <button
            className={`btn btn-sm ${categoryFilter === 'marketing' ? 'btn-pri' : 'btn-ghost'}`}
            onClick={() => setCategoryFilter('marketing')}
          >
            Marketing
          </button>
          <button
            className={`btn btn-sm ${categoryFilter === 'warehousing' ? 'btn-pri' : 'btn-ghost'}`}
            onClick={() => setCategoryFilter('warehousing')}
          >
            Warehousing
          </button>
        </div>

        <div style={{ position: 'relative', width: '280px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--t3)' }} />
          <input
            className="inp"
            placeholder="Search expense, description…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '32px', height: '34px', fontSize: '12.5px', borderRadius: '8px', width: '100%' }}
          />
        </div>
      </div>

      {/* Expense Ledger Table */}
      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>Expense Code</th>
              <th>Date</th>
              <th>Category</th>
              <th>Description</th>
              <th>Payment Method</th>
              <th>Recorded By</th>
              <th>Amount</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '32px', color: 'var(--t3)' }}>
                  Loading database records…
                </td>
              </tr>
            ) : filteredExpenses.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '32px', color: 'var(--t3)' }}>
                  No expense records found.
                </td>
              </tr>
            ) : (
              filteredExpenses.map((e) => (
                <tr key={e.id}>
                  <td className="mono">
                    <b style={{ color: 'var(--blue)' }}>{e.code || 'EXP'}</b>
                  </td>
                  <td style={{ fontSize: '12px', color: 'var(--t3)' }}>
                    {e.created_at ? new Date(e.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : 'Today'}
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        e.category === 'logistics' || e.category === 'dispatch_fuel_repairs'
                          ? 'b-gold'
                          : e.category === 'marketing' || e.category === 'advertising'
                          ? 'b-green'
                          : e.category === 'packaging'
                          ? 'b-purple'
                          : 'b-blue'
                      }`}
                      style={{ textTransform: 'capitalize' }}
                    >
                      {e.category.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td>
                    <b style={{ color: 'var(--t1)' }}>{e.title}</b>
                  </td>
                  <td style={{ fontSize: '12.5px', color: 'var(--t2)' }}>{e.paid_via || 'Bank Transfer'}</td>
                  <td style={{ fontSize: '12.5px', color: 'var(--t2)' }}>{e.recorded_by || 'Staff'}</td>
                  <td className="mono">
                    <b style={{ color: 'var(--red)', fontSize: '13.5px' }}>-₦{Number(e.amount).toLocaleString()}</b>
                  </td>
                  <td>
                    <span className="badge b-green">
                      <CheckCircle2 size={11} /> Approved
                    </span>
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
            background: 'rgba(0, 0, 0, 0.65)',
            display: 'grid',
            placeItems: 'center',
            zIndex: 100,
            padding: '20px',
            backdropFilter: 'blur(4px)',
          }}
        >
          <div
            className="card"
            style={{
              width: '100%',
              maxWidth: '480px',
              padding: '24px',
              background: 'var(--card-elevated)',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 600 }}>Record Operational Expense in Database</h3>
              <button className="icon-btn" style={{ width: '28px', height: '28px' }} onClick={() => setIsModalOpen(false)}>
                <X size={14} />
              </button>
            </div>

            <form onSubmit={handleCreateExpense} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--t2)', display: 'block', marginBottom: '6px' }}>
                  Category
                </label>
                <select
                  className="inp"
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  style={{ width: '100%' }}
                >
                  <option value="logistics">Logistics & Rider Fuel</option>
                  <option value="packaging">Packaging & Bubble Wrap</option>
                  <option value="marketing">Marketing & Ad Spend</option>
                  <option value="warehousing">Warehousing & Utilities</option>
                  <option value="utilities">Internet, Software & Subscriptions</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--t2)', display: 'block', marginBottom: '6px' }}>
                  Description / Purpose
                </label>
                <input
                  className="inp"
                  placeholder="e.g. Fuel stipend for Abuja dispatch riders"
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  style={{ width: '100%' }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--t2)', display: 'block', marginBottom: '6px' }}>
                  Amount (₦)
                </label>
                <input
                  type="number"
                  className="inp"
                  placeholder="e.g. 50000"
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  style={{ width: '100%' }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--t2)', display: 'block', marginBottom: '6px' }}>
                  Payment Method
                </label>
                <select
                  className="inp"
                  value={formMethod}
                  onChange={(e) => setFormMethod(e.target.value)}
                  style={{ width: '100%' }}
                >
                  <option value="Zenith Corporate Transfer">Zenith Corporate Transfer</option>
                  <option value="Access Bank OPEX">Access Bank OPEX</option>
                  <option value="Petty Cash">Petty Cash</option>
                  <option value="USD Virtual Card">USD Virtual Card (Meta Ads)</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-pri">
                  Save to Database
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
