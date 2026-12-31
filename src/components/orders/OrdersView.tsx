'use client';

import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import {
  enrichOrders,
  snapshotToArray,
  syncCustomerMetricsOnOrderDelivered,
  toLookupMap,
} from '@/lib/firebase/firestore';
import {
  getCompanySettings,
  printOrderReceipt,
  reserveOrderStock,
  syncOrderStockOnStatusChange,
} from '@/lib/firebase/operations';
import {
  CompanySettings,
  Customer,
  DEFAULT_COMPANY_SETTINGS,
  Order,
  OrderStatus,
  Warehouse,
  WebOrderSubmission,
} from '@/types/database';
import { CreateOrderModal } from './CreateOrderModal';
import { OrderDetailModal } from './OrderDetailModal';
import { useAuth } from '@/context/AuthContext';
import {
  ShoppingBag,
  Plus,
  LayoutGrid,
  List,
  Filter,
  CheckCircle2,
  Truck,
  Clock,
  ArrowRight,
  AlertCircle,
  MapPin,
  Phone,
  Search,
  Eye,
  Printer,
  AlertTriangle,
  Globe,
  Copy,
  Check,
} from 'lucide-react';

export function OrdersView() {
  const { profile } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [webOrders, setWebOrders] = useState<WebOrderSubmission[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_COMPANY_SETTINGS);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'all' | 'kanban' | 'web_inbox'>('kanban');
  const [copiedLink, setCopiedLink] = useState(false);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [filterCity, setFilterCity] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fetchOrders = async () => {
    // Kept as a no-op callback for CreateOrderModal since onSnapshot updates live
  };

  useEffect(() => {
    getCompanySettings().then(setSettings);

    const db = getFirebaseDb();
    let latestOrders: Order[] = [];
    let latestCustomers: Customer[] = [];
    let latestWarehouses: Warehouse[] = [];

    const syncJoined = () => {
      setOrders(enrichOrders(latestOrders, toLookupMap(latestCustomers), toLookupMap(latestWarehouses)));
    };

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('created_at', 'desc')),
      (snap) => {
        latestOrders = snapshotToArray<Order>(snap);
        syncJoined();
        setLoading(false);
      },
      (err) => {
        console.error('Error loading orders:', err);
        setLoading(false);
      }
    );

    const unsubCustomers = onSnapshot(
      collection(db, 'customers'),
      (snap) => {
        latestCustomers = snapshotToArray<Customer>(snap);
        syncJoined();
      },
      (err) => console.error('Error loading customers for orders:', err)
    );

    const unsubWarehouses = onSnapshot(
      collection(db, 'warehouses'),
      (snap) => {
        latestWarehouses = snapshotToArray<Warehouse>(snap);
        setWarehouses(latestWarehouses);
        syncJoined();
      },
      (err) => console.error('Error loading warehouses for orders:', err)
    );

    const unsubWebOrders = onSnapshot(
      query(collection(db, 'web_orders'), orderBy('created_at', 'desc')),
      (snap) => setWebOrders(snapshotToArray<WebOrderSubmission>(snap)),
      (err) => console.error('Error loading web orders:', err)
    );

    return () => {
      unsubOrders();
      unsubCustomers();
      unsubWarehouses();
      unsubWebOrders();
    };
  }, []);

  const updateOrderStatus = async (orderId: string, newStatus: OrderStatus) => {
    const existingOrder = orders.find((o) => o.id === orderId);

    const isDelivered = newStatus === 'delivered_paid' || newStatus === 'transferred_to_bank';
    const isCancelled = newStatus === 'failed_cancelled';

    // Optimistic UI update (including stock badge flags)
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: newStatus,
              ...(isDelivered ? { stock_reserved: false, stock_deducted: true } : {}),
              ...(isCancelled ? { stock_reserved: false, stock_deducted: false } : {}),
            }
          : o
      )
    );

    try {
      const db = getFirebaseDb();
      const now = new Date().toISOString();

      let stockFlags: { stock_reserved?: boolean; stock_deducted?: boolean } = {};
      if (existingOrder) {
        stockFlags = await syncOrderStockOnStatusChange(existingOrder, newStatus);
      }

      const nextHistory = [
        ...(existingOrder?.history || []),
        {
          action: 'status_changed',
          details: `Status moved to ${newStatus.replace(/_/g, ' ')}`,
          by: profile?.full_name || 'Staff',
          at: now,
        },
      ];

      await updateDoc(doc(db, 'orders', orderId), {
        status: newStatus,
        ...stockFlags,
        history: nextHistory,
        updated_at: now,
      });

      if (existingOrder) {
        await syncCustomerMetricsOnOrderDelivered(existingOrder, existingOrder.status, newStatus);
      }
    } catch (err) {
      console.error('Update error:', err);
    }
  };

  const selectedOrder = selectedOrderId ? orders.find((o) => o.id === selectedOrderId) || null : null;
  const pendingWebOrders = webOrders.filter((w) => w.status === 'pending_review');

  const handleCopyOrderFormLink = () => {
    const link = `${window.location.origin}/order`;
    navigator.clipboard?.writeText(link);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleConvertWebOrder = async (wo: WebOrderSubmission) => {
    setConvertingId(wo.id);
    try {
      const db = getFirebaseDb();
      const now = new Date().toISOString();
      const cleanPhone = wo.phone_number.trim();

      let customerId: string;
      const existingSnap = await getDocs(
        query(collection(db, 'customers'), where('phone_number', '==', cleanPhone), limit(1))
      );

      if (!existingSnap.empty) {
        customerId = existingSnap.docs[0].id;
      } else {
        const custRef = await addDoc(collection(db, 'customers'), {
          full_name: wo.customer_name,
          phone_number: cleanPhone,
          delivery_address: wo.delivery_address,
          city: wo.delivery_city,
          state: wo.delivery_state || wo.delivery_city,
          source_channel: 'website_form',
          health_score: 85,
          tags: ['new_customer', 'website_lead'],
          lifetime_orders: 0,
          lifetime_spend: 0,
          created_at: now,
          updated_at: now,
        });
        customerId = custRef.id;
      }

      const defaultWhId = warehouses[0]?.id || '';
      const subtotal = Number(wo.total_amount) || (Number(wo.unit_price) || 0) * (wo.quantity || 1);
      const deliveryFee = Number(settings.default_delivery_fee) || 0;
      const totalAmount = subtotal + deliveryFee;
      const orderCode = `${settings.order_prefix || 'CB-'}${Math.floor(1000 + Math.random() * 9000)}`;

      const items = [
        {
          product_id: wo.product_id || '',
          product_title: wo.product_name,
          quantity: wo.quantity || 1,
          unit_price: Number(wo.unit_price) || 0,
          total_price: subtotal,
        },
      ];

      if (defaultWhId && wo.product_id) {
        await reserveOrderStock(defaultWhId, items, settings.allow_negative_stock);
      }

      const orderRef = await addDoc(collection(db, 'orders'), {
        order_code: orderCode,
        customer_id: customerId,
        assigned_rep_id: profile?.id || '',
        assigned_rep_name: profile?.full_name || 'Staff',
        warehouse_id: defaultWhId,
        status: 'awaiting_dispatch',
        payment_method: 'cod_cash',
        payment_status: 'pending',
        source_channel: 'website_form',
        subtotal,
        discount_amount: 0,
        delivery_fee: deliveryFee,
        total_amount: totalAmount,
        amount_paid: 0,
        balance_due: totalAmount,
        items,
        stock_reserved: Boolean(defaultWhId && wo.product_id),
        stock_deducted: false,
        delivery_address: wo.delivery_address,
        delivery_city: wo.delivery_city,
        delivery_state: wo.delivery_state || wo.delivery_city,
        notes: wo.notes || '',
        history: [
          {
            action: 'web_order_converted',
            details: `Imported from Website Order Form by ${profile?.full_name || 'Staff'}`,
            by: profile?.full_name || 'Staff',
            at: now,
          },
        ],
        created_at: now,
        updated_at: now,
      });

      await updateDoc(doc(db, 'web_orders', wo.id), {
        status: 'converted',
        converted_order_id: orderRef.id,
        converted_order_code: orderCode,
      });
    } catch (err: any) {
      alert(err.message || 'Could not convert web order.');
    } finally {
      setConvertingId(null);
    }
  };

  const handleDismissWebOrder = async (woId: string) => {
    const db = getFirebaseDb();
    await updateDoc(doc(db, 'web_orders', woId), { status: 'dismissed' });
  };

  const filteredOrders = orders.filter((o) => {
    const matchesCity =
      filterCity === 'all' || o.delivery_city?.toLowerCase().includes(filterCity.toLowerCase());
    const matchesSearch =
      searchQuery === '' ||
      o.order_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.customer?.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.customer?.phone_number?.includes(searchQuery);

    return matchesCity && matchesSearch;
  });

  const awaitingDispatch = filteredOrders.filter((o) => o.status === 'awaiting_dispatch');
  const outForDelivery = filteredOrders.filter((o) => o.status === 'out_for_delivery');
  const delivered = filteredOrders.filter(
    (o) => o.status === 'delivered_paid' || o.status === 'transferred_to_bank'
  );
  const failed = filteredOrders.filter(
    (o) => o.status === 'failed_unreachable' || o.status === 'failed_cancelled'
  );

  return (
    <section className="page on" id="page-orders">
      {/* Header */}
      <div className="phead">
        <div>
          <div className="crumb">
            <b>Commerce Operations</b> · Order Pipeline
          </div>
          <h1>Orders & Dispatch Logistics</h1>
          <p>Real-time order statuses, rider dispatch assignments, and COD cash tracking</p>
        </div>

        <div className="sp">
          <div className="tabs">
            <button
              className={activeTab === 'kanban' ? 'on' : ''}
              onClick={() => setActiveTab('kanban')}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <LayoutGrid size={13} />
              <span>Kanban</span>
            </button>
            <button
              className={activeTab === 'all' ? 'on' : ''}
              onClick={() => setActiveTab('all')}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <List size={13} />
              <span>Table</span>
            </button>
            <button
              className={activeTab === 'web_inbox' ? 'on' : ''}
              onClick={() => setActiveTab('web_inbox')}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Globe size={13} />
              <span>Web Form Inbox ({pendingWebOrders.length})</span>
            </button>
          </div>
          <button className="btn btn-sec" onClick={handleCopyOrderFormLink} title="Copy public /order form URL">
            {copiedLink ? <Check size={14} color="var(--green)" /> : <Copy size={14} />}
            <span>{copiedLink ? 'Form Link Copied' : 'Order Form Link'}</span>
          </button>
          <button className="btn btn-pri" onClick={() => setIsModalOpen(true)}>
            <Plus size={15} />
            <span>Create Order</span>
          </button>
        </div>
      </div>

      {/* KPI Highlights */}
      <div className="grid g4" style={{ marginBottom: '20px' }}>
        <div className="card kpi lift">
          <div className="lbl">
            <span>Total Orders</span>
            <ShoppingBag size={14} color="var(--blue)" />
          </div>
          <div className="val">{orders.length}</div>
          <span className="chg up">Live from Firestore</span>
        </div>

        <div className="card kpi lift">
          <div className="lbl">
            <span>Awaiting Dispatch</span>
            <Clock size={14} color="var(--blue)" />
          </div>
          <div className="val">{awaitingDispatch.length}</div>
          <span className="chg">Pending rider pickup</span>
        </div>

        <div className="card kpi gold lift">
          <div className="lbl">
            <span>Out for Delivery</span>
            <Truck size={14} color="var(--gold)" />
          </div>
          <div className="val">{outForDelivery.length}</div>
          <span className="chg">COD cash in transit</span>
        </div>

        <div className="card kpi green lift">
          <div className="lbl">
            <span>Delivered & Paid</span>
            <CheckCircle2 size={14} color="var(--green)" />
          </div>
          <div className="val">{delivered.length}</div>
          <span className="chg up">Revenue realized</span>
        </div>
      </div>

      {/* Search & City Filter Bar */}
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
            <Filter size={13} /> Hub:
          </span>
          <button
            className={`btn btn-sm ${filterCity === 'all' ? 'btn-pri' : 'btn-ghost'}`}
            onClick={() => setFilterCity('all')}
          >
            All Cities ({orders.length})
          </button>
          <button
            className={`btn btn-sm ${filterCity === 'lagos' ? 'btn-pri' : 'btn-ghost'}`}
            onClick={() => setFilterCity('lagos')}
          >
            Lagos
          </button>
          <button
            className={`btn btn-sm ${filterCity === 'abuja' ? 'btn-pri' : 'btn-ghost'}`}
            onClick={() => setFilterCity('abuja')}
          >
            Abuja
          </button>
          <button
            className={`btn btn-sm ${filterCity === 'port harcourt' ? 'btn-pri' : 'btn-ghost'}`}
            onClick={() => setFilterCity('port harcourt')}
          >
            Port Harcourt
          </button>
        </div>

        <div className="filter-search-box" style={{ position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--t3)' }} />
          <input
            className="inp"
            placeholder="Search code, customer, phone…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '32px', height: '34px', fontSize: '12.5px', borderRadius: '8px', width: '100%' }}
          />
        </div>
      </div>

      {/* Kanban View */}
      {activeTab === 'kanban' && (
        <div className="kanban-board">
          {/* Column 1: Awaiting Dispatch */}
          <div className="kanban-col" style={{ background: 'var(--bg2)', borderRadius: '16px', padding: '16px', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '14px', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={15} color="var(--blue)" />
                <b style={{ fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--t1)' }}>
                  Awaiting Dispatch
                </b>
              </div>
              <span className="badge b-blue">{awaitingDispatch.length}</span>
            </div>

            {awaitingDispatch.length === 0 ? (
              <div style={{ color: 'var(--t3)', fontSize: '12px', textAlign: 'center', padding: '28px 0' }}>
                No pending orders
              </div>
            ) : (
              awaitingDispatch.map((o) => (
                <div key={o.id} className="card" style={{ marginBottom: '12px', padding: '14px', background: 'var(--card)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => setSelectedOrderId(o.id)}
                      className="mono"
                      style={{ color: 'var(--blue)', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    >
                      <span>{o.order_code}</span>
                      {o.possible_duplicate && <AlertTriangle size={12} color="var(--gold)" />}
                    </button>
                    <span className="mono" style={{ fontWeight: 700, fontSize: '14px' }}>₦{Number(o.total_amount).toLocaleString()}</span>
                  </div>

                  <div style={{ marginTop: '10px', fontSize: '12.5px' }}>
                    <b style={{ color: 'var(--t1)' }}>{o.customer?.full_name || 'Customer'}</b>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--t3)', fontSize: '11px', marginTop: '3px' }}>
                      <Phone size={11} />
                      <span>{o.customer?.phone_number || '—'}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--t2)', fontSize: '11.5px', marginTop: '4px' }}>
                      <MapPin size={11} color="var(--t3)" />
                      <span>{o.delivery_city} · {o.delivery_address}</span>
                    </div>
                  </div>

                  <div style={{ marginTop: '12px' }}>
                    <button
                      className="btn btn-sm btn-pri"
                      style={{ width: '100%', justifyContent: 'center', fontSize: '11.5px', gap: '6px' }}
                      onClick={() => updateOrderStatus(o.id, 'out_for_delivery')}
                    >
                      <span>Assign Dispatch Rider</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Column 2: Out for Delivery */}
          <div className="kanban-col" style={{ background: 'var(--bg2)', borderRadius: '16px', padding: '16px', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '14px', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Truck size={15} color="var(--gold)" />
                <b style={{ fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--t1)' }}>
                  Out for Delivery
                </b>
              </div>
              <span className="badge b-gold">{outForDelivery.length}</span>
            </div>

            {outForDelivery.length === 0 ? (
              <div style={{ color: 'var(--t3)', fontSize: '12px', textAlign: 'center', padding: '28px 0' }}>
                No active transit orders
              </div>
            ) : (
              outForDelivery.map((o) => (
                <div key={o.id} className="card" style={{ marginBottom: '12px', padding: '14px', background: 'var(--card)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => setSelectedOrderId(o.id)}
                      className="mono"
                      style={{ color: 'var(--gold)', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      {o.order_code}
                    </button>
                    <span className="mono" style={{ fontWeight: 700, fontSize: '14px' }}>₦{Number(o.total_amount).toLocaleString()}</span>
                  </div>

                  <div style={{ marginTop: '10px', fontSize: '12.5px' }}>
                    <b style={{ color: 'var(--t1)' }}>{o.customer?.full_name || 'Customer'}</b>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--t3)', fontSize: '11px', marginTop: '3px' }}>
                      <Phone size={11} />
                      <span>{o.customer?.phone_number || '—'}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--t2)', fontSize: '11.5px', marginTop: '4px' }}>
                      <MapPin size={11} color="var(--t3)" />
                      <span>{o.delivery_city} · {o.delivery_address}</span>
                    </div>
                  </div>

                  <div style={{ marginTop: '12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <button
                      className="btn btn-sm btn-pri"
                      style={{ background: 'var(--green)', borderColor: 'var(--green)', fontSize: '11.5px' }}
                      onClick={() => updateOrderStatus(o.id, 'delivered_paid')}
                    >
                      <CheckCircle2 size={12} />
                      <span>Delivered</span>
                    </button>
                    <button
                      className="btn btn-sm btn-danger"
                      style={{ fontSize: '11.5px' }}
                      onClick={() => updateOrderStatus(o.id, 'failed_unreachable')}
                    >
                      <AlertCircle size={12} />
                      <span>Failed</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Column 3: Delivered & Paid */}
          <div className="kanban-col" style={{ background: 'var(--bg2)', borderRadius: '16px', padding: '16px', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '14px', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle2 size={15} color="var(--green)" />
                <b style={{ fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--t1)' }}>
                  Delivered & Paid
                </b>
              </div>
              <span className="badge b-green">{delivered.length}</span>
            </div>

            {delivered.length === 0 ? (
              <div style={{ color: 'var(--t3)', fontSize: '12px', textAlign: 'center', padding: '28px 0' }}>
                No completed orders
              </div>
            ) : (
              delivered.map((o) => (
                <div key={o.id} className="card" style={{ marginBottom: '12px', padding: '14px', background: 'var(--card)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => setSelectedOrderId(o.id)}
                      className="mono"
                      style={{ color: 'var(--green)', fontSize: '13.5px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      {o.order_code}
                    </button>
                    <span className="mono" style={{ fontWeight: 700, fontSize: '14px' }}>₦{Number(o.total_amount).toLocaleString()}</span>
                  </div>

                  <div style={{ marginTop: '10px', fontSize: '12.5px' }}>
                    <b style={{ color: 'var(--t1)' }}>{o.customer?.full_name || 'Customer'}</b>
                    <p style={{ color: 'var(--t3)', fontSize: '11px', marginTop: '3px' }}>
                      {o.delivery_city} · {o.payment_method?.replace(/_/g, ' ')}
                    </p>
                  </div>

                  {o.status === 'delivered_paid' && (
                    <div style={{ marginTop: '12px' }}>
                      <button
                        className="btn btn-sm btn-sec"
                        style={{ width: '100%', justifyContent: 'center', fontSize: '11.5px', color: 'var(--green)' }}
                        onClick={() => updateOrderStatus(o.id, 'transferred_to_bank')}
                      >
                        <CheckCircle2 size={12} />
                        <span>Confirm Bank Remittance</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Table View */}
      {activeTab === 'all' && (
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Order Code</th>
                <th>Customer</th>
                <th>Delivery Address</th>
                <th>Amount</th>
                <th>Fulfillment Status</th>
                <th>Payment Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: 'var(--t3)' }}>
                    Loading orders…
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: 'var(--t3)' }}>
                    No matching orders found.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="mono">
                      <button
                        type="button"
                        onClick={() => setSelectedOrderId(o.id)}
                        style={{ color: 'var(--blue)', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      >
                        <span>{o.order_code}</span>
                        {o.possible_duplicate && <AlertTriangle size={12} color="var(--gold)" />}
                      </button>
                    </td>
                    <td>
                      <b style={{ color: 'var(--t1)' }}>{o.customer?.full_name || 'Customer'}</b>
                      <br />
                      <span style={{ fontSize: '11px', color: 'var(--t3)' }}>
                        {o.customer?.phone_number || '—'}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontSize: '12.5px' }}>{o.delivery_city}</span>
                      <br />
                      <span style={{ fontSize: '11px', color: 'var(--t3)' }}>
                        {o.delivery_address || '—'}
                      </span>
                    </td>
                    <td className="mono">
                      <b style={{ color: 'var(--t1)' }}>₦{Number(o.total_amount).toLocaleString()}</b>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          o.status === 'delivered_paid' || o.status === 'transferred_to_bank'
                            ? 'b-green'
                            : o.status === 'out_for_delivery'
                            ? 'b-gold'
                            : o.status === 'failed_unreachable' || o.status === 'failed_cancelled'
                            ? 'b-red'
                            : 'b-blue'
                        }`}
                      >
                        {o.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontSize: '12px', color: 'var(--t2)', textTransform: 'capitalize' }}>
                        {o.payment_status?.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <button
                          className="btn btn-sm btn-sec"
                          onClick={() => setSelectedOrderId(o.id)}
                          title="View Order Details"
                        >
                          <Eye size={12} /> Details
                        </button>
                        <button
                          className="btn btn-sm btn-ghost"
                          onClick={() => printOrderReceipt(o, settings)}
                          title="Print Receipt"
                        >
                          <Printer size={12} />
                        </button>
                        {o.status === 'awaiting_dispatch' && (
                          <button
                            className="btn btn-sm btn-pri"
                            onClick={() => updateOrderStatus(o.id, 'out_for_delivery')}
                          >
                            Dispatch →
                          </button>
                        )}
                        {o.status === 'out_for_delivery' && (
                          <button
                            className="btn btn-sm btn-pri"
                            style={{ background: 'var(--green)', borderColor: 'var(--green)' }}
                            onClick={() => updateOrderStatus(o.id, 'delivered_paid')}
                          >
                            Delivered ✓
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Web Form Inbox Tab */}
      {activeTab === 'web_inbox' && (
        <div className="tbl-wrap">
          <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <b style={{ fontSize: '14px' }}>Website Order Form Inbox</b>
              <span style={{ fontSize: '12px', color: 'var(--t3)', marginLeft: '10px' }}>
                Share <code>/order</code> or POST JSON to <code>/api/web-orders</code>
              </span>
            </div>
            <a href="/order" target="_blank" rel="noreferrer" className="btn btn-sec btn-sm">
              <Globe size={13} /> Open Public Form ↗
            </a>
          </div>
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Product & Qty</th>
                <th>Delivery Location</th>
                <th>Status</th>
                <th>Received</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {webOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '36px', color: 'var(--t3)' }}>
                    No website form submissions yet. Click <b>Open Public Form ↗</b> to test your hosted order form!
                  </td>
                </tr>
              ) : (
                webOrders.map((wo) => (
                  <tr key={wo.id}>
                    <td>
                      <b>{wo.customer_name}</b>
                      <div style={{ fontSize: '11px', color: 'var(--t3)' }}>{wo.phone_number}</div>
                    </td>
                    <td>
                      <b>{wo.product_name}</b> × {wo.quantity}
                      {wo.needs_review && (
                        <div>
                          <span className="badge b-gold" style={{ fontSize: '10px', marginTop: '3px' }}>
                            Needs Review (Unmatched SKU)
                          </span>
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: '12px' }}>
                      {wo.delivery_city}
                      <div style={{ fontSize: '11px', color: 'var(--t3)' }}>{wo.delivery_address}</div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          wo.status === 'converted'
                            ? 'b-green'
                            : wo.status === 'dismissed'
                            ? 'b-red'
                            : 'b-blue'
                        }`}
                      >
                        {wo.status === 'converted'
                          ? `Converted (${wo.converted_order_code || 'Order'})`
                          : wo.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
                      {new Date(wo.created_at).toLocaleString()}
                    </td>
                    <td>
                      {wo.status === 'pending_review' && (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            className="btn btn-pri btn-sm"
                            disabled={convertingId === wo.id}
                            onClick={() => handleConvertWebOrder(wo)}
                          >
                            {convertingId === wo.id ? 'Converting…' : 'Convert to Order →'}
                          </button>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleDismissWebOrder(wo.id)}
                            style={{ color: 'var(--red)' }}
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Order Modal */}
      <CreateOrderModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onOrderCreated={() => fetchOrders()}
      />

      {/* Order Detail & Receipt Modal */}
      <OrderDetailModal
        order={selectedOrder}
        settings={settings}
        onClose={() => setSelectedOrderId(null)}
        onUpdateStatus={updateOrderStatus}
      />
    </section>
  );
}
