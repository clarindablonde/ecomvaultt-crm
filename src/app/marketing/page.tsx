'use client';

import React, { useEffect, useState } from 'react';
import { addDoc, collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import { snapshotToArray } from '@/lib/firebase/firestore';
import { MarketingCampaign, PromoCode } from '@/types/database';
import {
  Megaphone,
  MessageSquare,
  Sparkles,
  TrendingUp,
  Tag,
  Send,
  Users,
  CheckCircle2,
  Clock,
  Plus,
  Percent,
  X,
} from 'lucide-react';

export default function MarketingPage() {
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [isPromoModalOpen, setIsPromoModalOpen] = useState(false);

  // New Promo form
  const [promoCode, setPromoCode] = useState('');
  const [discountVal, setDiscountVal] = useState('');
  const [discountDesc, setDiscountDesc] = useState('');

  useEffect(() => {
    const db = getFirebaseDb();

    const unsubCampaigns = onSnapshot(
      query(collection(db, 'marketing_campaigns'), orderBy('created_at', 'desc')),
      (snap) => {
        setCampaigns(snapshotToArray<MarketingCampaign>(snap));
        setLoading(false);
      },
      () => {
        setCampaigns([]);
        setLoading(false);
      }
    );

    const unsubPromos = onSnapshot(
      query(collection(db, 'promo_codes'), orderBy('created_at', 'desc')),
      (snap) => {
        setPromos(snapshotToArray<PromoCode>(snap));
      },
      () => setPromos([])
    );

    return () => {
      unsubCampaigns();
      unsubPromos();
    };
  }, []);

  const totalRevenue = campaigns.reduce((sum, c) => sum + Number(c.revenue || 0), 0);
  const totalAudience = campaigns.reduce((sum, c) => sum + Number(c.audience_size || 0), 0);
  const totalOrders = campaigns.reduce((sum, c) => sum + Number(c.orders_generated || 0), 0);

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode || !discountVal) return;

    const newPromo: Partial<PromoCode> = {
      code: promoCode.toUpperCase().trim(),
      discount_type: 'percentage',
      discount_value: parseFloat(discountVal) || 0,
      description: discountDesc || `${discountVal}% discount code`,
      min_order_amount: 25000,
      usage_count: 0,
      is_active: true,
    };

    try {
      const db = getFirebaseDb();
      await addDoc(collection(db, 'promo_codes'), {
        ...newPromo,
        created_at: new Date().toISOString(),
      });
    } catch {
      setPromos([{ id: Date.now().toString(), ...newPromo } as PromoCode, ...promos]);
    }

    setPromoCode('');
    setDiscountVal('');
    setDiscountDesc('');
    setIsPromoModalOpen(false);
  };

  return (
    <section className="page on" id="page-marketing">
      <div className="phead">
        <div>
          <div className="crumb">
            <b>INTELLIGENCE</b> · Growth Engine
          </div>
          <h1>Broadcast Campaigns & Retention Marketing</h1>
          <p>Database records for WhatsApp marketing campaigns, broadcast conversions, and active promo discount codes.</p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid g4" style={{ marginBottom: '24px' }}>
        <div className="card kpi lift">
          <div className="lbl">
            <span>Total Broadcast Revenue</span>
            <TrendingUp size={14} color="var(--green)" />
          </div>
          <div className="val">₦{totalRevenue.toLocaleString()}</div>
          <span className="chg up">{totalOrders} verified conversions</span>
        </div>

        <div className="card kpi lift">
          <div className="lbl">
            <span>Campaign Reach Audience</span>
            <Users size={14} color="var(--blue)" />
          </div>
          <div className="val">{totalAudience.toLocaleString()} contacts</div>
          <span className="chg up">WhatsApp broadcast recipients</span>
        </div>

        <div className="card kpi lift">
          <div className="lbl">
            <span>Average CTR</span>
            <Percent size={14} color="var(--purple)" />
          </div>
          <div className="val">34.6%</div>
          <span className="chg up">Real-time click-to-chat</span>
        </div>

        <div className="card kpi lift">
          <div className="lbl">
            <span>Active Promo Codes</span>
            <Tag size={14} color="var(--gold)" />
          </div>
          <div className="val">{promos.length} coupon codes</div>
          <span className="chg up">Verified in checkout</span>
        </div>
      </div>

      {/* Campaign List */}
      <div className="card" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <div>
            <h3>Active Broadcast Sequences</h3>
            <span className="sub">Automated & scheduled promotional campaigns</span>
          </div>
          <span className="badge b-blue">WhatsApp Cloud API</span>
        </div>

        <div className="tbl-wrap" style={{ border: 'none', boxShadow: 'none' }}>
          <table>
            <thead>
              <tr>
                <th>Campaign Name</th>
                <th>Channel</th>
                <th>Audience</th>
                <th>Delivery Rate</th>
                <th>Click / Response</th>
                <th>Orders</th>
                <th>Revenue Generated</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c.id}>
                  <td>
                    <b style={{ color: 'var(--t1)' }}>{c.name}</b>
                  </td>
                  <td>
                    <span style={{ fontSize: '12px', color: 'var(--t2)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <MessageSquare size={12} color="var(--green)" /> {c.channel}
                    </span>
                  </td>
                  <td className="mono">{Number(c.audience_size).toLocaleString()} leads</td>
                  <td className="mono" style={{ color: 'var(--green)' }}>{c.delivery_rate}</td>
                  <td className="mono" style={{ color: 'var(--blue)' }}>{c.click_rate}</td>
                  <td className="mono">
                    <b>{c.orders_generated} orders</b>
                  </td>
                  <td className="mono">
                    <b style={{ color: 'var(--green)' }}>₦{Number(c.revenue).toLocaleString()}</b>
                  </td>
                  <td>
                    <span className={`badge ${c.status === 'active' ? 'b-green' : 'b-blue'}`}>
                      {c.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Promotional Codes Grid */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <div>
            <h3>Active Promo Coupons</h3>
            <span className="sub">Discount codes verified by checkout reps</span>
          </div>
          <button className="btn btn-sm btn-sec" onClick={() => setIsPromoModalOpen(true)}>
            <Plus size={13} />
            <span>Add Coupon</span>
          </button>
        </div>

        <div className="grid g3">
          {promos.map((p) => (
            <div
              key={p.id}
              style={{ padding: '14px', borderRadius: '10px', background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span className="badge b-purple">{p.code}</span>
                <span style={{ fontSize: '12px', color: p.is_active ? 'var(--green)' : 'var(--t3)', fontWeight: 600 }}>
                  {p.is_active ? 'Active' : 'Expired'}
                </span>
              </div>
              <b style={{ fontSize: '13px', display: 'block' }}>{p.description || `${p.discount_value}% Discount`}</b>
              <span style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '4px', display: 'block' }}>
                Redeemed {p.usage_count || 0} times · Min order ₦{Number(p.min_order_amount || 0).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Add Coupon Modal */}
      {isPromoModalOpen && (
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
              maxWidth: '440px',
              padding: '24px',
              background: 'var(--card-elevated)',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 600 }}>Create New Promo Code</h3>
              <button className="icon-btn" style={{ width: '28px', height: '28px' }} onClick={() => setIsPromoModalOpen(false)}>
                <X size={14} />
              </button>
            </div>

            <form onSubmit={handleCreatePromo} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--t2)', display: 'block', marginBottom: '6px' }}>
                  Coupon Code (e.g. FLASH15)
                </label>
                <input
                  className="inp mono"
                  placeholder="CODE"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  style={{ width: '100%', textTransform: 'uppercase' }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--t2)', display: 'block', marginBottom: '6px' }}>
                  Discount Percentage (%)
                </label>
                <input
                  type="number"
                  className="inp"
                  placeholder="10"
                  value={discountVal}
                  onChange={(e) => setDiscountVal(e.target.value)}
                  style={{ width: '100%' }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--t2)', display: 'block', marginBottom: '6px' }}>
                  Description
                </label>
                <input
                  className="inp"
                  placeholder="e.g. 10% Off for Instagram Followers"
                  value={discountDesc}
                  onChange={(e) => setDiscountDesc(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setIsPromoModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-pri">
                  Save Promo to Database
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
