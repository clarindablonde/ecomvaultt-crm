import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  limit,
} from 'firebase/firestore';
import { getFirebaseDb } from './client';
import { docToData, snapshotToArray } from './firestore';
import {
  CompanySettings,
  DEFAULT_COMPANY_SETTINGS,
  InventoryItem,
  Order,
  OrderItem,
  OrderStatus,
} from '@/types/database';

/** Deterministic inventory document ID per (warehouse, product) pair */
export function getInventoryDocId(warehouseId: string, productId: string): string {
  return `${warehouseId}__${productId}`;
}

/** Find an existing inventory doc either by deterministic ID or legacy auto-ID */
async function findInventoryRef(warehouseId: string, productId: string) {
  const db = getFirebaseDb();
  const detRef = doc(db, 'inventory', getInventoryDocId(warehouseId, productId));
  const detSnap = await getDoc(detRef);
  if (detSnap.exists()) return detRef;

  const qSnap = await getDocs(
    query(
      collection(db, 'inventory'),
      where('warehouse_id', '==', warehouseId),
      where('product_id', '==', productId),
      limit(1)
    )
  );
  if (!qSnap.empty) return qSnap.docs[0].ref;
  return detRef;
}

/** Fetch persistent company settings (falling back to defaults if not created yet) */
export async function getCompanySettings(): Promise<CompanySettings> {
  try {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, 'settings', 'company'));
    const data = docToData<CompanySettings>(snap);
    return data ? { ...DEFAULT_COMPANY_SETTINGS, ...data } : DEFAULT_COMPANY_SETTINGS;
  } catch (err) {
    console.error('Error loading company settings:', err);
    return DEFAULT_COMPANY_SETTINGS;
  }
}

export async function saveCompanySettings(settings: Partial<CompanySettings>): Promise<void> {
  const db = getFirebaseDb();
  await setDoc(
    doc(db, 'settings', 'company'),
    {
      ...settings,
      updated_at: new Date().toISOString(),
    },
    { merge: true }
  );
}

/**
 * Record a Stock Intake: logs in `inventory_intakes` and atomically increases
 * `stock_on_hand` in `inventory`.
 */
export async function recordStockIntake(params: {
  warehouseId: string;
  productId: string;
  quantity: number;
  unitCost?: number;
  supplier?: string;
  batchNumber?: string;
  notes?: string;
  receivedDate?: string;
  reorderThreshold?: number;
  actorId?: string;
  actorName?: string;
}): Promise<void> {
  if (params.quantity <= 0) throw new Error('Intake quantity must be greater than 0.');

  const db = getFirebaseDb();
  const invRef = await findInventoryRef(params.warehouseId, params.productId);
  const now = new Date().toISOString();

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(invRef);
    const currentOnHand = snap.exists() ? Number(snap.data().stock_on_hand) || 0 : 0;
    const currentReserved = snap.exists() ? Number(snap.data().stock_reserved) || 0 : 0;
    const threshold = snap.exists()
      ? Number(snap.data().reorder_threshold) || params.reorderThreshold || 20
      : params.reorderThreshold || 20;

    tx.set(
      invRef,
      {
        warehouse_id: params.warehouseId,
        product_id: params.productId,
        stock_on_hand: currentOnHand + params.quantity,
        stock_reserved: currentReserved,
        reorder_threshold: threshold,
        updated_at: now,
      },
      { merge: true }
    );
  });

  await addDoc(collection(db, 'inventory_intakes'), {
    warehouse_id: params.warehouseId,
    product_id: params.productId,
    quantity: params.quantity,
    unit_cost: params.unitCost ?? 0,
    supplier: params.supplier || '',
    batch_number: params.batchNumber || '',
    status: 'approved',
    requested_by: params.actorId || '',
    requested_by_name: params.actorName || 'Staff',
    notes: params.notes || '',
    received_date: params.receivedDate || now.slice(0, 10),
    created_at: now,
    resolved_at: now,
  });
}

/**
 * Atomically transfer stock from one warehouse/agent to another and log in `stock_transfers`.
 */
