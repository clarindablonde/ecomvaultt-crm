'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShoppingBag, ShieldCheck, Truck, Loader2, Sparkles } from 'lucide-react';

interface PublicProduct {
  id: string;
  sku: string;
  title: string;
  selling_price: number;
  description?: string;
  image_url?: string;
}

interface PublicCompany {
  company_name: string;
  currency_symbol: string;
  default_delivery_fee: number;
  invoice_accent_color: string;
  invoice_logo_url?: string;
  support_phone?: string;
}

export default function PublicOrderPage() {
  const [company, setCompany] = useState<PublicCompany>({
    company_name: 'Clarinda Blonde Ltd',
    currency_symbol: '₦',
    default_delivery_fee: 2500,
    invoice_accent_color: '#2563EB',
  });
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Lagos');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [customProductName, setCustomProductName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/web-orders')
      .then((res) => res.json())
      .then((data) => {
        if (data.company) setCompany(data.company);
        if (Array.isArray(data.products)) {
          setProducts(data.products);
          if (data.products.length > 0) setSelectedProductId(data.products[0].id);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingCatalog(false));
  }, []);

  const selectedProduct = products.find((p) => p.id === selectedProductId);
  const curr = company.currency_symbol || '₦';
  const subtotal = selectedProduct ? selectedProduct.selling_price * quantity : 0;
  const total = subtotal > 0 ? subtotal + Number(company.default_delivery_fee || 0) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch('/api/web-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: customerName.trim(),
          phone_number: phone.trim(),
          delivery_address: address.trim(),
          delivery_city: city.trim(),
          product_id: selectedProduct?.id || '',
          product_name: selectedProduct?.title || customProductName.trim() || 'Website Order',
          quantity,
          notes: notes.trim(),
          source: 'website_form',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit order.');
      setSubmitted(true);
    } catch (err: any) {
      setError(err.message || 'Submission failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const accent = company.invoice_accent_color || '#2563EB';

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 50%, #F1F5F9 100%)',
        padding: '28px 16px',
        display: 'grid',
        placeItems: 'center',
        color: '#0F172A',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '520px',
          background: '#FFFFFF',
          borderRadius: '18px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 20px 35px -10px rgba(15, 23, 42, 0.1)',
          padding: '28px 24px',
        }}
      >
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '22px' }}>
          {company.invoice_logo_url ? (
            <img
              src={company.invoice_logo_url}
              alt={company.company_name}
              style={{ maxHeight: '48px', margin: '0 auto 10px', objectFit: 'contain' }}
            />
          ) : (
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: accent,
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
                margin: '0 auto 12px',
              }}
            >
              <Sparkles size={22} />
            </div>
          )}
          <h1 style={{ fontSize: '21px', fontWeight: 800, margin: 0, color: '#0F172A' }}>
            {company.company_name}
          </h1>
          <p style={{ fontSize: '13px', color: '#64748B', marginTop: '4px' }}>
            Fast Express Order Form · Pay on Delivery Available
          </p>
        </div>

        {submitted ? (
          <div style={{ textAlign: 'center', padding: '24px 10px' }}>
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                background: '#ECFDF5',
                color: '#059669',
                display: 'grid',
                placeItems: 'center',
                margin: '0 auto 14px',
              }}
            >
              <CheckCircle2 size={30} />
            </div>
            <h2 style={{ fontSize: '19px', fontWeight: 800, color: '#0F172A' }}>
              Order Received!
            </h2>
            <p style={{ fontSize: '13.5px', color: '#475569', marginTop: '8px', lineHeight: 1.55 }}>
              Thank you, <b>{customerName}</b>! Our sales team will reach out to you on WhatsApp (<b>{phone}</b>) shortly to confirm your delivery.
            </p>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setCustomerName('');
                setPhone('');
                setAddress('');
                setNotes('');
                setQuantity(1);
              }}
              style={{
                marginTop: '20px',
                padding: '10px 20px',
                borderRadius: '10px',
                border: 'none',
                background: accent,
                color: '#fff',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Place Another Order
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {error && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: '#FFF1F2',
                  border: '1px solid #FECDD3',
                  color: '#E11D48',
                  fontSize: '12.5px',
                }}
              >
                {error}
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '5px' }}>
                Full Name *
              </label>
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Adaeze Okafor"
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '14px', color: '#0F172A', background: '#fff' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '5px' }}>
                WhatsApp / Phone Number *
              </label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. +234 803 000 0000"
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '14px', color: '#0F172A', background: '#fff' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '5px' }}>
                  Select Product *
                </label>
                {loadingCatalog ? (
                  <div style={{ padding: '10px', fontSize: '12.5px', color: '#64748B' }}>Loading products…</div>
                ) : products.length > 0 ? (
                  <select
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '13.5px', color: '#0F172A', background: '#fff' }}
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} — {curr}{p.selling_price.toLocaleString()}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    required
                    value={customProductName}
                    onChange={(e) => setCustomProductName(e.target.value)}
                    placeholder="Product name"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '14px', color: '#0F172A', background: '#fff' }}
                  />
                )}
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '5px' }}>
                  Qty *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '14px', color: '#0F172A', background: '#fff' }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '5px' }}>
                  Delivery Address *
                </label>
                <input
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, House No. & Landmark"
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '14px', color: '#0F172A', background: '#fff' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '5px' }}>
                  City / State *
                </label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Lagos"
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '14px', color: '#0F172A', background: '#fff' }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '5px' }}>
                Delivery Note (Optional)
              </label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferred delivery time or landmark"
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '14px', color: '#0F172A', background: '#fff' }}
              />
            </div>

            {total > 0 && (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '10px',
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div style={{ fontSize: '12px', color: '#475569' }}>
                  Subtotal: {curr}{subtotal.toLocaleString()} + Delivery: {curr}
                  {Number(company.default_delivery_fee || 0).toLocaleString()}
                </div>
                <div style={{ fontSize: '17px', fontWeight: 800, color: accent }}>
                  {curr}{total.toLocaleString()}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              style={{
                width: '100%',
                height: '46px',
                borderRadius: '10px',
                border: 'none',
                background: accent,
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '14.5px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                cursor: 'pointer',
              }}
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Submitting Order…
                </>
              ) : (
                <>
                  <ShoppingBag size={16} /> Complete Order Now
                </>
              )}
            </button>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', fontSize: '11.5px', color: '#64748B', marginTop: '4px' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Truck size={13} color="#059669" /> Express Delivery
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <ShieldCheck size={13} color={accent} /> Pay on Delivery
              </span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
