'use client';

import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
} from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import { snapshotToArray } from '@/lib/firebase/firestore';
import { recordStockIntake } from '@/lib/firebase/operations';
import { compressImageToDataUrl } from '@/lib/image';
import { useAuth } from '@/context/AuthContext';
import { InventoryItem, Product, ProductCategory, Warehouse } from '@/types/database';
import {
  Tag,
  Search,
  Plus,
  DollarSign,
  Package,
  Edit3,
  Trash2,
  RotateCcw,
  Upload,
  FolderPlus,
  X,
  Lock,
  Image as ImageIcon,
  AlertTriangle,
} from 'lucide-react';

export default function ProductsPage() {
  const { isSuperAdmin, profile } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<'active' | 'categories' | 'bin'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  // Product modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [title, setTitle] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [reorderLevel, setReorderLevel] = useState('20');
  const [unit, setUnit] = useState('pcs');
  const [nafdac, setNafdac] = useState('');
  const [barcode, setBarcode] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [privateCode, setPrivateCode] = useState('');
  const [purchaseName, setPurchaseName] = useState('');
  const [initialStockQty, setInitialStockQty] = useState('0');
  const [initialWarehouseId, setInitialWarehouseId] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Category form state
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  useEffect(() => {
    const db = getFirebaseDb();

    const unsubProducts = onSnapshot(
      query(collection(db, 'products'), orderBy('created_at', 'desc')),
      (snap) => {
        setProducts(snapshotToArray<Product>(snap));
        setLoading(false);
      },
      (err) => {
        console.error('Error listening to products:', err);
        setLoading(false);
      }
    );

    const unsubCats = onSnapshot(
      query(collection(db, 'product_categories'), orderBy('name', 'asc')),
      (snap) => setCategories(snapshotToArray<ProductCategory>(snap)),
      (err) => console.error('Error listening to categories:', err)
    );

    const unsubInv = onSnapshot(
      collection(db, 'inventory'),
      (snap) => setInventory(snapshotToArray<InventoryItem>(snap)),
      (err) => console.error('Error listening to inventory:', err)
    );

    const unsubWh = onSnapshot(
      collection(db, 'warehouses'),
      (snap) => setWarehouses(snapshotToArray<Warehouse>(snap)),
      (err) => console.error('Error listening to warehouses:', err)
    );

    return () => {
      unsubProducts();
      unsubCats();
      unsubInv();
      unsubWh();
    };
  }, []);

  const getAvailableUnits = (productId: string) => {
    return inventory
      .filter((i) => i.product_id === productId)
      .reduce((sum, i) => sum + ((Number(i.stock_on_hand) || 0) - (Number(i.stock_reserved) || 0)), 0);
  };

  const openCreateModal = () => {
    setEditingProduct(null);
    setTitle('');
    setSku(`SKU-${Math.floor(1000 + Math.random() * 9000)}`);
    setCategory(categories[0]?.name || '');
    setSellingPrice('');
    setCostPrice('');
    setReorderLevel('20');
    setUnit('pcs');
    setNafdac('');
    setBarcode('');
    setDescription('');
    setImageUrl('');
    setPrivateCode('');
    setPurchaseName('');
    setInitialStockQty('0');
    setInitialWarehouseId(warehouses[0]?.id || '');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setTitle(p.title);
    setSku(p.sku);
    setCategory(p.category || '');
    setSellingPrice(String(p.selling_price ?? 0));
    setCostPrice(String(p.cost_price ?? 0));
    setReorderLevel(String(p.reorder_level ?? 20));
    setUnit(p.unit || 'pcs');
    setNafdac(p.nafdac_reg_number || '');
    setBarcode(p.barcode || '');
    setDescription(p.description || '');
    setImageUrl(p.image_url || '');
    setPrivateCode(p.private_code || '');
    setPurchaseName(p.purchase_name || '');
    setInitialStockQty('0');
    setInitialWarehouseId('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 640, 0.78);
      setImageUrl(dataUrl);
    } catch (err: any) {
      setFormError(err.message || 'Could not process image file.');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);

    try {
      const db = getFirebaseDb();
      const now = new Date().toISOString();
      const payload: Record<string, unknown> = {
        title: title.trim(),
        sku: sku.trim().toUpperCase(),
        category: category.trim(),
        selling_price: Math.max(0, parseFloat(sellingPrice) || 0),
        cost_price: Math.max(0, parseFloat(costPrice) || 0),
        reorder_level: Math.max(0, parseInt(reorderLevel, 10) || 20),
        unit: unit.trim() || 'pcs',
        nafdac_reg_number: nafdac.trim(),
        barcode: barcode.trim(),
        description: description.trim(),
        image_url: imageUrl.trim(),
        is_active: true,
        is_deleted: false,
        updated_at: now,
      };

      if (isSuperAdmin) {
        payload.private_code = privateCode.trim();
        payload.purchase_name = purchaseName.trim();
      }

      if (editingProduct) {
        await updateDoc(doc(db, 'products', editingProduct.id), payload);
      } else {
        const ref = await addDoc(collection(db, 'products'), {
          ...payload,
          created_at: now,
        });

        const initQty = parseInt(initialStockQty, 10) || 0;
        if (initQty > 0 && initialWarehouseId) {
          await recordStockIntake({
            warehouseId: initialWarehouseId,
            productId: ref.id,
            quantity: initQty,
            unitCost: Number(payload.cost_price) || 0,
            reorderThreshold: Number(payload.reorder_level) || 20,
            notes: 'Initial stock on product registration',
            actorId: profile?.id,
            actorName: profile?.full_name || 'Staff',
          });
        }
      }

      setIsModalOpen(false);
    } catch (err: any) {
      setFormError(err.message || 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleSoftDelete = async (p: Product) => {
    const db = getFirebaseDb();
    await updateDoc(doc(db, 'products', p.id), {
      is_deleted: true,
      is_active: false,
      deleted_at: new Date().toISOString(),
    });
  };

  const handleRestore = async (p: Product) => {
    const db = getFirebaseDb();
    await updateDoc(doc(db, 'products', p.id), {
      is_deleted: false,
      is_active: true,
      deleted_at: null,
    });
  };

  const handlePermanentDelete = async (p: Product) => {
    if (!confirm(`Permanently delete "${p.title}"? This cannot be undone.`)) return;
    const db = getFirebaseDb();
    await deleteDoc(doc(db, 'products', p.id));
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const db = getFirebaseDb();
    await addDoc(collection(db, 'product_categories'), {
      name: newCatName.trim(),
      description: newCatDesc.trim(),
      created_at: new Date().toISOString(),
    });
    setNewCatName('');
    setNewCatDesc('');
  };

  const handleDeleteCategory = async (cat: ProductCategory) => {
    if (!confirm(`Delete category "${cat.name}"?`)) return;
    const db = getFirebaseDb();
    await deleteDoc(doc(db, 'product_categories', cat.id));
  };

  const activeProducts = products.filter((p) => !p.is_deleted);
  const trashedProducts = products.filter((p) => p.is_deleted);

  const visibleProducts = (activeTab === 'bin' ? trashedProducts : activeProducts).filter((p) => {
    const matchesCat = categoryFilter === 'all' || (p.category || '') === categoryFilter;
    const matchesSearch =
      searchQuery === '' ||
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.category || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const avgPrice =
    activeProducts.length > 0
      ? Math.round(
          activeProducts.reduce((acc, p) => acc + Number(p.selling_price || 0), 0) /
            activeProducts.length
        )
      : 0;

  const totalUnits = activeProducts.reduce((sum, p) => sum + getAvailableUnits(p.id), 0);
  const lowStockCount = activeProducts.filter(
    (p) => getAvailableUnits(p.id) <= (p.reorder_level ?? 20)
  ).length;

  return (
    <section className="page on" id="page-products">
      <div className="phead">
        <div>
          <div className="crumb">
            <b>Commerce Catalog</b> · Products & Categories
          </div>
          <h1>Products & Formulations Catalog</h1>
          <p>
            Manage SKUs, pricing, cost margins, product photos, categories, and soft-delete bin.
          </p>
        </div>

        <div className="sp">
          <div className="tabs">
            <button
              className={activeTab === 'active' ? 'on' : ''}
              onClick={() => setActiveTab('active')}
            >
              Active ({activeProducts.length})
            </button>
            <button
              className={activeTab === 'categories' ? 'on' : ''}
              onClick={() => setActiveTab('categories')}
            >
              Categories ({categories.length})
            </button>
            <button
              className={activeTab === 'bin' ? 'on' : ''}
              onClick={() => setActiveTab('bin')}
            >
              Bin ({trashedProducts.length})
            </button>
          </div>
          <button className="btn btn-pri" onClick={openCreateModal}>
            <Plus size={15} />
            <span>Add New Product</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid g4" style={{ marginBottom: '24px' }}>
        <div className="card kpi lift">
          <div className="lbl">
            <span>Active SKUs</span>
            <Tag size={14} color="var(--blue)" />
          </div>
          <div className="val">{activeProducts.length}</div>
          <span className="chg up">{categories.length} categories</span>
        </div>

        <div className="card kpi green lift">
          <div className="lbl">
            <span>Available Stock Units</span>
            <Package size={14} color="var(--green)" />
          </div>
          <div className="val">{totalUnits.toLocaleString()}</div>
          <span className="chg up">Across all locations</span>
        </div>

        <div className="card kpi purple lift">
          <div className="lbl">
            <span>Average Retail Price</span>
            <DollarSign size={14} color="var(--purple)" />
          </div>
          <div className="val">₦{avgPrice.toLocaleString()}</div>
          <span className="chg">Catalog average</span>
        </div>

        <div className="card kpi gold lift">
          <div className="lbl">
            <span>Low / Out of Stock</span>
            <AlertTriangle size={14} color="var(--gold)" />
          </div>
          <div className="val">{lowStockCount}</div>
          <span className="chg dn">At or below reorder level</span>
        </div>
      </div>

      {activeTab === 'categories' ? (
        <div className="grid g2" style={{ gap: '20px', alignItems: 'start' }}>
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
              <FolderPlus size={16} color="var(--blue)" />
              <h3 style={{ fontSize: '15px', margin: 0 }}>Create Product Category</h3>
            </div>
            <form onSubmit={handleCreateCategory} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field">
                <label>Category Name</label>
                <input
                  className="inp"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="e.g. Serums, Body Creams, Bundles"
                />
              </div>
              <div className="field">
                <label>Description (Optional)</label>
                <input
                  className="inp"
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Short description"
                />
              </div>
              <button type="submit" className="btn btn-pri" style={{ justifyContent: 'center' }}>
                <Plus size={14} /> Add Category
              </button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ fontSize: '15px', marginBottom: '14px' }}>Registered Categories</h3>
            {categories.length === 0 ? (
              <div style={{ padding: '28px', textAlign: 'center', color: 'var(--t3)', fontSize: '13px' }}>
                No categories yet. Add your first product category on the left.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {categories.map((cat) => {
                  const count = activeProducts.filter((p) => p.category === cat.name).length;
                  return (
                    <div
                      key={cat.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 14px',
                        borderRadius: '10px',
                        background: 'var(--bg-subtle)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <div>
                        <b style={{ fontSize: '13.5px', color: 'var(--t1)' }}>{cat.name}</b>
                        {cat.description && (
                          <div style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '2px' }}>
                            {cat.description}
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span className="badge b-blue">{count} products</span>
                        <button
                          className="icon-btn"
                          title="Delete Category"
                          onClick={() => handleDeleteCategory(cat)}
                        >
                          <Trash2 size={14} color="var(--red)" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Search & Filter Bar */}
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
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', width: '280px' }}>
                <Search
                  size={14}
                  style={{
                    position: 'absolute',
                    left: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--t3)',
                  }}
                />
                <input
                  className="inp"
                  placeholder="Search product title, SKU, category…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ paddingLeft: '32px', height: '36px', fontSize: '12.5px', borderRadius: '8px' }}
                />
              </div>

              <select
                className="inp"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                style={{ width: '180px', height: '36px', fontSize: '12.5px' }}
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <span style={{ fontSize: '12px', color: 'var(--t3)' }}>
              Showing <b>{visibleProducts.length}</b> products
            </span>
          </div>

          {/* Products Table */}
          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product & SKU</th>
                  <th>Category</th>
                  <th>Available</th>
                  <th>Retail Price</th>
                  {isSuperAdmin && <th>Cost / Margin</th>}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={isSuperAdmin ? 6 : 5} style={{ textAlign: 'center', padding: '32px', color: 'var(--t3)' }}>
                      Loading products from Firestore…
                    </td>
                  </tr>
                ) : visibleProducts.length === 0 ? (
                  <tr>
                    <td colSpan={isSuperAdmin ? 6 : 5} style={{ textAlign: 'center', padding: '36px', color: 'var(--t3)' }}>
                      {activeTab === 'bin'
                        ? 'Trash bin is empty.'
                        : 'No products registered yet. Click "Add New Product" to create your first SKU.'}
                    </td>
                  </tr>
                ) : (
                  visibleProducts.map((p) => {
                    const available = getAvailableUnits(p.id);
                    const margin = Number(p.selling_price || 0) - Number(p.cost_price || 0);
                    const marginPct =
                      Number(p.selling_price || 0) > 0
                        ? Math.round((margin / Number(p.selling_price)) * 100)
                        : 0;
                    const isLow = available <= (p.reorder_level ?? 20);

                    return (
                      <tr key={p.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            {p.image_url ? (
                              <img
                                src={p.image_url}
                                alt={p.title}
                                style={{
                                  width: '40px',
                                  height: '40px',
                                  borderRadius: '8px',
                                  objectFit: 'cover',
                                  border: '1px solid var(--border)',
                                }}
                              />
                            ) : (
                              <div
                                style={{
                                  width: '40px',
                                  height: '40px',
                                  borderRadius: '8px',
                                  background: 'var(--bg-subtle)',
                                  border: '1px solid var(--border)',
                                  display: 'grid',
                                  placeItems: 'center',
                                  color: 'var(--t3)',
                                }}
                              >
                                <ImageIcon size={16} />
                              </div>
                            )}
                            <div>
                              <b style={{ color: 'var(--t1)' }}>{p.title}</b>
                              <div className="mono" style={{ fontSize: '11px', color: 'var(--t3)', marginTop: '2px' }}>
                                {p.sku}
                                {isSuperAdmin && p.private_code ? ` · Private: ${p.private_code}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="badge b-blue">{p.category || 'Uncategorized'}</span>
                        </td>
                        <td className="mono">
                          <span className={`badge ${isLow ? 'b-red' : 'b-green'}`}>
                            {available} {p.unit || 'pcs'}
                          </span>
                        </td>
                        <td className="mono">
                          <b style={{ color: 'var(--t1)' }}>₦{Number(p.selling_price).toLocaleString()}</b>
                        </td>
                        {isSuperAdmin && (
                          <td className="mono">
                            <span style={{ color: 'var(--t2)' }}>₦{Number(p.cost_price).toLocaleString()}</span>
                            <div style={{ fontSize: '11px', color: 'var(--green)' }}>
                              +₦{margin.toLocaleString()} ({marginPct}%)
                            </div>
                          </td>
                        )}
                        <td>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            {activeTab === 'bin' ? (
                              <>
                                <button
                                  className="btn btn-sec btn-sm"
                                  onClick={() => handleRestore(p)}
                                  title="Restore Product"
                                >
                                  <RotateCcw size={13} /> Restore
                                </button>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => handlePermanentDelete(p)}
                                  style={{ color: 'var(--red)' }}
                                >
                                  <Trash2 size={13} /> Delete
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  className="btn btn-sec btn-sm"
                                  onClick={() => openEditModal(p)}
                                >
                                  <Edit3 size={13} /> Edit
                                </button>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => handleSoftDelete(p)}
                                  title="Move to Bin"
                                  style={{ color: 'var(--red)' }}
                                >
                                  <Trash2 size={13} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Add / Edit Product Modal */}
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
              maxWidth: '620px',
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
                  {editingProduct ? 'Edit Product SKU' : 'Register New Product SKU'}
                </h2>
                <p style={{ color: 'var(--t3)', fontSize: '12px' }}>
                  Invoice-facing product details, pricing, photo, and optional initial stock.
                </p>
              </div>
              <button className="icon-btn" onClick={() => setIsModalOpen(false)}>
                <X size={16} />
              </button>
            </div>

            {formError && (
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
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveProduct} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px' }}>
                <div className="field">
                  <label>Product Name (Shown on Invoices)</label>
                  <input
                    className="inp"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Skin Repair Set"
                  />
                </div>
                <div className="field">
                  <label>SKU Code</label>
                  <input
                    className="inp mono"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="SKU-SRS-01"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                <div className="field">
                  <label>Selling Price (₦)</label>
                  <input
                    className="inp mono"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    placeholder="48500"
                  />
                </div>
                <div className="field">
                  <label>Cost Price (₦)</label>
                  <input
                    className="inp mono"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    placeholder="22000"
                  />
                </div>
                <div className="field">
                  <label>Reorder Level</label>
                  <input
                    className="inp mono"
                    type="number"
                    min="0"
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                <div className="field">
                  <label>Category</label>
                  <input
                    className="inp"
                    list="product-category-list"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. Skincare"
                  />
                  <datalist id="product-category-list">
                    {categories.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>
                <div className="field">
                  <label>Unit</label>
                  <input
                    className="inp"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="pcs / set / bottle"
                  />
                </div>
                <div className="field">
                  <label>NAFDAC / Barcode</label>
                  <input
                    className="inp mono"
                    value={nafdac}
                    onChange={(e) => setNafdac(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
              </div>

              {/* Photo URL + Upload */}
              <div className="field">
                <label>Product Photo (URL or Compressed Upload)</label>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  {imageUrl && (
                    <img
                      src={imageUrl}
                      alt="Preview"
                      style={{ width: '38px', height: '38px', borderRadius: '8px', objectFit: 'cover', border: '1px solid var(--border)' }}
                    />
                  )}
                  <input
                    className="inp"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://... or upload an image"
                  />
                  <label className="btn btn-sec" style={{ cursor: 'pointer', whiteSpace: 'nowrap', gap: '6px' }}>
                    <Upload size={13} />
                    <span>Upload</span>
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>

              <div className="field">
                <label>Description</label>
                <textarea
                  className="inp"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short product description…"
                />
              </div>

              {/* Admin-only private details */}
              {isSuperAdmin && (
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px', fontSize: '12px', fontWeight: 700, color: 'var(--purple)' }}>
                    <Lock size={13} /> Admin-Only Private Details (Never printed on invoices)
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div className="field">
                      <label>Private Code</label>
                      <input
                        className="inp mono"
                        value={privateCode}
                        onChange={(e) => setPrivateCode(e.target.value)}
                        placeholder="Supplier / factory code"
                      />
                    </div>
                    <div className="field">
                      <label>Purchase Name</label>
                      <input
                        className="inp"
                        value={purchaseName}
                        onChange={(e) => setPurchaseName(e.target.value)}
                        placeholder="Internal supplier name"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Initial Stock (only on create) */}
              {!editingProduct && warehouses.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px' }}>
                  <div className="field">
                    <label>Initial Stock Location (Optional)</label>
                    <select
                      className="inp"
                      value={initialWarehouseId}
                      onChange={(e) => setInitialWarehouseId(e.target.value)}
                    >
                      <option value="">None (add stock later)</option>
                      {warehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({w.location_type === 'delivery_agent' ? 'Agent' : 'Warehouse'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Opening Qty</label>
                    <input
                      className="inp mono"
                      type="number"
                      min="0"
                      value={initialStockQty}
                      onChange={(e) => setInitialStockQty(e.target.value)}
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
                  {saving ? 'Saving…' : editingProduct ? 'Save Changes' : 'Register Product →'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