export async function transferStock(params: {
  productId: string;
  productTitle: string;
  fromWarehouseId: string;
  fromWarehouseName: string;
  toWarehouseId: string;
  toWarehouseName: string;
  quantity: number;
  notes?: string;
  allowNegative?: boolean;
  actorId?: string;
  actorName?: string;
}): Promise<string> {
  if (params.fromWarehouseId === params.toWarehouseId) {
    throw new Error('Source and destination locations must be different.');
  }
  if (params.quantity <= 0) {
    throw new Error('Transfer quantity must be greater than 0.');
  }

  const db = getFirebaseDb();
  const fromRef = await findInventoryRef(params.fromWarehouseId, params.productId);
  const toRef = await findInventoryRef(params.toWarehouseId, params.productId);
  const now = new Date().toISOString();
  const transferCode = `TR-${Math.floor(10000 + Math.random() * 90000)}`;

  await runTransaction(db, async (tx) => {
    const fromSnap = await tx.get(fromRef);
    const toSnap = await tx.get(toRef);

    const fromOnHand = fromSnap.exists() ? Number(fromSnap.data().stock_on_hand) || 0 : 0;
    const fromReserved = fromSnap.exists() ? Number(fromSnap.data().stock_reserved) || 0 : 0;
    const available = fromOnHand - fromReserved;

    if (!params.allowNegative && available < params.quantity) {
      throw new Error(
        `Insufficient available stock at ${params.fromWarehouseName}. Available: ${available}, requested: ${params.quantity}.`
      );
    }

    const toOnHand = toSnap.exists() ? Number(toSnap.data().stock_on_hand) || 0 : 0;
    const toReserved = toSnap.exists() ? Number(toSnap.data().stock_reserved) || 0 : 0;

    tx.set(
      fromRef,
      {
        warehouse_id: params.fromWarehouseId,
        product_id: params.productId,
        stock_on_hand: fromOnHand - params.quantity,
        stock_reserved: fromReserved,
        reorder_threshold: fromSnap.exists() ? Number(fromSnap.data().reorder_threshold) || 20 : 20,
        updated_at: now,
      },
      { merge: true }
    );

    tx.set(
      toRef,
      {
        warehouse_id: params.toWarehouseId,
        product_id: params.productId,
        stock_on_hand: toOnHand + params.quantity,
        stock_reserved: toReserved,
        reorder_threshold: toSnap.exists() ? Number(toSnap.data().reorder_threshold) || 20 : 20,
        updated_at: now,
      },
      { merge: true }
    );
  });

  await addDoc(collection(db, 'stock_transfers'), {
    transfer_code: transferCode,
    product_id: params.productId,
    product_title: params.productTitle,
    from_warehouse_id: params.fromWarehouseId,
    from_warehouse_name: params.fromWarehouseName,
    to_warehouse_id: params.toWarehouseId,
    to_warehouse_name: params.toWarehouseName,
    quantity: params.quantity,
    notes: params.notes || '',
    performed_by: params.actorId || '',
    performed_by_name: params.actorName || 'Staff',
    created_at: now,
  });

  return transferCode;
}

/**
 * Adjust stock up or down with a mandatory audit reason, logging to `stock_adjustments`.
 */
export async function adjustStock(params: {
  productId: string;
  productTitle: string;
  warehouseId: string;
  warehouseName: string;
  delta: number;
  reason: string;
  allowNegative?: boolean;
  actorId?: string;
  actorName?: string;
}): Promise<void> {
  if (params.delta === 0) throw new Error('Adjustment delta cannot be 0.');
  if (!params.reason.trim()) throw new Error('A reason is required for stock adjustments.');

  const db = getFirebaseDb();
  const invRef = await findInventoryRef(params.warehouseId, params.productId);
  const now = new Date().toISOString();

  let previousStock = 0;
  let newStock = 0;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(invRef);
    previousStock = snap.exists() ? Number(snap.data().stock_on_hand) || 0 : 0;
    const reserved = snap.exists() ? Number(snap.data().stock_reserved) || 0 : 0;
    newStock = previousStock + params.delta;

    if (!params.allowNegative && newStock < 0) {
      throw new Error(
        `Adjustment would make stock negative (${newStock}). Enable "Allow negative stock" in Settings if intended.`
      );
    }

    tx.set(
      invRef,
      {
        warehouse_id: params.warehouseId,
        product_id: params.productId,
        stock_on_hand: newStock,
        stock_reserved: reserved,
        reorder_threshold: snap.exists() ? Number(snap.data().reorder_threshold) || 20 : 20,
        updated_at: now,
      },
      { merge: true }
    );
  });

  await addDoc(collection(db, 'stock_adjustments'), {
    product_id: params.productId,
    product_title: params.productTitle,
    warehouse_id: params.warehouseId,
    warehouse_name: params.warehouseName,
    delta: params.delta,
    previous_stock: previousStock,
    new_stock: newStock,
    reason: params.reason.trim(),
    performed_by: params.actorId || '',
    performed_by_name: params.actorName || 'Staff',
    created_at: now,
  });
}

