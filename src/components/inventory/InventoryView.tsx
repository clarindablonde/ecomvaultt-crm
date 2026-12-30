'use client';

import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import { enrichInventory, snapshotToArray, toLookupMap } from '@/lib/firebase/firestore';
import {
  adjustStock,
  getCompanySettings,
  recordStockIntake,
  transferStock,
} from '@/lib/firebase/operations';
import { useAuth } from '@/context/AuthContext';
import type {
  CompanySettings,
  InventoryIntake,
  InventoryItem,
  Product,
  StockAdjustment,
  StockTransfer,
  Warehouse,
} from '@/types/database';
import { DEFAULT_COMPANY_SETTINGS } from '@/types/database';
import {
  Package,
  AlertTriangle,
  ArrowRightLeft,
  Plus,
  Layers,
  SlidersHorizontal,
  X,
  CheckCircle2,
  AlertCircle,
  History,
} from 'lucide-react';

export function InventoryView() {
  const { profile } = useAuth();
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [intakes, setIntakes] = useState<InventoryIntake[]>([]);
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [adjustments, setAdjustments] = useState<StockAdjustment[]>([]);
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_COMPANY_SETTINGS);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<'ledger' | 'low' | 'movements' | 'adjustments'>('ledger');
  const [selectedHub, setSelectedHub] = useState('all');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modal selector
  const [modalMode, setModalMode] = useState<'intake' | 'transfer' | 'adjust' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Shared modal fields
  const [mProductId, setMProductId] = useState('');
  const [mWarehouseId, setMWarehouseId] = useState('');
  const [mToWarehouseId, setMToWarehouseId] = useState('');
  const [mQty, setMQty] = useState('10');
  const [mSupplier, setMSupplier] = useState('');
  const [mBatch, setMBatch] = useState('');
  const [mNotes, setMNotes] = useState('');
  const [mAdjustDir, setMAdjustDir] = useState<'add' | 'subtract'>('add');
  const [mAdjustReason, setMAdjustReason] = useState('');

  useEffect(() => {
    getCompanySettings().then(setSettings);

    const db = getFirebaseDb();
    let latestInv: InventoryItem[] = [];
    let latestProds: Product[] = [];
    let latestWhs: Warehouse[] = [];

    const syncJoined = () => {
      setInventory(enrichInventory(latestInv, toLookupMap(latestProds), toLookupMap(latestWhs)));
    };

    const unsubInv = onSnapshot(
      query(collection(db, 'inventory'), orderBy('stock_on_hand', 'desc')),
      (snap) => {
        latestInv = snapshotToArray<InventoryItem>(snap);
        syncJoined();
        setLoading(false);
      },
      (err) => {
        console.error('Error fetching inventory:', err);
        setLoading(false);
      }
    );

    const unsubProds = onSnapshot(collection(db, 'products'), (snap) => {
      latestProds = snapshotToArray<Product>(snap).filter((p) => !p.is_deleted);
      setProducts(latestProds);
      syncJoined();
    });

    const unsubWhs = onSnapshot(collection(db, 'warehouses'), (snap) => {
      latestWhs = snapshotToArray<Warehouse>(snap);
      setWarehouses(latestWhs);
      syncJoined();
    });

    const unsubIntakes = onSnapshot(
      query(collection(db, 'inventory_intakes'), orderBy('created_at', 'desc')),
      (snap) => setIntakes(snapshotToArray<InventoryIntake>(snap))
    );

    const unsubTransfers = onSnapshot(
      query(collection(db, 'stock_transfers'), orderBy('created_at', 'desc')),
      (snap) => setTransfers(snapshotToArray<StockTransfer>(snap))
    );

    const unsubAdjustments = onSnapshot(
      query(collection(db, 'stock_adjustments'), orderBy('created_at', 'desc')),
      (snap) => setAdjustments(snapshotToArray<StockAdjustment>(snap))
    );

    return () => {
      unsubInv();
      unsubProds();
      unsubWhs();
      unsubIntakes();
      unsubTransfers();
      unsubAdjustments();
    };
  }, []);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const openModal = (
    mode: 'intake' | 'transfer' | 'adjust',
    presetProductId?: string,
    presetWarehouseId?: string
  ) => {
    setModalMode(mode);
    setModalError(null);
    setMProductId(presetProductId || products[0]?.id || '');
    setMWarehouseId(presetWarehouseId || warehouses[0]?.id || '');
    const otherWh = warehouses.find((w) => w.id !== (presetWarehouseId || warehouses[0]?.id));
    setMToWarehouseId(otherWh?.id || warehouses[1]?.id || '');
    setMQty('10');
    setMSupplier('');
    setMBatch('');
    setMNotes('');
    setMAdjustDir('add');
    setMAdjustReason('');
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setModalError(null);

    try {
      const qty = parseInt(mQty, 10) || 0;
      const prod = products.find((p) => p.id === mProductId);
      const fromWh = warehouses.find((w) => w.id === mWarehouseId);
      const toWh = warehouses.find((w) => w.id === mToWarehouseId);

      if (!prod) throw new Error('Please select a product.');
      if (!fromWh) throw new Error('Please select a warehouse or delivery agent.');

      if (modalMode === 'intake') {
        await recordStockIntake({
          warehouseId: fromWh.id,
          productId: prod.id,
          quantity: qty,
          unitCost: Number(prod.cost_price) || 0,
          supplier: mSupplier,
          batchNumber: mBatch,
          notes: mNotes,
          reorderThreshold: prod.reorder_level ?? settings.default_reorder_threshold ?? 20,
          actorId: profile?.id,
          actorName: profile?.full_name || 'Staff',
        });
        showToast('success', `Added +${qty} units of ${prod.title} to ${fromWh.name}.`);
      } else if (modalMode === 'transfer') {
        if (!toWh) throw new Error('Please select a destination location.');
        const code = await transferStock({
          productId: prod.id,
          productTitle: prod.title,
          fromWarehouseId: fromWh.id,
          fromWarehouseName: fromWh.name,
          toWarehouseId: toWh.id,
          toWarehouseName: toWh.name,
          quantity: qty,
          notes: mNotes,
          allowNegative: settings.allow_negative_stock,
          actorId: profile?.id,
          actorName: profile?.full_name || 'Staff',
        });
        showToast('success', `Transfer ${code}: moved ${qty} × ${prod.title} to ${toWh.name}.`);
      } else if (modalMode === 'adjust') {
        const delta = mAdjustDir === 'add' ? qty : -qty;
        await adjustStock({
          productId: prod.id,
          productTitle: prod.title,
          warehouseId: fromWh.id,
          warehouseName: fromWh.name,
          delta,
          reason: mAdjustReason,
          allowNegative: settings.allow_negative_stock,
          actorId: profile?.id,
          actorName: profile?.full_name || 'Staff',
        });
        showToast(
          'success',
          `Adjusted ${prod.title} at ${fromWh.name} by ${delta > 0 ? `+${delta}` : delta}.`
        );
      }

      setModalMode(null);
    } catch (err: any) {
      setModalError(err.message || 'Operation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const curr = settings.currency_symbol || '₦';
  const totalUnits = inventory.reduce((acc, item) => acc + (Number(item.stock_on_hand) || 0), 0);
  const totalReserved = inventory.reduce((acc, item) => acc + (Number(item.stock_reserved) || 0), 0);
  const totalValuation = inventory.reduce(
    (acc, item) => acc + (Number(item.stock_on_hand) || 0) * (Number(item.product?.selling_price) || 0),
    0
  );
  const totalCostValuation = inventory.reduce(
    (acc, item) => acc + (Number(item.stock_on_hand) || 0) * (Number(item.product?.cost_price) || 0),
    0
  );

  const filteredInventory = inventory.filter((item) => {
    if (selectedHub === 'all') return true;
    return item.warehouse_id === selectedHub;
  });

  const lowStockItems = filteredInventory
    .filter((i) => (Number(i.stock_on_hand) || 0) - (Number(i.stock_reserved) || 0) <= (Number(i.reorder_threshold) || 20))
    .sort(
      (a, b) =>
        ((Number(a.stock_on_hand) || 0) - (Number(a.stock_reserved) || 0)) -
        ((Number(b.stock_on_hand) || 0) - (Number(b.stock_reserved) || 0))
    );

  const prodMap = toLookupMap(products);
  const whMap = toLookupMap(warehouses);

  return (
    <section className="page on" id="page-inventory">
      {/* Header */}
      <div className="phead">
        <div>
          <div className="crumb">
            <b>Operations Ledger</b> · Multi-Location Stock Control
          </div>
          <h1>Inventory, Intakes & Stock Transfers</h1>
          <p>
            Track stock on hand, order reservations, warehouse-to-agent transfers, and audited adjustments.
          </p>
        </div>

        <div className="sp">
          <button
            className="btn btn-sec"
            onClick={() => openModal('adjust')}
            disabled={products.length === 0 || warehouses.length === 0}
          >
            <SlidersHorizontal size={14} />
            <span>Adjust Stock</span>
          </button>
          <button
            className="btn btn-sec"
            onClick={() => openModal('transfer')}
            disabled={products.length === 0 || warehouses.length < 2}
          >
            <ArrowRightLeft size={14} />
            <span>Transfer Stock</span>
          </button>
          <button
            className="btn btn-pri"
            onClick={() => openModal('intake')}
            disabled={products.length === 0 || warehouses.length === 0}
          >
            <Plus size={15} />
            <span>Record Stock Intake</span>
          </button>
        </div>
      </div>

      {toast && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '12px',
            background: toast.type === 'success' ? 'rgba(16,185,129,.12)' : 'rgba(244,63,94,.12)',
            border: toast.type === 'success' ? '1px solid rgba(16,185,129,.35)' : '1px solid rgba(244,63,94,.35)',
            color: toast.type === 'success' ? 'var(--green)' : 'var(--red)',
            fontSize: '13px',
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid g4" style={{ marginBottom: '20px' }}>
        <div className="card kpi lift">
          <div className="lbl">
            <span>Retail Stock Valuation</span>
            <Layers size={14} color="var(--blue)" />
          </div>
          <div className="val">
            {curr}
            {totalValuation.toLocaleString()}
          </div>
          <span className="chg up">
            Cost value: {curr}
            {totalCostValuation.toLocaleString()}
          </span>
        </div>

        <div className="card kpi green lift">
          <div className="lbl">
            <span>Units On Hand</span>
            <Package size={14} color="var(--green)" />
          </div>
          <div className="val">{totalUnits.toLocaleString()}</div>
          <span className="chg up">
            {Math.max(0, totalUnits - totalReserved).toLocaleString()} available · {totalReserved} reserved
          </span>
        </div>

        <div className="card kpi gold lift">
          <div className="lbl">
            <span>Low / Out of Stock</span>
            <AlertTriangle size={14} color="var(--gold)" />
          </div>
          <div className="val">{lowStockItems.length}</div>
          <span className="chg dn">Below reorder threshold</span>
        </div>

        <div className="card kpi purple lift">
          <div className="lbl">
            <span>Logged Movements</span>
            <History size={14} color="var(--purple)" />
          </div>
          <div className="val">{intakes.length + transfers.length}</div>
          <span className="chg">
            {intakes.length} intakes · {transfers.length} transfers
          </span>
        </div>
      </div>

      {/* Tabs + Location Filter */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '18px',
        }}
      >
        <div className="tabs">
          <button className={activeTab === 'ledger' ? 'on' : ''} onClick={() => setActiveTab('ledger')}>
            Stock Ledger ({filteredInventory.length})
          </button>
          <button className={activeTab === 'low' ? 'on' : ''} onClick={() => setActiveTab('low')}>
            Low Stock ({lowStockItems.length})
          </button>
          <button className={activeTab === 'movements' ? 'on' : ''} onClick={() => setActiveTab('movements')}>
            Intakes & Transfers ({intakes.length + transfers.length})
          </button>
          <button className={activeTab === 'adjustments' ? 'on' : ''} onClick={() => setActiveTab('adjustments')}>
            Adjustments ({adjustments.length})
          </button>
        </div>

        <select
          className="inp"
          value={selectedHub}
          onChange={(e) => setSelectedHub(e.target.value)}
          style={{ width: '240px', height: '36px', fontSize: '12.5px' }}
        >
          <option value="all">All Locations ({warehouses.length})</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} ({w.location_type === 'delivery_agent' ? 'Agent' : 'Warehouse'})
            </option>
          ))}
        </select>
      </div>

      {/* Tab Content */}
      {(activeTab === 'ledger' || activeTab === 'low') && (
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Location</th>
                <th>On Hand</th>
                <th>Reserved</th>
                <th>Available</th>
                <th>Reorder Level</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: 'var(--t3)' }}>
                    Loading inventory ledger…
                  </td>
                </tr>
              ) : (activeTab === 'low' ? lowStockItems : filteredInventory).length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '36px', color: 'var(--t3)' }}>
                    {products.length === 0 || warehouses.length === 0
                      ? 'Create at least one Product and one Warehouse/Agent first, then click "Record Stock Intake".'
                      : activeTab === 'low'
                      ? 'No low-stock items right now.'
                      : 'No stock records yet. Click "Record Stock Intake" to add opening stock.'}
                  </td>
                </tr>
              ) : (
                (activeTab === 'low' ? lowStockItems : filteredInventory).map((item) => {
                  const available = (Number(item.stock_on_hand) || 0) - (Number(item.stock_reserved) || 0);
                  const isLow = available <= (Number(item.reorder_threshold) || 20);
                  const wh = item.warehouse || whMap[item.warehouse_id];
                  const prod = item.product || prodMap[item.product_id];

                  return (
                    <tr key={item.id}>
                      <td>
                        <b style={{ color: 'var(--t1)' }}>{prod?.title || 'Unknown Product'}</b>
                        <div className="mono" style={{ fontSize: '11px', color: 'var(--t3)' }}>
                          {prod?.sku || item.product_id}
                        </div>
                      </td>
                      <td>
                        <b style={{ color: 'var(--t1)', fontSize: '12.5px' }}>{wh?.name || 'Location'}</b>
                        <div>
                          <span
                            className={`badge ${wh?.location_type === 'delivery_agent' ? 'b-gold' : 'b-blue'}`}
                            style={{ fontSize: '10px', marginTop: '2px' }}
                          >
                            {wh?.location_type === 'delivery_agent' ? 'Delivery Agent' : 'Warehouse'}
                          </span>
                        </div>
                      </td>
                      <td className="mono">
                        <b>{item.stock_on_hand}</b>
                      </td>
                      <td className="mono" style={{ color: 'var(--gold)' }}>
                        {item.stock_reserved}
                      </td>
                      <td className="mono">
                        <span className={`badge ${isLow ? 'b-red' : 'b-green'}`}>{available}</span>
                      </td>
                      <td className="mono" style={{ color: 'var(--t3)' }}>
                        {item.reorder_threshold}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            className="btn btn-sec btn-sm"
                            onClick={() => openModal('intake', item.product_id, item.warehouse_id)}
                          >
                            + Intake
                          </button>
                          {warehouses.length >= 2 && (
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => openModal('transfer', item.product_id, item.warehouse_id)}
                            >
                              Transfer
                            </button>
                          )}
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => openModal('adjust', item.product_id, item.warehouse_id)}
                          >
                            Adjust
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
      )}

      {activeTab === 'movements' && (
        <div className="grid g2" style={{ gap: '20px', alignItems: 'start' }}>
          <div className="tbl-wrap">
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)' }}>
              <b style={{ fontSize: '14px' }}>Stock Intakes ({intakes.length})</b>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Product & Location</th>
                  <th>Qty</th>
                  <th>Supplier / Batch</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {intakes.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: '28px', color: 'var(--t3)' }}>
                      No stock intakes recorded yet.
                    </td>
                  </tr>
                ) : (
                  intakes.slice(0, 25).map((inc) => (
                    <tr key={inc.id}>
                      <td>
                        <b>{prodMap[inc.product_id]?.title || 'Product'}</b>
                        <div style={{ fontSize: '11px', color: 'var(--t3)' }}>
                          {whMap[inc.warehouse_id]?.name || 'Location'}
                        </div>
                      </td>
                      <td className="mono">
                        <span className="badge b-green">+{inc.quantity}</span>
                      </td>
                      <td style={{ fontSize: '12px', color: 'var(--t2)' }}>
                        {inc.supplier || inc.batch_number || '—'}
                      </td>
                      <td className="mono" style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
                        {new Date(inc.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="tbl-wrap">
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)' }}>
              <b style={{ fontSize: '14px' }}>Warehouse & Agent Transfers ({transfers.length})</b>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Ref / Product</th>
                  <th>Route</th>
                  <th>Qty</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {transfers.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: '28px', color: 'var(--t3)' }}>
                      No transfers recorded yet.
                    </td>
                  </tr>
                ) : (
                  transfers.slice(0, 25).map((tr) => (
                    <tr key={tr.id}>
                      <td>
                        <b className="mono" style={{ color: 'var(--blue)' }}>{tr.transfer_code}</b>
                        <div style={{ fontSize: '11.5px', color: 'var(--t1)' }}>{tr.product_title}</div>
                      </td>
                      <td style={{ fontSize: '11.5px', color: 'var(--t2)' }}>
                        {tr.from_warehouse_name} → <b>{tr.to_warehouse_name}</b>
                      </td>
                      <td className="mono">
                        <span className="badge b-blue">{tr.quantity}</span>
                      </td>
                      <td className="mono" style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
                        {new Date(tr.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'adjustments' && (
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Product & Location</th>
                <th>Change</th>
                <th>Before → After</th>
                <th>Reason</th>
                <th>By / Date</th>
              </tr>
            </thead>
            <tbody>
              {adjustments.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '32px', color: 'var(--t3)' }}>
                    No stock adjustments logged yet.
                  </td>
                </tr>
              ) : (
                adjustments.map((adj) => (
                  <tr key={adj.id}>
                    <td>
                      <b>{adj.product_title}</b>
                      <div style={{ fontSize: '11px', color: 'var(--t3)' }}>{adj.warehouse_name}</div>
                    </td>
                    <td className="mono">
                      <span className={`badge ${adj.delta >= 0 ? 'b-green' : 'b-red'}`}>
                        {adj.delta >= 0 ? `+${adj.delta}` : adj.delta}
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: '12px' }}>
                      {adj.previous_stock} → <b>{adj.new_stock}</b>
                    </td>
                    <td style={{ fontSize: '12px', color: 'var(--t2)' }}>{adj.reason}</td>
                    <td style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
                      {adj.performed_by_name} · {new Date(adj.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Intake / Transfer / Adjust Modal */}
      {modalMode && (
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
              maxWidth: '500px',
              background: 'var(--card)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-lg)',
              boxShadow: 'var(--shadow-xl)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h2 style={{ fontSize: '18px', fontWeight: 800 }}>
                  {modalMode === 'intake'
                    ? 'Record Stock Intake'
                    : modalMode === 'transfer'
                    ? 'Transfer Stock Between Locations'
                    : 'Audited Stock Adjustment'}
                </h2>
                <p style={{ color: 'var(--t3)', fontSize: '12px' }}>
                  {modalMode === 'intake'
                    ? 'Add new inventory units into a warehouse or delivery agent.'
                    : modalMode === 'transfer'
                    ? 'Atomically move stock from a warehouse to another hub or delivery agent.'
                    : 'Correct stock count with a mandatory audit reason.'}
                </p>
              </div>
              <button className="icon-btn" onClick={() => setModalMode(null)}>
                <X size={16} />
              </button>
            </div>

            {modalError && (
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
                {modalError}
              </div>
            )}

            <form onSubmit={handleModalSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="field">
                <label>Product</label>
                <select
                  className="inp"
                  required
                  value={mProductId}
                  onChange={(e) => setMProductId(e.target.value)}
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>
                  {modalMode === 'transfer' ? 'From Location (Source)' : 'Warehouse / Delivery Agent'}
                </label>
                <select
                  className="inp"
                  required
                  value={mWarehouseId}
                  onChange={(e) => setMWarehouseId(e.target.value)}
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.location_type === 'delivery_agent' ? 'Agent' : 'Warehouse'})
                    </option>
                  ))}
                </select>
              </div>

              {modalMode === 'transfer' && (
                <div className="field">
                  <label>To Location (Destination)</label>
                  <select
                    className="inp"
                    required
                    value={mToWarehouseId}
                    onChange={(e) => setMToWarehouseId(e.target.value)}
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.location_type === 'delivery_agent' ? 'Agent' : 'Warehouse'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {modalMode === 'adjust' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setMAdjustDir('add')}
                    style={{
                      padding: '9px',
                      borderRadius: '8px',
                      border: `2px solid ${mAdjustDir === 'add' ? 'var(--green)' : 'var(--border)'}`,
                      background: mAdjustDir === 'add' ? 'var(--green-dim)' : 'var(--bg-subtle)',
                      color: 'var(--t1)',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    ➕ Add Stock
                  </button>
                  <button
                    type="button"
                    onClick={() => setMAdjustDir('subtract')}
                    style={{
                      padding: '9px',
                      borderRadius: '8px',
                      border: `2px solid ${mAdjustDir === 'subtract' ? 'var(--red)' : 'var(--border)'}`,
                      background: mAdjustDir === 'subtract' ? 'var(--red-dim)' : 'var(--bg-subtle)',
                      color: 'var(--t1)',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    ➖ Subtract Stock
                  </button>
                </div>
              )}

              <div className="field">
                <label>Quantity</label>
                <input
                  className="inp mono"
                  type="number"
                  min="1"
                  required
                  value={mQty}
                  onChange={(e) => setMQty(e.target.value)}
                />
              </div>

              {modalMode === 'intake' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="field">
                    <label>Supplier (Optional)</label>
                    <input
                      className="inp"
                      value={mSupplier}
                      onChange={(e) => setMSupplier(e.target.value)}
                      placeholder="Factory / Supplier name"
                    />
                  </div>
                  <div className="field">
                    <label>Batch # (Optional)</label>
                    <input
                      className="inp mono"
                      value={mBatch}
                      onChange={(e) => setMBatch(e.target.value)}
                      placeholder="BATCH-2026-01"
                    />
                  </div>
                </div>
              )}

              {modalMode === 'adjust' ? (
                <div className="field">
                  <label>Reason for Adjustment (Required)</label>
                  <input
                    className="inp"
                    required
                    value={mAdjustReason}
                    onChange={(e) => setMAdjustReason(e.target.value)}
                    placeholder="e.g. Damaged bottle in transit, physical stock count reconciliation"
                  />
                </div>
              ) : (
                <div className="field">
                  <label>Notes (Optional)</label>
                  <input
                    className="inp"
                    value={mNotes}
                    onChange={(e) => setMNotes(e.target.value)}
                    placeholder="Optional reference notes"
                  />
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setModalMode(null)}
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-pri"
                  disabled={submitting}
                  style={{ flex: 2, justifyContent: 'center' }}
                >
                  {submitting
                    ? 'Processing…'
                    : modalMode === 'intake'
                    ? 'Record Intake →'
                    : modalMode === 'transfer'
                    ? 'Confirm Transfer →'
                    : 'Apply Adjustment →'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
