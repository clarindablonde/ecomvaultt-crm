'use client';

import React, { useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import {
  checkDuplicatePaymentRef,
  deleteOrderWithAudit,
  printOrderReceipt,
} from '@/lib/firebase/operations';
import { useAuth } from '@/context/AuthContext';
import { CompanySettings, Order, OrderStatus } from '@/types/database';
import {
  X,
  Printer,
  MessageSquare,
  Phone,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  Clock,
  Package,
} from 'lucide-react';

interface OrderDetailModalProps {
  order: Order | null;
  settings: CompanySettings;
  onClose: () => void;
  onUpdateStatus: (orderId: string, newStatus: OrderStatus) => Promise<void>;
}

export function OrderDetailModal({
  order,
  settings,
  onClose,
  onUpdateStatus,
}: OrderDetailModalProps) {
  const { profile } = useAuth();
  const [payAmount, setPayAmount] = useState('');
  const [payRef, setPayRef] = useState('');
  const [payMethod, setPayMethod] = useState('bank_transfer');
  const [savingPay, setSavingPay] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  if (!order) return null;

  const curr = settings.currency_symbol || '₦';
  const amountPaid = Number(order.amount_paid || 0);
  const balanceDue = Math.max(0, Number(order.total_amount || 0) - amountPaid);

  const cleanWaPhone = (order.customer?.phone_number || '').replace(/[^\d]/g, '');
  const waText = encodeURIComponent(
    `Hello ${order.customer?.full_name || ''}, regarding your order ${order.order_code} (${curr}${Number(order.total_amount).toLocaleString()}) with ${settings.company_name}.`
  );

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(payAmount) || 0;
    if (amt <= 0) return;

    setSavingPay(true);
    setError(null);
    try {
      if (payRef.trim()) {
        const dup = await checkDuplicatePaymentRef(payRef.trim());
        if (dup) {
          throw new Error(`Duplicate reference! "${payRef.trim()}" already exists on order ${dup}.`);
        }
      }

      const db = getFirebaseDb();
      const now = new Date().toISOString();
      const newPaid = amountPaid + amt;
      const newBalance = Math.max(0, Number(order.total_amount) - newPaid);
      const nextPayStatus = newBalance === 0 ? 'transferred_to_bank' : 'partial';

      const newPaymentEntry = {
        id: `pay-${Date.now()}`,
        amount: amt,
        method: payMethod,
        ...(payRef.trim() ? { reference: payRef.trim() } : {}),
        recorded_by: profile?.full_name || 'Staff',
        recorded_at: now,
      };

      const nextHistory = [
        ...(order.history || []),
        {
          action: 'payment_recorded',
          details: `Recorded payment of ${curr}${amt.toLocaleString()} via ${payMethod.replace(/_/g, ' ')}${payRef.trim() ? ` (Ref: ${payRef.trim()})` : ''}`,
          by: profile?.full_name || 'Staff',
          at: now,
        },
      ];

      await updateDoc(doc(db, 'orders', order.id), {
        amount_paid: newPaid,
        balance_due: newBalance,
        payment_status: nextPayStatus,
        ...(payRef.trim() ? { payment_reference: payRef.trim() } : {}),
        payments: [...(order.payments || []), newPaymentEntry],
        history: nextHistory,
        updated_at: now,
      });

      setPayAmount('');
      setPayRef('');
    } catch (err: any) {
      setError(err.message || 'Failed to record payment.');
    } finally {
      setSavingPay(false);
    }
  };

  const handleDeleteOrder = async () => {
    if (
      !confirm(
        `Delete order ${order.order_code}? It will be archived in deleted_orders and any reserved/deducted stock will be restored.`
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      await deleteOrderWithAudit(order, profile?.full_name || 'Staff');
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to delete order.');
      setDeleting(false);
    }
  };

  const statusButtons: Array<{ status: OrderStatus; label: string }> = [
    { status: 'confirmed', label: 'Confirmed' },
    { status: 'awaiting_dispatch', label: 'Awaiting Dispatch' },
    { status: 'out_for_delivery', label: 'Out for Delivery' },
    { status: 'delivered_paid', label: 'Delivered & Paid' },
    { status: 'transferred_to_bank', label: 'Verified in Bank' },
    { status: 'failed_cancelled', label: 'Cancel Order' },
  ];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(6px)',
        zIndex: 110,
        display: 'grid',
        placeItems: 'center',
        padding: '20px',
      }}
    >
      <div
        className="card modal-card"
        style={{
          width: '100%',
          maxWidth: '720px',
          maxHeight: '92vh',
          overflowY: 'auto',
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--r-lg)',
          boxShadow: 'var(--shadow-xl)',
        }}
      >
        {/* Top Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 className="mono" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--blue)' }}>
                {order.order_code}
              </h2>
              <span className="badge b-blue">{order.status.replace(/_/g, ' ')}</span>
              {order.possible_duplicate && (
                <span className="badge b-gold">
                  <AlertTriangle size={11} /> Possible Duplicate
                </span>
              )}
              {order.stock_deducted ? (
                <span className="badge b-green">
                  <Package size={11} /> Stock Deducted
                </span>
              ) : order.stock_reserved ? (
                <span className="badge b-purple">
                  <Package size={11} /> Stock Reserved
                </span>
              ) : null}
            </div>
            <p style={{ fontSize: '12px', color: 'var(--t3)', marginTop: '4px' }}>
              Created {new Date(order.created_at).toLocaleString()} · Hub: {order.warehouse?.name || 'Unassigned'}
            </p>
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Quick Actions Bar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '18px' }}>
          {cleanWaPhone && (
            <a
              href={`https://wa.me/${cleanWaPhone}?text=${waText}`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-sec btn-sm"
              style={{ gap: '6px' }}
            >
              <MessageSquare size={13} color="var(--green)" /> WhatsApp Customer
            </a>
          )}
          {order.customer?.phone_number && (
            <a
              href={`tel:${order.customer.phone_number}`}
              className="btn btn-sec btn-sm"
              style={{ gap: '6px' }}
            >
              <Phone size={13} color="var(--blue)" /> Call
            </a>
          )}
          <button
            className="btn btn-pri btn-sm"
            onClick={() => printOrderReceipt(order, settings)}
            style={{ gap: '6px' }}
          >
            <Printer size={13} /> Print Receipt / Invoice
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={handleDeleteOrder}
            disabled={deleting}
            style={{ marginLeft: 'auto', color: 'var(--red)', gap: '5px' }}
          >
            <Trash2 size={13} /> {deleting ? 'Deleting…' : 'Delete Order'}
          </button>
        </div>

        {error && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              background: 'rgba(244,63,94,.12)',
              border: '1px solid rgba(244,63,94,.3)',
              color: 'var(--red)',
              fontSize: '12px',
              marginBottom: '14px',
            }}
          >
            {error}
          </div>
        )}

        {/* Status Pipeline Buttons */}
        <div style={{ marginBottom: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--t3)', textTransform: 'uppercase', marginBottom: '8px' }}>
            Move Order Status
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {statusButtons.map((btn) => {
              const active = order.status === btn.status;
              return (
                <button
                  key={btn.status}
                  className={`btn btn-sm ${active ? 'btn-pri' : 'btn-sec'}`}
                  onClick={() => onUpdateStatus(order.id, btn.status)}
                  style={btn.status === 'failed_cancelled' && !active ? { color: 'var(--red)' } : undefined}
                >
                  {active && <CheckCircle2 size={12} />} {btn.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Customer & Delivery Info */}
        <div className="grid g2" style={{ gap: '12px', marginBottom: '18px' }}>
          <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: '11px', color: 'var(--t3)', textTransform: 'uppercase', fontWeight: 700, marginBottom: '6px' }}>
              Customer Details
            </div>
            <b style={{ fontSize: '14px', color: 'var(--t1)' }}>{order.customer?.full_name || 'Customer'}</b>
            <div style={{ fontSize: '12px', color: 'var(--t2)', marginTop: '3px' }}>
              {order.customer?.phone_number || '—'}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--t3)', marginTop: '3px' }}>
              {order.delivery_address || '—'}{order.delivery_city ? `, ${order.delivery_city}` : ''}
            </div>
          </div>

          <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: '11px', color: 'var(--t3)', textTransform: 'uppercase', fontWeight: 700, marginBottom: '6px' }}>
              Payment Summary
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', marginBottom: '4px' }}>
              <span style={{ color: 'var(--t3)' }}>Total Payable:</span>
              <b className="mono">{curr}{Number(order.total_amount).toLocaleString()}</b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', marginBottom: '4px' }}>
              <span style={{ color: 'var(--t3)' }}>Amount Paid:</span>
              <b className="mono" style={{ color: 'var(--green)' }}>{curr}{amountPaid.toLocaleString()}</b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
              <span style={{ color: 'var(--t3)' }}>Balance Due:</span>
              <b className="mono" style={{ color: balanceDue > 0 ? 'var(--gold)' : 'var(--green)' }}>
                {curr}{balanceDue.toLocaleString()}
              </b>
            </div>
          </div>
        </div>

        {/* Line Items Table */}
        {order.items && order.items.length > 0 && (
          <div className="tbl-wrap" style={{ marginBottom: '18px' }}>
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Unit Price</th>
                  <th>Line Total</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((it, i) => (
                  <tr key={i}>
                    <td>
                      <b>{it.product_title || 'Product'}</b>
                      {it.product_sku && <div className="mono" style={{ fontSize: '11px', color: 'var(--t3)' }}>{it.product_sku}</div>}
                    </td>
                    <td className="mono">{it.quantity}</td>
                    <td className="mono">{curr}{Number(it.unit_price).toLocaleString()}</td>
                    <td className="mono"><b>{curr}{Number(it.total_price).toLocaleString()}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Record Partial / Additional Payment */}
        {balanceDue > 0 && (
          <form
            onSubmit={handleRecordPayment}
            style={{
              padding: '12px 14px',
              borderRadius: '10px',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border)',
              marginBottom: '18px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px', fontSize: '12.5px', fontWeight: 700 }}>
              <DollarSign size={14} color="var(--green)" /> Record Payment
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.2fr auto', gap: '8px', alignItems: 'center' }}>
              <input
                className="inp mono"
                type="number"
                min="1"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder={`Amount (${balanceDue})`}
              />
              <select
                className="inp"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash</option>
                <option value="pos">POS</option>
                <option value="paystack">Paystack</option>
              </select>
              <input
                className="inp mono"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="Transaction Ref (optional)"
              />
              <button type="submit" className="btn btn-pri btn-sm" disabled={savingPay}>
                {savingPay ? '…' : 'Record'}
              </button>
            </div>
          </form>
        )}

        {/* Order History Log */}
        {order.history && order.history.length > 0 && (
          <div>
            <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--t3)', textTransform: 'uppercase', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Clock size={12} /> Order Activity Log
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {order.history.map((h, idx) => (
                <div
                  key={idx}
                  style={{
                    fontSize: '12px',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <span>
                    <b>{h.details || h.action}</b> {h.by ? `· by ${h.by}` : ''}
                  </span>
                  <span className="mono" style={{ fontSize: '11px', color: 'var(--t3)', whiteSpace: 'nowrap' }}>
                    {new Date(h.at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