/**
 * Reserve stock when an order is created.
 * Respects `allowNegativeStock` from CompanySettings.
 */
export async function reserveOrderStock(
  warehouseId: string,
  items: OrderItem[],
  allowNegativeStock: boolean
): Promise<void> {
  if (!warehouseId || items.length === 0) return;
  const db = getFirebaseDb();
  const now = new Date().toISOString();

  for (const item of items) {
    if (!item.product_id || item.quantity <= 0) continue;
    const invRef = await findInventoryRef(warehouseId, item.product_id);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(invRef);
      const onHand = snap.exists() ? Number(snap.data().stock_on_hand) || 0 : 0;
      const reserved = snap.exists() ? Number(snap.data().stock_reserved) || 0 : 0;
      const available = onHand - reserved;

      if (!allowNegativeStock && available < item.quantity) {
        throw new Error(
          `Not enough stock for "${item.product_title || item.product_id}". Available: ${available}, needed: ${item.quantity}.`
        );
      }

      tx.set(
        invRef,
        {
          warehouse_id: warehouseId,
          product_id: item.product_id,
          stock_on_hand: onHand,
          stock_reserved: reserved + item.quantity,
          reorder_threshold: snap.exists() ? Number(snap.data().reorder_threshold) || 20 : 20,
          updated_at: now,
        },
        { merge: true }
      );
    });
  }
}

/**
 * Syncs stock when an order transitions to delivered_paid / transferred_to_bank
 * (deducts on_hand & clears reservation) or to failed_cancelled (releases reservation).
 */
export async function syncOrderStockOnStatusChange(
  order: Order,
  newStatus: OrderStatus
): Promise<{ stock_reserved?: boolean; stock_deducted?: boolean }> {
  const items = order.items || [];
  if (!order.warehouse_id || items.length === 0) return {};

  const db = getFirebaseDb();
  const now = new Date().toISOString();
  const isDelivered = newStatus === 'delivered_paid' || newStatus === 'transferred_to_bank';
  const isCancelled = newStatus === 'failed_cancelled';

  if (isDelivered && !order.stock_deducted) {
    for (const item of items) {
      if (!item.product_id || item.quantity <= 0) continue;
      const invRef = await findInventoryRef(order.warehouse_id, item.product_id);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(invRef);
        if (!snap.exists()) return;
        const onHand = Number(snap.data().stock_on_hand) || 0;
        const reserved = Number(snap.data().stock_reserved) || 0;
        tx.update(invRef, {
          stock_on_hand: onHand - item.quantity,
          stock_reserved: order.stock_reserved ? Math.max(0, reserved - item.quantity) : reserved,
          updated_at: now,
        });
      });
    }
    return { stock_reserved: false, stock_deducted: true };
  }

  if (isCancelled && (order.stock_reserved || order.stock_deducted)) {
    for (const item of items) {
      if (!item.product_id || item.quantity <= 0) continue;
      const invRef = await findInventoryRef(order.warehouse_id, item.product_id);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(invRef);
        if (!snap.exists()) return;
        const onHand = Number(snap.data().stock_on_hand) || 0;
        const reserved = Number(snap.data().stock_reserved) || 0;
        tx.update(invRef, {
          stock_on_hand: order.stock_deducted ? onHand + item.quantity : onHand,
          stock_reserved: order.stock_reserved ? Math.max(0, reserved - item.quantity) : reserved,
          updated_at: now,
        });
      });
    }
    return { stock_reserved: false, stock_deducted: false };
  }

  return {};
}

/** Transaction ID duplicate guard: prevents recording the same payment reference twice */
export async function checkDuplicatePaymentRef(reference: string): Promise<string | null> {
  const clean = reference.trim();
  if (!clean) return null;
  const db = getFirebaseDb();
  const snap = await getDocs(
    query(collection(db, 'orders'), where('payment_reference', '==', clean), limit(1))
  );
  if (!snap.empty) {
    return (snap.docs[0].data().order_code as string) || snap.docs[0].id;
  }
  return null;
}

