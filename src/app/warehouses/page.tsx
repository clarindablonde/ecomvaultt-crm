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
import { enrichInventory, snapshotToArray, toLookupMap } from '@/lib/firebase/firestore';
import { InventoryItem, LocationType, Order, Product, Warehouse } from '@/types/database';
import {
  Warehouse as WarehouseIcon,
  MapPin,
  Truck,
  Plus,
  Edit3,
  Phone,
  Building2,
  X,
  DollarSign,
  Package,
} from 'lucide-react';

export default function WarehousesPage() {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<'all' | LocationType>('all');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingWh, setEditingWh] = useState<Warehouse | null>(null);
  const [locationType, setLocationType] = useState<LocationType>('own_warehouse');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [country, setCountry] = useState('Nigeria');
  const [stateCity, setStateCity] = useState('Lagos');
  const [areaCovered, setAreaCovered] = useState('');
  const [address, setAddress] = useState('');
  const [agentName, setAgentName] = useState('');
  const [agentPhone, setAgentPhone] = useState('');
  const [deliveryFee, setDeliveryFee] = useState('2500');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const db = getFirebaseDb();
    let latestWh: Warehouse[] = [];
    let latestInv: InventoryItem[] = [];
    let latestProd: Product[] = [];

    const syncInv = () => {
      setInventory(enrichInventory(latestInv, toLookupMap(latestProd), toLookupMap(latestWh)));
    };

    const unsubWh = onSnapshot(
      query(collection(db, 'warehouses'), orderBy('created_at', 'desc')),
      (snap) => {
        latestWh = snapshotToArray<Warehouse>(snap);
        setWarehouses(latestWh);
        syncInv();
        setLoading(false);
      },
      (err) => {
        console.error('Error loading warehouses:', err);
        setLoading(false);
      }
    );

    const unsubOrd = onSnapshot(
      collection(db, 'orders'),
      (snap) => setOrders(snapshotToArray<Order>(snap)),
      (err) => console.error('Error loading orders:', err)
    );

    const unsubInv = onSnapshot(
      collection(db, 'inventory'),
      (snap) => {
        latestInv = snapshotToArray<InventoryItem>(snap);
        syncInv();
      },
      (err) => console.error('Error loading inventory:', err)
    );

    const unsubProd = onSnapshot(
      collection(db, 'products'),
      (snap) => {
        latestProd = snapshotToArray<Product>(snap);
        syncInv();
      },
      (err) => console.error('Error loading products:', err)
    );

    return () => {
      unsubWh();
      unsubOrd();
      unsubInv();
      unsubProd();
    };
  }, []);

  const openCreateModal = (defaultType: LocationType = 'own_warehouse') => {
    setEditingWh(null);
    setLocationType(defaultType);
    setName('');
    setCode(defaultType === 'delivery_agent' ? `AGT-${Math.floor(100 + Math.random() * 900)}` : `HUB-${Math.floor(100 + Math.random() * 900)}`);
    setCountry('Nigeria');
    setStateCity('Lagos');
    setAreaCovered('');
    setAddress('');
    setAgentName('');
    setAgentPhone('');
    setDeliveryFee('2500');
    setBankName('');
    setBankAccountNumber('');
    setBankAccountName('');
    setIsActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (wh: Warehouse) => {
    setEditingWh(wh);
    setLocationType(wh.location_type || 'own_warehouse');
    setName(wh.name);
    setCode(wh.code);
    setCountry(wh.country || 'Nigeria');
    setStateCity(wh.state_city);
    setAreaCovered(wh.area_covered || '');
    setAddress(wh.address || '');
    setAgentName(wh.agent_name || '');
    setAgentPhone(wh.agent_phone || '');
    setDeliveryFee(String(wh.delivery_fee_per_order ?? 0));
    setBankName(wh.bank_name || '');
    setBankAccountNumber(wh.bank_account_number || '');
    setBankAccountName(wh.bank_account_name || '');
    setIsActive(wh.is_active !== false);
    setIsModalOpen(true);
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const db = getFirebaseDb();
      const now = new Date().toISOString();
      const payload = {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        location_type: locationType,
        country: country.trim() || 'Nigeria',
        state_city: stateCity.trim(),
        area_covered: areaCovered.trim(),
        address: address.trim(),
        agent_name: agentName.trim(),
        agent_phone: agentPhone.trim(),
        delivery_fee_per_order: Math.max(0, parseFloat(deliveryFee) || 0),
        bank_name: bankName.trim(),
        bank_account_number: bankAccountNumber.trim(),
        bank_account_name: bankAccountName.trim(),
        is_active: isActive,
        updated_at: now,
      };

      if (editingWh) {
        await updateDoc(doc(db, 'warehouses', editingWh.id), payload);
      } else {
        await addDoc(collection(db, 'warehouses'), {
          ...payload,
          created_at: now,
        });
      }

      setIsModalOpen(false);
    } catch (err) {
      console.error('Error saving warehouse/agent:', err);
    } finally {
      setSaving(false);
    }
  };

  const ownWarehouses = warehouses.filter((w) => (w.location_type || 'own_warehouse') === 'own_warehouse');
  const deliveryAgents = warehouses.filter((w) => w.location_type === 'delivery_agent');

  const filtered = warehouses.filter((w) => {
    if (typeFilter === 'all') return true;
    return (w.location_type || 'own_warehouse') === typeFilter;
  });

  const totalUnitsAll = inventory.reduce((sum, i) => sum + (Number(i.stock_on_hand) || 0), 0);
  const totalCostValue = inventory.reduce(
    (sum, i) => sum + (Number(i.stock_on_hand) || 0) * (Number(i.product?.cost_price) || 0),
    0
  );

  return (
    <section className="page on" id="page-warehouses">
      <div className="phead">
        <div>
          <div className="crumb">
            <b>Operations Infrastructure</b> · Warehouses & Delivery Agents
          </div>
          <h1>Warehouses & Delivery Agents</h1>
          <p>
            Manage your own fulfillment hubs and external delivery agents/dispatchers with stock-at-hand tracking and per-order fees.
          </p>
        </div>

        <div className="sp">
          <button className="btn btn-sec" onClick={() => openCreateModal('delivery_agent')}>
            <Truck size={14} />
            <span>Add Delivery Agent</span>
          </button>
          <button className="btn btn-pri" onClick={() => openCreateModal('own_warehouse')}>
            <Plus size={15} />
            <span>Add Warehouse</span>
          </button>
        </div>
      </div>

      {/* KPI Highlights */}
      <div className="grid g4" style={{ marginBottom: '24px' }}>
        <div className="card kpi lift">
          <div className="lbl">
            <span>Own Warehouses</span>
            <WarehouseIcon size={14} color="var(--blue)" />
          </div>
          <div className="val">{ownWarehouses.length}</div>
          <span className="chg up">Internal fulfillment hubs</span>
        </div>

        <div className="card kpi gold lift">
          <div className="lbl">
            <span>Delivery Agents / Dispatchers</span>
            <Truck size={14} color="var(--gold)" />
          </div>
          <div className="val">{deliveryAgents.length}</div>
          <span className="chg">External agents holding stock</span>
        </div>

        <div className="card kpi green lift">
          <div className="lbl">
            <span>Total Units Across Locations</span>
            <Package size={14} color="var(--green)" />
          </div>
          <div className="val">{totalUnitsAll.toLocaleString()}</div>
          <span className="chg up">Live Firestore stock ledger</span>
        </div>

        <div className="card kpi purple lift">
          <div className="lbl">
            <span>Stock Value (At Cost)</span>
            <DollarSign size={14} color="var(--purple)" />
          </div>
          <div className="val">₦{totalCostValue.toLocaleString()}</div>
          <span className="chg">Inventory cost valuation</span>
        </div>
      </div>

      {/* Filter Tabs */}
      <div style={{ marginBottom: '18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="tabs">
          <button className={typeFilter === 'all' ? 'on' : ''} onClick={() => setTypeFilter('all')}>
            All Locations ({warehouses.length})
          </button>
          <button
            className={typeFilter === 'own_warehouse' ? 'on' : ''}
            onClick={() => setTypeFilter('own_warehouse')}
          >
            Own Warehouses ({ownWarehouses.length})
          </button>
          <button
            className={typeFilter === 'delivery_agent' ? 'on' : ''}
            onClick={() => setTypeFilter('delivery_agent')}
          >
            Delivery Agents ({deliveryAgents.length})
          </button>
        </div>
      </div>

      {/* Location Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '18px',
        }}
      >
        {loading ? (
          <div className="card" style={{ gridColumn: '1/-1', textAlign: 'center', padding: '32px', color: 'var(--t3)' }}>
            Loading warehouses & delivery agents…
          </div>
        ) : filtered.length === 0 ? (
          <div className="card" style={{ gridColumn: '1/-1', textAlign: 'center', padding: '40px', color: 'var(--t3)' }}>
            No locations registered yet. Click <b>Add Warehouse</b> or <b>Add Delivery Agent</b> to set up your first hub.
          </div>
        ) : (
          filtered.map((wh) => {
            const whOrders = orders.filter((o) => o.warehouse_id === wh.id);
            const whInventory = inventory.filter((i) => i.warehouse_id === wh.id);
            const totalStock = whInventory.reduce((acc, i) => acc + (Number(i.stock_on_hand) || 0), 0);
            const reservedStock = whInventory.reduce((acc, i) => acc + (Number(i.stock_reserved) || 0), 0);
            const activeDeliveries = whOrders.filter(
              (o) => o.status === 'awaiting_dispatch' || o.status === 'out_for_delivery'
            ).length;
            const isAgent = wh.location_type === 'delivery_agent';

            return (
              <div
                key={wh.id}
                className="card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                      <b style={{ fontSize: '15.5px', color: 'var(--t1)' }}>{wh.name}</b>
                      <span className="badge b-blue mono" style={{ fontSize: '10px' }}>
                        {wh.code}
                      </span>
                      <span className={`badge ${isAgent ? 'b-gold' : 'b-purple'}`} style={{ fontSize: '10px' }}>
                        {isAgent ? 'Delivery Agent' : 'Own Warehouse'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--t3)', fontSize: '12px' }}>
                      <MapPin size={12} />
                      <span>
                        {wh.state_city}
                        {wh.country ? `, ${wh.country}` : ''}
                        {wh.address ? ` · ${wh.address}` : ''}
                      </span>
                    </div>
                  </div>

                  <button className="btn btn-sec btn-sm" onClick={() => openEditModal(wh)}>
                    <Edit3 size={12} /> Edit
                  </button>
                </div>

                {(wh.agent_name || wh.agent_phone || (wh.delivery_fee_per_order ?? 0) > 0) && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: 'var(--bg-subtle)',
                      border: '1px solid var(--border)',
                      fontSize: '12px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '8px',
                    }}
                  >
                    <div>
                      <b style={{ color: 'var(--t1)' }}>{wh.agent_name || 'Hub Manager'}</b>
                      {wh.agent_phone && (
                        <div style={{ color: 'var(--t3)', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                          <Phone size={11} /> {wh.agent_phone}
                        </div>
                      )}
                    </div>
                    {(wh.delivery_fee_per_order ?? 0) > 0 && (
                      <div style={{ textAlign: 'right' }}>
                        <span style={{ fontSize: '10.5px', color: 'var(--t3)', display: 'block' }}>Fee / Order</span>
                        <b className="mono" style={{ color: 'var(--gold)' }}>
                          ₦{Number(wh.delivery_fee_per_order).toLocaleString()}
                        </b>
                      </div>
                    )}
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                  <div style={{ padding: '10px', borderRadius: '10px', background: 'var(--bg-subtle)', textAlign: 'center' }}>
                    <div className="mono" style={{ fontSize: '16px', fontWeight: 800, color: 'var(--t1)' }}>
                      {totalStock}
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--t3)' }}>On Hand</div>
                  </div>
                  <div style={{ padding: '10px', borderRadius: '10px', background: 'var(--bg-subtle)', textAlign: 'center' }}>
                    <div className="mono" style={{ fontSize: '16px', fontWeight: 800, color: 'var(--gold)' }}>
                      {reservedStock}
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--t3)' }}>Reserved</div>
                  </div>
                  <div style={{ padding: '10px', borderRadius: '10px', background: 'var(--bg-subtle)', textAlign: 'center' }}>
                    <div className="mono" style={{ fontSize: '16px', fontWeight: 800, color: 'var(--blue)' }}>
                      {activeDeliveries}
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--t3)' }}>Active Orders</div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create / Edit Warehouse or Delivery Agent Modal */}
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
            style={{
              width: '100%',
              maxWidth: '580px',
              maxHeight: '90vh',
              overflowY: 'auto',
              background: 'var(--card)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-lg)',
              boxShadow: 'var(--shadow-xl)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h2 style={{ fontSize: '18px', fontWeight: 800 }}>
                  {editingWh ? 'Edit Location' : 'Register Warehouse / Delivery Agent'}
                </h2>
                <p style={{ color: 'var(--t3)', fontSize: '12px' }}>
                  Add an internal warehouse or an external delivery agent who holds stock & collects COD.
                </p>
              </div>
              <button className="icon-btn" onClick={() => setIsModalOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveLocation} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Type toggle */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setLocationType('own_warehouse')}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: `2px solid ${locationType === 'own_warehouse' ? 'var(--blue)' : 'var(--border)'}`,
                    background: locationType === 'own_warehouse' ? 'var(--blue-dim)' : 'var(--bg-subtle)',
                    color: 'var(--t1)',
                    fontWeight: 600,
                    fontSize: '12.5px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    cursor: 'pointer',
                  }}
                >
                  <Building2 size={14} /> Own Warehouse
                </button>
                <button
                  type="button"
                  onClick={() => setLocationType('delivery_agent')}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: `2px solid ${locationType === 'delivery_agent' ? 'var(--gold)' : 'var(--border)'}`,
                    background: locationType === 'delivery_agent' ? 'var(--gold-dim)' : 'var(--bg-subtle)',
                    color: 'var(--t1)',
                    fontWeight: 600,
                    fontSize: '12.5px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    cursor: 'pointer',
                  }}
                >
                  <Truck size={14} /> Delivery Agent / Dispatcher
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px' }}>
                <div className="field">
                  <label>Location / Agent Business Name</label>
                  <input
                    className="inp"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={locationType === 'delivery_agent' ? 'e.g. Abuja Express Logistics' : 'e.g. Lagos Main Hub (Ikeja)'}
                  />
                </div>
                <div className="field">
                  <label>Short Code</label>
                  <input
                    className="inp mono"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="LOS-IKJ"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                <div className="field">
                  <label>Country</label>
                  <input
                    className="inp"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>State / City</label>
                  <input
                    className="inp"
                    required
                    value={stateCity}
                    onChange={(e) => setStateCity(e.target.value)}
                    placeholder="Lagos"
                  />
                </div>
                <div className="field">
                  <label>Delivery Fee / Order (₦)</label>
                  <input
                    className="inp mono"
                    type="number"
                    min="0"
                    value={deliveryFee}
                    onChange={(e) => setDeliveryFee(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label>Address / Coverage Area</label>
                <input
                  className="inp"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street address or areas covered (e.g. Lekki, VI, Ikeja)"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="field">
                  <label>{locationType === 'delivery_agent' ? 'Dispatcher Contact Name' : 'Warehouse Manager'}</label>
                  <input
                    className="inp"
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                    placeholder="Full name"
                  />
                </div>
                <div className="field">
                  <label>Phone / WhatsApp</label>
                  <input
                    className="inp"
                    value={agentPhone}
                    onChange={(e) => setAgentPhone(e.target.value)}
                    placeholder="+234 803 000 0000"
                  />
                </div>
              </div>

              {locationType === 'delivery_agent' && (
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border)',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr 1fr',
                    gap: '10px',
                  }}
                >
                  <div className="field">
                    <label>Bank Name</label>
                    <input
                      className="inp"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="GTBank"
                    />
                  </div>
                  <div className="field">
                    <label>Account Number</label>
                    <input
                      className="inp mono"
                      value={bankAccountNumber}
                      onChange={(e) => setBankAccountNumber(e.target.value)}
                      placeholder="0123456789"
                    />
                  </div>
                  <div className="field">
                    <label>Account Name</label>
                    <input
                      className="inp"
                      value={bankAccountName}
                      onChange={(e) => setBankAccountName(e.target.value)}
                      placeholder="Agent Name"
                    />
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setIsModalOpen(false)}
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-pri"
                  disabled={saving}
                  style={{ flex: 2, justifyContent: 'center' }}
                >
                  {saving ? 'Saving…' : editingWh ? 'Save Changes' : 'Register Location →'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
