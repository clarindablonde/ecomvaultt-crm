import {
  collection,
  doc,
  getDoc,
  getDocs,
  updateDoc,
  query,
  type QuerySnapshot,
  type DocumentSnapshot,
  type DocumentData,
  Timestamp,
} from 'firebase/firestore';
import { getFirebaseDb } from './client';
import type {
  Customer,
  Warehouse,
  Product,
  Order,
  OrderStatus,
  InventoryItem,
  Conversation,
} from '@/types/database';

/**
 * Recursively converts Firestore Timestamps into ISO strings so UI components
 * receive plain JSON-serializable values.
 */
function convertTimestamps(value: unknown): unknown {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (Array.isArray(value)) {
    return value.map(convertTimestamps);
  }
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const normalized: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      normalized[k] = convertTimestamps(v);
    }
    return normalized;
  }
  return value;
}

export function docToData<T extends { id: string }>(snap: DocumentSnapshot<DocumentData>): T | null {
  if (!snap.exists()) return null;
  const raw = convertTimestamps(snap.data()) as Record<string, unknown>;
  return {
    ...raw,
    id: snap.id,
  } as T;
}

export function snapshotToArray<T extends { id: string }>(snap: QuerySnapshot<DocumentData>): T[] {
  return snap.docs.map((d) => {
    const raw = convertTimestamps(d.data()) as Record<string, unknown>;
    return {
      ...raw,
      id: d.id,
    } as T;
  });
}

export function toLookupMap<T extends { id: string }>(items: T[]): Record<string, T> {
  const map: Record<string, T> = {};
  for (const item of items) {
    map[item.id] = item;
  }
  return map;
}

export function enrichOrders(
  orders: Order[],
  customersMap: Record<string, Customer>,
  warehousesMap?: Record<string, Warehouse>
): Order[] {
  return orders.map((order) => ({
    ...order,
    customer: customersMap[order.customer_id] || order.customer,
    warehouse: warehousesMap ? warehousesMap[order.warehouse_id] || order.warehouse : order.warehouse,
  }));
}

export function enrichConversations(
  conversations: Conversation[],
  customersMap: Record<string, Customer>
): Conversation[] {
  return conversations.map((conv) => ({
    ...conv,
    customer: customersMap[conv.customer_id] || conv.customer,
  }));
}

export function enrichInventory(
  items: InventoryItem[],
  productsMap: Record<string, Product>,
  warehousesMap?: Record<string, Warehouse>
): InventoryItem[] {
  return items.map((item) => ({
    ...item,
    product: productsMap[item.product_id] || item.product,
    warehouse: warehousesMap ? warehousesMap[item.warehouse_id] || item.warehouse : item.warehouse,
  }));
}

/**
 * Replaces the PostgreSQL trigger `sync_customer_metrics_on_order`:
 * When an order transitions into `delivered_paid`, increments the customer's
 * lifetime_orders, lifetime_spend, sets last_purchase_date, and promotes
 * 'new_customer' tag to 'loyal'.
 */
export async function syncCustomerMetricsOnOrderDelivered(
  order: Pick<Order, 'customer_id' | 'total_amount'>,
  previousStatus: OrderStatus | undefined,
  newStatus: OrderStatus
): Promise<void> {
  if (newStatus !== 'delivered_paid' || previousStatus === 'delivered_paid') {
    return;
  }
  if (!order.customer_id) return;

  const db = getFirebaseDb();
  const customerRef = doc(db, 'customers', order.customer_id);
  const snap = await getDoc(customerRef);
  if (!snap.exists()) return;

  const customer = snap.data() as Partial<Customer>;
  const existingTags = Array.isArray(customer.tags) ? customer.tags : [];
  const nextTags = Array.from(
    new Set([...existingTags.filter((t) => t !== 'new_customer'), 'loyal'])
  );

  await updateDoc(customerRef, {
    lifetime_orders: (Number(customer.lifetime_orders) || 0) + 1,
    lifetime_spend: (Number(customer.lifetime_spend) || 0) + (Number(order.total_amount) || 0),
    last_purchase_date: new Date().toISOString(),
    tags: nextTags,
    updated_at: new Date().toISOString(),
  });
}

export async function fetchCollection<T extends { id: string }>(collectionName: string): Promise<T[]> {
  const db = getFirebaseDb();
  const snap = await getDocs(query(collection(db, collectionName)));
  return snapshotToArray<T>(snap);
}