/** Check if the same customer placed a similar order within the last 48 hours */
export async function checkPossibleDuplicateOrder(
  customerId: string,
  totalAmount: number
): Promise<boolean> {
  if (!customerId) return false;
  const db = getFirebaseDb();
  const snap = await getDocs(query(collection(db, 'orders'), where('customer_id', '==', customerId)));
  const recentOrders = snapshotToArray<Order>(snap);
  const cutoff = Date.now() - 48 * 60 * 60 * 1000;
  return recentOrders.some(
    (o) =>
      o.status !== 'failed_cancelled' &&
      new Date(o.created_at).getTime() >= cutoff &&
      Math.abs(Number(o.total_amount) - totalAmount) < 1
  );
}

/** Soft-delete an order into `deleted_orders` and restore any reserved/deducted stock */
export async function deleteOrderWithAudit(
  order: Order,
  actorName: string,
  reason?: string
): Promise<void> {
  const db = getFirebaseDb();
  const now = new Date().toISOString();

  // Release/restore stock first
  await syncOrderStockOnStatusChange(order, 'failed_cancelled');

  // Archive into deleted_orders
  await setDoc(doc(db, 'deleted_orders', order.id), {
    ...order,
    deleted_at: now,
    deleted_by: actorName,
    delete_reason: reason || 'Deleted by staff',
  });

  // Remove from active orders
  const { deleteDoc } = await import('firebase/firestore');
  await deleteDoc(doc(db, 'orders', order.id));
}

