'use client';

import React, { useState, useEffect } from 'react';
import { addDoc, collection, getDocs, limit, query, where } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import { snapshotToArray } from '@/lib/firebase/firestore';
import {
  checkDuplicatePaymentRef,
  checkPossibleDuplicateOrder,
  getCompanySettings,
  reserveOrderStock,
} from '@/lib/firebase/operations';
import { useAuth } from '@/context/AuthContext';
import {
  ChannelType,
  CompanySettings,
  DEFAULT_COMPANY_SETTINGS,
  OrderItem,
  PaymentMethod,
  Product,
  Warehouse,
} from '@/types/database';
import { Plus, Trash2, X } from 'lucide-react';

interface CreateOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOrderCreated: () => void;
}

interface DraftLine {
  product_id: string;
  quantity: number;
}

export function CreateOrderModal({ isOpen, onClose, onOrderCreated }: CreateOrderModalProps) {
  const { profile } = useAuth();
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('Lagos');
  const [channel, setChannel] = useState<ChannelType>('whatsapp');
  const [warehouseId, setWarehouseId] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([{ product_id: '', quantity: 1 }]);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [deliveryFee, setDeliveryFee] = useState(2500);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod_cash');
  const [amountPaid, setAmountPaid] = useState(0);
  const [paymentReference, setPaymentReference] = useState('');
  const [timeWindow, setTimeWindow] = useState('Morning (8:00 AM - 12:00 PM)');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_COMPANY_SETTINGS);

  useEffect(() => {
    async function loadFormData() {
      const db = getFirebaseDb();
      const [prodSnap, whSnap, cfg] = await Promise.all([
        getDocs(collection(db, 'products')),
        getDocs(collection(db, 'warehouses')),
        getCompanySettings(),
      ]);

      const activeProds = snapshotToArray<Product>(prodSnap).filter((p) => !p.is_deleted);
      const activeWhs = snapshotToArray<Warehouse>(whSnap).filter((w) => w.is_active !== false);

      setProducts(activeProds);
      setWarehouses(activeWhs);
      setSettings(cfg);
      setDeliveryFee(Number(cfg.default_delivery_fee) || 2500);

      if (activeProds.length > 0) {
        setLines([{ product_id: activeProds[0].id, quantity: 1 }]);
      }
      if (activeWhs.length > 0) {
        setWarehouseId(activeWhs[0].id);
        if ((activeWhs[0].delivery_fee_per_order ?? 0) > 0) {
          setDeliveryFee(Number(activeWhs[0].delivery_fee_per_order));
        }
      }
    }

    if (isOpen) {
      setErrorMsg(null);
      setAmountPaid(0);
      setPaymentReference('');
      setDiscountAmount(0);
      setNotes('');
      loadFormData();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const curr = settings.currency_symbol || '₦';

  const resolvedItems: OrderItem[] = lines
    .map((line) => {
      const prod = products.find((p) => p.id === line.product_id);
      if (!prod || line.quantity <= 0) return null;
      const unitPrice = Number(prod.selling_price) || 0;
      return {
        product_id: prod.id,
        product_title: prod.title,
        product_sku: prod.sku,
        quantity: line.quantity,
        unit_price: unitPrice,
        total_price: unitPrice * line.quantity,
      } as OrderItem;
    })
    .filter((x): x is OrderItem => x !== null);

  const subtotal = resolvedItems.reduce((sum, item) => sum + item.total_price, 0);
  const totalAmount = Math.max(0, subtotal - Number(discountAmount || 0) + Number(deliveryFee || 0));
  const balanceDue = Math.max(0, totalAmount - Number(amountPaid || 0));

  const addLine = () => {
    setLines((prev) => [...prev, { product_id: products[0]?.id || '', quantity: 1 }]);
  };

  const removeLine = (index: number) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  const updateLine = (index: number, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  };

  const handleWarehouseChange = (nextWhId: string) => {
    setWarehouseId(nextWhId);
    const wh = warehouses.find((w) => w.id === nextWhId);
    if (wh && (wh.delivery_fee_per_order ?? 0) > 0) {
      setDeliveryFee(Number(wh.delivery_fee_per_order));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    try {
      if (resolvedItems.length === 0) {
        throw new Error('Add at least one valid product to the order.');
      }

      // Guard against duplicate Transaction ID / Payment Reference
      if (paymentReference.trim()) {
        const existingCode = await checkDuplicatePaymentRef(paymentReference.trim());
        if (existingCode) {
          throw new Error(
            `Duplicate payment reference! "${paymentReference.trim()}" was already recorded on order ${existingCode}.`
          );
        }
      }

      // Reserve stock at selected warehouse / agent (respects allow_negative_stock)
      if (warehouseId) {
        await reserveOrderStock(warehouseId, resolvedItems, settings.allow_negative_stock);
      }

      const db = getFirebaseDb();
      const now = new Date().toISOString();

      // 1. Create or retrieve customer by phone number
      let customerId: string;
      const cleanPhone = phone.trim();

      const existingSnap = await getDocs(
        query(collection(db, 'customers'), where('phone_number', '==', cleanPhone), limit(1))
      );

      if (!existingSnap.empty) {
        customerId = existingSnap.docs[0].id;
      } else {
        const newCustRef = await addDoc(collection(db, 'customers'), {
          full_name: customerName.trim(),
          phone_number: cleanPhone,
          delivery_address: deliveryAddress.trim(),
          city: deliveryCity,
          state: deliveryCity,
          source_channel: channel,
          health_score: 85,
          tags: ['new_customer', 'ready_to_buy'],
          lifetime_orders: 0,
          lifetime_spend: 0,
          created_at: now,
          updated_at: now,
        });
        customerId = newCustRef.id;
      }

      // 2. Check possible duplicate order within 48 hours
      const possibleDuplicate = await checkPossibleDuplicateOrder(customerId, totalAmount);

      // 3. Generate Order Code with persistent prefix
      const prefix = settings.order_prefix || 'CB-';
      const orderCode = `${prefix}${Math.floor(1000 + Math.random() * 9000)}`;

      const paidNum = Math.max(0, Number(amountPaid) || 0);
      const paymentStatus =
        paidNum >= totalAmount && totalAmount > 0
          ? 'transferred_to_bank'
          : paidNum > 0
          ? 'partial'
          : 'pending';

      const payments =
        paidNum > 0
          ? [
              {
                id: `pay-${Date.now()}`,
                amount: paidNum,
                method: paymentMethod,
                reference: paymentReference.trim() || undefined,
                recorded_by: profile?.full_name || 'Staff',
                recorded_at: now,
                note: 'Upfront payment recorded at order creation',
              },
            ]
          : [];

      const history = [
        {
          action: 'order_created',
          details: `Order ${orderCode} created (${resolvedItems.length} item${resolvedItems.length > 1 ? 's' : ''})`,
          by: profile?.full_name || 'Staff',
          at: now,
        },
        ...(paidNum > 0
          ? [
              {
                action: 'payment_recorded',
                details: `Upfront payment of ${curr}${paidNum.toLocaleString()} recorded${paymentReference.trim() ? ` (Ref: ${paymentReference.trim()})` : ''}`,
                by: profile?.full_name || 'Staff',
                at: now,
              },
            ]
          : []),
      ];

      // 4. Create the Order
      const newOrderRef = await addDoc(collection(db, 'orders'), {
        order_code: orderCode,
        customer_id: customerId,
        assigned_rep_id: profile?.id || '',
        assigned_rep_name: profile?.full_name || 'Staff',
        warehouse_id: warehouseId || '',
        status: 'awaiting_dispatch',
        payment_method: paymentMethod,
        payment_status: paymentStatus,
        source_channel: channel,
        subtotal,
        discount_amount: Number(discountAmount) || 0,
        delivery_fee: Number(deliveryFee) || 0,
        total_amount: totalAmount,
        amount_paid: paidNum,
        balance_due: balanceDue,
        payment_reference: paymentReference.trim() || '',
        payments,
        items: resolvedItems,
        history,
        stock_reserved: Boolean(warehouseId),
        stock_deducted: false,
        possible_duplicate: possibleDuplicate,
        delivery_address: deliveryAddress.trim(),
        delivery_city: deliveryCity,
        delivery_state: deliveryCity,
        delivery_time_window: timeWindow,
        notes: notes.trim(),
        created_at: now,
        updated_at: now,
      });

      // 5. Also write normalized `order_items` records for reporting
      await Promise.all(
        resolvedItems.map((it) =>
          addDoc(collection(db, 'order_items'), {
            ...it,
            order_id: newOrderRef.id,
            created_at: now,
          })
        )
      );

      // Reset customer fields
      setCustomerName('');
      setPhone('');
      setDeliveryAddress('');
      onOrderCreated();
      onClose();
    } catch (err: any) {
      console.error('Error creating order:', err);
      setErrorMsg(err.message || 'Failed to create order. Please check inputs.');
    } finally {
      setLoading(false);
    }
  };

  return (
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
        style={{
          width: '100%',
          maxWidth: '640px',
          maxHeight: '92vh',
          overflowY: 'auto',
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--r-lg)',
          boxShadow: 'var(--shadow-xl)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: 800 }}>＋ Create New Order</h2>
            <p style={{ color: 'var(--t3)', fontSize: '12px' }}>
              Multi-item order entry with automatic stock reservation & duplicate payment protection
            </p>
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {errorMsg && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '10px',
              background: 'rgba(239,68,68,.12)',
              border: '1px solid rgba(239,68,68,.3)',
              color: 'var(--red)',
              fontSize: '12px',
              marginBottom: '14px',
            }}
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Customer Details */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="field">
              <label>Customer Full Name</label>
              <input
                className="inp"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Adaeze Okafor"
              />
            </div>
            <div className="field">
              <label>WhatsApp / Phone Number</label>
              <input
                className="inp"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+234 803 452 1187"
              />
            </div>
          </div>

          {/* Source & Fulfillment Location */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="field">
              <label>Order Source</label>
              <select
                className="inp"
                value={channel}
                onChange={(e) => setChannel(e.target.value as ChannelType)}
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="tiktok">TikTok</option>
                <option value="website_form">Website Form</option>
                <option value="phone">Phone Call</option>
                <option value="walk_in">Walk-in</option>
                <option value="referral">Referral</option>
              </select>
            </div>
            <div className="field">
              <label>Fulfillment Warehouse / Delivery Agent</label>
              <select
                className="inp"
                value={warehouseId}
                onChange={(e) => handleWarehouseChange(e.target.value)}
              >
                {warehouses.length === 0 ? (
                  <option value="">No warehouse/agent configured yet</option>
                ) : (
                  warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.location_type === 'delivery_agent' ? 'Agent' : 'Warehouse'})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Delivery Address & City */}
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px' }}>
            <div className="field">
              <label>Delivery Address</label>
              <input
                className="inp"
                required
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Plot 14 Admiralty Way, Lekki Phase 1"
              />
            </div>
            <div className="field">
              <label>City / State</label>
              <input
                className="inp"
                value={deliveryCity}
                onChange={(e) => setDeliveryCity(e.target.value)}
                placeholder="Lagos"
              />
            </div>
          </div>

          {/* Multi-Item Product Lines */}
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '10px',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <b style={{ fontSize: '12.5px', color: 'var(--t1)' }}>Order Line Items ({lines.length})</b>
              <button
                type="button"
                className="btn btn-sec btn-sm"
                onClick={addLine}
                disabled={products.length === 0}
              >
                <Plus size={12} /> Add Product
              </button>
            </div>

            {products.length === 0 ? (
              <div style={{ fontSize: '12px', color: 'var(--gold)' }}>
                No products found. Add products under the <b>Products</b> module first.
              </div>
            ) : (
              lines.map((line, idx) => (
                <div
                  key={idx}
                  style={{ display: 'grid', gridTemplateColumns: '1fr 80px 34px', gap: '8px', alignItems: 'center' }}
                >
                  <select
                    className="inp"
                    value={line.product_id}
                    onChange={(e) => updateLine(idx, { product_id: e.target.value })}
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} — {curr}
                        {Number(p.selling_price).toLocaleString()}
                      </option>
                    ))}
                  </select>
                  <input
                    className="inp mono"
                    type="number"
                    min="1"
                    value={line.quantity}
                    onChange={(e) => updateLine(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => removeLine(idx)}
                    disabled={lines.length === 1}
                    title="Remove item"
                  >
                    <Trash2 size={14} color="var(--red)" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Discount, Delivery Fee, Payment Method */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
            <div className="field">
              <label>Discount ({curr})</label>
              <input
                className="inp mono"
                type="number"
                min="0"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div className="field">
              <label>Delivery Fee ({curr})</label>
              <input
                className="inp mono"
                type="number"
                min="0"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div className="field">
              <label>Payment Terms</label>
              <select
                className="inp"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              >
                <option value="cod_cash">Pay on Delivery (Cash)</option>
                <option value="cod_transfer">Transfer on Delivery</option>
                <option value="prepaid_bank_transfer">Prepaid Bank Transfer</option>
                <option value="prepaid_paystack">Paystack (Online)</option>
                <option value="pos">POS / Card</option>
              </select>
            </div>
          </div>

          {/* Upfront Payment & Duplicate Reference Guard */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label>Upfront Amount Paid ({curr})</label>
                <button
                  type="button"
                  onClick={() => setAmountPaid(totalAmount)}
                  style={{ fontSize: '11px', color: 'var(--blue)', fontWeight: 600 }}
                >
                  Paid in full
                </button>
              </div>
              <input
                className="inp mono"
                type="number"
                min="0"
                value={amountPaid}
                onChange={(e) => setAmountPaid(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div className="field">
              <label>Transaction / Payment Ref (Duplicate Guard)</label>
              <input
                className="inp mono"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="Optional bank session / Paystack ref"
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="field">
              <label>Preferred Delivery Window</label>
              <input
                className="inp"
                value={timeWindow}
                onChange={(e) => setTimeWindow(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Order Notes (Optional)</label>
              <input
                className="inp"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Landmark or special instruction"
              />
            </div>
          </div>

          {/* Summary Banner */}
          <div
            style={{
              padding: '12px 16px',
              borderRadius: '12px',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <span style={{ fontSize: '11px', color: 'var(--t3)', textTransform: 'uppercase' }}>
                Total Payable {amountPaid > 0 ? `· Balance Due: ${curr}${balanceDue.toLocaleString()}` : ''}
              </span>
              <div style={{ fontSize: '19px', fontWeight: 800, fontFamily: 'var(--mono)', color: 'var(--green)' }}>
                {curr}
                {totalAmount.toLocaleString()}
              </div>
            </div>
            <span className="badge b-gold">Awaiting Dispatch</span>
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onClose}
              style={{ flex: 1, justifyContent: 'center' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-pri"
              disabled={loading || products.length === 0}
              style={{ flex: 2, justifyContent: 'center' }}
            >
              {loading ? 'Reserving Stock & Saving…' : 'Confirm Order & Reserve Stock →'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
