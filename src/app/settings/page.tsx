'use client';

import React, { useEffect, useState } from 'react';
import {
  Building2,
  MessageSquare,
  ShieldCheck,
  Save,
  CheckCircle2,
  Moon,
  Sun,
  Palette,
  FileText,
  Upload,
  Printer,
  AlertCircle,
  Package,
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import {
  CompanySettings,
  DEFAULT_COMPANY_SETTINGS,
  Order,
} from '@/types/database';
import {
  getCompanySettings,
  printOrderReceipt,
  saveCompanySettings,
} from '@/lib/firebase/operations';
import { compressImageToDataUrl } from '@/lib/image';

export default function SettingsPage() {
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_COMPANY_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    getCompanySettings()
      .then((data) => setSettings(data))
      .finally(() => setLoading(false));
  }, []);

  const updateField = <K extends keyof CompanySettings>(key: K, value: CompanySettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 480, 0.82);
      updateField('invoice_logo_url', dataUrl);
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to process logo image.' });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      await saveCompanySettings(settings);
      setStatusMsg({
        type: 'success',
        text: 'Settings saved to Cloud Firestore and active across the workspace!',
      });
      setTimeout(() => setStatusMsg(null), 4000);
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err.message || 'Could not save settings. Make sure you are signed in as Super Admin.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePrintSample = () => {
    const sampleOrder: Order = {
      id: 'sample',
      order_code: `${settings.order_prefix || 'CB-'}1042`,
      customer_id: 'sample-cust',
      warehouse_id: 'sample-wh',
      status: 'confirmed',
      payment_method: 'cod_transfer',
      payment_status: 'partial',
      subtotal: 86500,
      discount_amount: 5000,
      delivery_fee: Number(settings.default_delivery_fee) || 2500,
      total_amount: 86500 - 5000 + (Number(settings.default_delivery_fee) || 2500),
      amount_paid: 20000,
      balance_due: 86500 - 5000 + (Number(settings.default_delivery_fee) || 2500) - 20000,
      delivery_address: 'Plot 14 Admiralty Way, Lekki Phase 1',
      delivery_city: 'Lagos',
      delivery_time_window: '10:00 AM - 2:00 PM',
      created_at: new Date().toISOString(),
      customer: {
        id: 'sample-cust',
        full_name: 'Sample Customer',
        phone_number: '+234 803 000 0000',
        health_score: 90,
        tags: ['vip'],
        source_channel: 'whatsapp',
        lifetime_orders: 3,
        lifetime_spend: 250000,
      },
      warehouse: {
        id: 'sample-wh',
        name: 'Lagos Main Hub',
        code: 'LOS-01',
        state_city: 'Lagos',
        is_active: true,
      },
      items: [
        {
          product_id: 'p1',
          product_title: 'Skin Repair Set',
          product_sku: 'SKU-SRS-01',
          quantity: 1,
          unit_price: 48500,
          total_price: 48500,
        },
        {
          product_id: 'p2',
          product_title: 'Duchess White Luxury Cream',
          product_sku: 'SKU-DW-02',
          quantity: 1,
          unit_price: 38000,
          total_price: 38000,
        },
      ],
    };
    printOrderReceipt(sampleOrder, settings);
  };

  return (
    <section className="page on" id="page-settings">
      <div className="phead">
        <div>
          <div className="crumb">
            <b>SYSTEM</b> · Configuration & Invoice Customizer
          </div>
          <h1>Platform Settings & Integrations</h1>
          <p>
            Persistent Firestore company profile, order numbering, stock rules, invoice customizer, and theme preferences.
          </p>
        </div>
      </div>

      {statusMsg && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '12px',
            background:
              statusMsg.type === 'success'
                ? 'rgba(16, 185, 129, 0.12)'
                : 'rgba(244, 63, 94, 0.12)',
            border:
              statusMsg.type === 'success'
                ? '1px solid rgba(16, 185, 129, 0.35)'
                : '1px solid rgba(244, 63, 94, 0.35)',
            color: statusMsg.type === 'success' ? 'var(--green)' : 'var(--red)',
            fontSize: '13px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          {statusMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {loading ? (
        <div className="card" style={{ padding: '40px', textAlign: 'center', color: 'var(--t3)' }}>
          Loading persistent settings from Firestore…
        </div>
      ) : (
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Appearance & Dark Mode Selection */}
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <Palette size={18} color="var(--purple)" />
              <div>
                <h3 style={{ fontSize: '15px', margin: 0 }}>System Appearance & Theme</h3>
                <p style={{ color: 'var(--t3)', fontSize: '12px', margin: '2px 0 0' }}>
                  Toggle between the executive dark mode and clean light mode.
                </p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
              <div
                onClick={() => setTheme('dark')}
                style={{
                  padding: '16px',
                  borderRadius: '12px',
                  border: `2px solid ${theme === 'dark' ? 'var(--blue)' : 'var(--border)'}`,
                  background: theme === 'dark' ? 'var(--blue-dim)' : 'var(--card)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: '#07090E',
                    color: '#60A5FA',
                    display: 'grid',
                    placeItems: 'center',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                  }}
                >
                  <Moon size={18} />
                </div>
                <div style={{ flex: 1 }}>
                  <b style={{ fontSize: '13px', display: 'block', color: 'var(--t1)' }}>Dark Mode</b>
                  <span style={{ fontSize: '11.5px', color: 'var(--t3)' }}>Deep OLED surfaces & crisp contrast</span>
                </div>
                {theme === 'dark' && <CheckCircle2 size={16} color="var(--blue)" />}
              </div>

              <div
                onClick={() => setTheme('light')}
                style={{
                  padding: '16px',
                  borderRadius: '12px',
                  border: `2px solid ${theme === 'light' ? 'var(--blue)' : 'var(--border)'}`,
                  background: theme === 'light' ? 'var(--blue-dim)' : 'var(--card)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: '#F8FAFC',
                    color: '#2563EB',
                    display: 'grid',
                    placeItems: 'center',
                    border: '1px solid #E2E8F0',
                  }}
                >
                  <Sun size={18} />
                </div>
                <div style={{ flex: 1 }}>
                  <b style={{ fontSize: '13px', display: 'block', color: 'var(--t1)' }}>Light Mode</b>
                  <span style={{ fontSize: '11.5px', color: 'var(--t3)' }}>Bright corporate enterprise layout</span>
                </div>
                {theme === 'light' && <CheckCircle2 size={16} color="var(--blue)" />}
              </div>
            </div>
          </div>

          {/* Organization & Commerce Operations */}
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <Building2 size={18} color="var(--blue)" />
              <div>
                <h3 style={{ fontSize: '15px', margin: 0 }}>Organization Profile & Order Defaults</h3>
                <p style={{ color: 'var(--t3)', fontSize: '12px', margin: '2px 0 0' }}>
                  Controls company details printed on invoices, order code prefix, and default fees.
                </p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
              <div className="field">
                <label>Business / Company Name</label>
                <input
                  className="inp"
                  value={settings.company_name}
                  onChange={(e) => updateField('company_name', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Support Contact Email</label>
                <input
                  className="inp"
                  type="email"
                  value={settings.support_email}
                  onChange={(e) => updateField('support_email', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Support Phone / WhatsApp</label>
                <input
                  className="inp"
                  value={settings.support_phone}
                  onChange={(e) => updateField('support_phone', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Company / Invoice Address</label>
                <input
                  className="inp"
                  value={settings.company_address}
                  onChange={(e) => updateField('company_address', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Order Number Prefix</label>
                <input
                  className="inp mono"
                  value={settings.order_prefix}
                  onChange={(e) => updateField('order_prefix', e.target.value)}
                  placeholder="CB-"
                />
              </div>
              <div className="field">
                <label>Currency Symbol</label>
                <input
                  className="inp mono"
                  value={settings.currency_symbol}
                  onChange={(e) => updateField('currency_symbol', e.target.value)}
                  placeholder="₦"
                />
              </div>
              <div className="field">
                <label>Default Delivery Fee ({settings.currency_symbol})</label>
                <input
                  className="inp mono"
                  type="number"
                  min="0"
                  value={settings.default_delivery_fee}
                  onChange={(e) => updateField('default_delivery_fee', Number(e.target.value) || 0)}
                />
              </div>
              <div className="field">
                <label>Default Low-Stock Reorder Level</label>
                <input
                  className="inp mono"
                  type="number"
                  min="0"
                  value={settings.default_reorder_threshold}
                  onChange={(e) => updateField('default_reorder_threshold', Number(e.target.value) || 0)}
                />
              </div>
            </div>

            {/* Stock Rule Toggle */}
            <div
              style={{
                marginTop: '18px',
                padding: '14px 16px',
                borderRadius: '12px',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '16px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Package size={16} color="var(--gold)" />
                <div>
                  <b style={{ fontSize: '13px', color: 'var(--t1)' }}>Allow Stock to Go Below Zero</b>
                  <p style={{ fontSize: '11.5px', color: 'var(--t3)', margin: '2px 0 0' }}>
                    When disabled, orders and transfers are blocked if a warehouse or delivery agent doesn&apos;t have enough available units.
                  </p>
                </div>
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={settings.allow_negative_stock}
                  onChange={(e) => updateField('allow_negative_stock', e.target.checked)}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--t2)' }}>
                  {settings.allow_negative_stock ? 'Allowed' : 'Blocked'}
                </span>
              </label>
            </div>
          </div>

          {/* Invoice Customizer + Live Preview */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FileText size={18} color="var(--green)" />
                <div>
                  <h3 style={{ fontSize: '15px', margin: 0 }}>Invoice & Receipt Customizer</h3>
                  <p style={{ color: 'var(--t3)', fontSize: '12px', margin: '2px 0 0' }}>
                    Customize branding, bank transfer details, and footer notes printed on customer receipts.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sec btn-sm"
                onClick={handlePrintSample}
                style={{ gap: '6px' }}
              >
                <Printer size={14} />
                <span>Print Sample Receipt</span>
              </button>
            </div>

            <div className="grid g2" style={{ gap: '20px', alignItems: 'start' }}>
              {/* Left: Form controls */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: '12px' }}>
                  <div className="field">
                    <label>Invoice / Receipt Title</label>
                    <input
                      className="inp"
                      value={settings.invoice_title}
                      onChange={(e) => updateField('invoice_title', e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Accent Color</label>
                    <input
                      type="color"
                      value={settings.invoice_accent_color}
                      onChange={(e) => updateField('invoice_accent_color', e.target.value)}
                      style={{
                        width: '100%',
                        height: '40px',
                        padding: '4px',
                        borderRadius: '8px',
                        border: '1px solid var(--border2)',
                        background: 'var(--card)',
                        cursor: 'pointer',
                      }}
                    />
                  </div>
                </div>

                <div className="field">
                  <label>Company Logo (URL or Upload)</label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      className="inp"
                      placeholder="https://... or upload logo"
                      value={settings.invoice_logo_url || ''}
                      onChange={(e) => updateField('invoice_logo_url', e.target.value)}
                    />
                    <label
                      className="btn btn-sec"
                      style={{ cursor: 'pointer', whiteSpace: 'nowrap', gap: '6px' }}
                    >
                      <Upload size={13} />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="field">
                    <label>Bank Name</label>
                    <input
                      className="inp"
                      value={settings.invoice_bank_name}
                      onChange={(e) => updateField('invoice_bank_name', e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Account Number</label>
                    <input
                      className="inp mono"
                      value={settings.invoice_bank_account_number}
                      onChange={(e) => updateField('invoice_bank_account_number', e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <label>Account Name</label>
                  <input
                    className="inp"
                    value={settings.invoice_bank_account_name}
                    onChange={(e) => updateField('invoice_bank_account_name', e.target.value)}
                  />
                </div>

                <div className="field">
                  <label>Thank-You Footer Line</label>
                  <input
                    className="inp"
                    value={settings.invoice_footer_note}
                    onChange={(e) => updateField('invoice_footer_note', e.target.value)}
                  />
                </div>

                <div className="field">
                  <label>Return / Delivery Terms</label>
                  <textarea
                    className="inp"
                    rows={2}
                    value={settings.invoice_terms}
                    onChange={(e) => updateField('invoice_terms', e.target.value)}
                  />
                </div>
              </div>

              {/* Right: Live Mini Preview */}
              <div
                style={{
                  background: '#FFFFFF',
                  color: '#0F172A',
                  borderRadius: '12px',
                  border: '1px solid var(--border2)',
                  padding: '20px',
                  fontSize: '12px',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    borderBottom: `2px solid ${settings.invoice_accent_color}`,
                    paddingBottom: '12px',
                    marginBottom: '12px',
                    gap: '10px',
                  }}
                >
                  <div>
                    {settings.invoice_logo_url && (
                      <img
                        src={settings.invoice_logo_url}
                        alt="Invoice logo"
                        style={{ maxHeight: '34px', maxWidth: '120px', objectFit: 'contain', marginBottom: '4px' }}
                      />
                    )}
                    <div style={{ fontWeight: 800, fontSize: '13.5px' }}>{settings.company_name}</div>
                    <div style={{ color: '#64748B', fontSize: '10.5px' }}>{settings.company_address}</div>
                    <div style={{ color: '#64748B', fontSize: '10.5px' }}>{settings.support_phone}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 800, color: settings.invoice_accent_color, fontSize: '12px' }}>
                      {settings.invoice_title}
                    </div>
                    <div style={{ fontWeight: 700, marginTop: '4px' }}>#{settings.order_prefix}1042</div>
                    <div style={{ color: '#64748B', fontSize: '10.5px' }}>Live Preview</div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #E2E8F0' }}>
                  <span>Skin Repair Set × 1</span>
                  <b>{settings.currency_symbol}48,500</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #E2E8F0' }}>
                  <span>Delivery Fee</span>
                  <b>{settings.currency_symbol}{Number(settings.default_delivery_fee || 0).toLocaleString()}</b>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '8px 0',
                    fontWeight: 800,
                    fontSize: '13.5px',
                    color: settings.invoice_accent_color,
                  }}
                >
                  <span>Total</span>
                  <span>
                    {settings.currency_symbol}
                    {(48500 + Number(settings.default_delivery_fee || 0)).toLocaleString()}
                  </span>
                </div>

                {settings.invoice_bank_account_number && (
                  <div
                    style={{
                      marginTop: '10px',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      background: '#EFF6FF',
                      fontSize: '11px',
                    }}
                  >
                    <b>Pay to:</b> {settings.invoice_bank_name} · {settings.invoice_bank_account_name} ·{' '}
                    <b>{settings.invoice_bank_account_number}</b>
                  </div>
                )}

                <div style={{ marginTop: '12px', textAlign: 'center', color: '#64748B', fontSize: '10.5px' }}>
                  <div><b>{settings.invoice_footer_note}</b></div>
                  <div style={{ marginTop: '3px' }}>{settings.invoice_terms}</div>
                </div>
              </div>
            </div>
          </div>

          {/* WhatsApp & Omnichannel Webhook */}
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <MessageSquare size={18} color="var(--green)" />
              <div>
                <h3 style={{ fontSize: '15px', margin: 0 }}>WhatsApp Business Cloud API Webhook</h3>
                <p style={{ color: 'var(--t3)', fontSize: '12px', margin: '2px 0 0' }}>
                  Webhook endpoint to receive real-time inbound customer messages from WhatsApp.
                </p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
              <div className="field">
                <label>Webhook Verify Token</label>
                <input
                  className="inp mono"
                  value={settings.whatsapp_verify_token}
                  onChange={(e) => updateField('whatsapp_verify_token', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Default Business Phone Number</label>
                <input
                  className="inp mono"
                  value={settings.whatsapp_business_phone}
                  onChange={(e) => updateField('whatsapp_business_phone', e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Security Summary */}
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <ShieldCheck size={18} color="var(--purple)" />
              <h3 style={{ fontSize: '15px', margin: 0 }}>Security Policies & Governance</h3>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
              <div>
                <b style={{ color: 'var(--t1)' }}>Firestore Security Rules & Firebase Auth</b>
                <p style={{ color: 'var(--t3)', fontSize: '11.5px', margin: '2px 0 0' }}>
                  Protected by Firebase Authentication and role-based Firestore Security Rules.
                </p>
              </div>
              <span className="badge b-green">Active</span>
            </div>
          </div>

          <div>
            <button
              type="submit"
              className="btn btn-pri"
              disabled={saving}
              style={{ gap: '8px', padding: '12px 24px' }}
            >
              <Save size={15} />
              <span>{saving ? 'Saving to Firestore…' : 'Save Configuration Changes'}</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