/** Open a clean, styled printable Invoice / Sales Receipt in a new browser window */
export function printOrderReceipt(order: Order, settings: CompanySettings): void {
  const curr = settings.currency_symbol || '₦';
  const accent = settings.invoice_accent_color || '#2563EB';
  const items = order.items && order.items.length > 0 ? order.items : [];
  const amountPaid = Number(order.amount_paid || 0);
  const balanceDue = Math.max(0, Number(order.total_amount || 0) - amountPaid);

  const itemsRows =
    items.length > 0
      ? items
          .map(
            (it) => `
        <tr>
          <td><strong>${escapeHtml(it.product_title || 'Product')}</strong>${
              it.product_sku ? `<div class="muted">${escapeHtml(it.product_sku)}</div>` : ''
            }</td>
          <td class="num">${it.quantity}</td>
          <td class="num">${curr}${Number(it.unit_price).toLocaleString()}</td>
          <td class="num">${curr}${Number(it.total_price).toLocaleString()}</td>
        </tr>`
          )
          .join('')
      : `<tr><td colspan="4" class="muted">Order subtotal</td></tr>`;

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(settings.invoice_title)} — ${escapeHtml(order.order_code)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0F172A; margin: 0; padding: 32px; background: #fff; }
    .wrap { max-width: 720px; margin: 0 auto; border: 1px solid #E2E8F0; border-radius: 12px; padding: 32px; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid ${accent}; padding-bottom: 18px; margin-bottom: 22px; }
    .logo { max-height: 52px; max-width: 180px; object-fit: contain; margin-bottom: 8px; }
    h1 { margin: 0; font-size: 20px; color: ${accent}; letter-spacing: 0.04em; }
    .company { font-size: 16px; font-weight: 800; }
    .muted { color: #64748B; font-size: 12px; margin-top: 3px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 24px; font-size: 13px; }
    .box { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 12px 14px; }
    .box-label { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.06em; color: #64748B; font-weight: 700; margin-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 13px; }
    th { text-align: left; padding: 10px 8px; background: #F1F5F9; border-bottom: 1px solid #CBD5E1; font-size: 11px; text-transform: uppercase; color: #475569; }
    td { padding: 10px 8px; border-bottom: 1px solid #E2E8F0; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .totals { width: 280px; margin-left: auto; font-size: 13px; }
    .totals div { display: flex; justify-content: space-between; padding: 5px 0; }
    .totals .grand { border-top: 2px solid #0F172A; margin-top: 6px; padding-top: 8px; font-size: 16px; font-weight: 800; color: ${accent}; }
    .bank { margin-top: 22px; padding: 12px 14px; border-radius: 8px; background: #EFF6FF; border: 1px solid #BFDBFE; font-size: 12px; }
    .foot { margin-top: 24px; padding-top: 14px; border-top: 1px dashed #CBD5E1; font-size: 11.5px; color: #64748B; text-align: center; }
    @media print { body { padding: 0; } .wrap { border: none; } }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="head">
      <div>
        ${settings.invoice_logo_url ? `<img class="logo" src="${settings.invoice_logo_url}" alt="Logo" />` : ''}
        <div class="company">${escapeHtml(settings.company_name)}</div>
        <div class="muted">${escapeHtml(settings.company_address)}</div>
        <div class="muted">${escapeHtml(settings.support_phone)} · ${escapeHtml(settings.support_email)}</div>
      </div>
      <div style="text-align:right">
        <h1>${escapeHtml(settings.invoice_title)}</h1>
        <div style="font-size:15px;font-weight:700;margin-top:6px;">#${escapeHtml(order.order_code)}</div>
        <div class="muted">Date: ${new Date(order.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
        <div class="muted">Status: ${escapeHtml(order.status.replace(/_/g, ' ').toUpperCase())}</div>
      </div>
    </div>

    <div class="grid">
      <div class="box">
        <div class="box-label">Billed / Delivered To</div>
        <div><strong>${escapeHtml(order.customer?.full_name || 'Customer')}</strong></div>
        <div class="muted">${escapeHtml(order.customer?.phone_number || '')}</div>
        <div class="muted">${escapeHtml(order.delivery_address || '')}${order.delivery_city ? `, ${escapeHtml(order.delivery_city)}` : ''}</div>
      </div>
      <div class="box">
        <div class="box-label">Fulfillment & Payment</div>
        <div><strong>Payment:</strong> ${escapeHtml((order.payment_method || '').replace(/_/g, ' '))}</div>
        <div class="muted">Fulfillment Hub: ${escapeHtml(order.warehouse?.name || 'Main Warehouse')}</div>
        ${order.delivery_time_window ? `<div class="muted">Window: ${escapeHtml(order.delivery_time_window)}</div>` : ''}
        ${order.payment_reference ? `<div class="muted">Ref: ${escapeHtml(order.payment_reference)}</div>` : ''}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th class="num">Qty</th>
          <th class="num">Unit Price</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>${itemsRows}</tbody>
    </table>

    <div class="totals">
      <div><span>Subtotal</span><span>${curr}${Number(order.subtotal || 0).toLocaleString()}</span></div>
      ${Number(order.discount_amount || 0) > 0 ? `<div><span>Discount</span><span>-${curr}${Number(order.discount_amount).toLocaleString()}</span></div>` : ''}
      <div><span>Delivery Fee</span><span>${curr}${Number(order.delivery_fee || 0).toLocaleString()}</span></div>
      <div class="grand"><span>Total</span><span>${curr}${Number(order.total_amount || 0).toLocaleString()}</span></div>
      ${amountPaid > 0 ? `<div><span>Amount Paid</span><span>${curr}${amountPaid.toLocaleString()}</span></div>` : ''}
      ${balanceDue > 0 ? `<div><strong>Balance Due</strong><strong>${curr}${balanceDue.toLocaleString()}</strong></div>` : ''}
    </div>

    ${
      settings.invoice_bank_account_number
        ? `<div class="bank">
            <strong>Bank Transfer Details:</strong> ${escapeHtml(settings.invoice_bank_name)} ·
            ${escapeHtml(settings.invoice_bank_account_name)} ·
            <strong>${escapeHtml(settings.invoice_bank_account_number)}</strong>
          </div>`
        : ''
    }

    <div class="foot">
      <div><strong>${escapeHtml(settings.invoice_footer_note)}</strong></div>
      <div style="margin-top:4px">${escapeHtml(settings.invoice_terms)}</div>
    </div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=820,height=920');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function updateInventoryReorderThreshold(
  inventoryItem: InventoryItem,
  newThreshold: number
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, 'inventory', inventoryItem.id), {
    reorder_threshold: Math.max(0, newThreshold),
    updated_at: new Date().toISOString(),
  });
}

/** Write an immutable audit trail entry into `audit_logs` */
export async function logAuditEvent(params: {
  action: string;
  entityType: string;
  entityId?: string;
  details?: string;
  userId?: string;
  userName?: string;
}): Promise<void> {
  try {
    const db = getFirebaseDb();
    await addDoc(collection(db, 'audit_logs'), {
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId || '',
      details: params.details || '',
      user_id: params.userId || '',
      user_name: params.userName || 'System',
      created_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Audit log write failed:', err);
  }
}
