import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb, hasAdminCredentials } from '@/lib/firebase/admin';
import { DEFAULT_COMPANY_SETTINGS } from '@/types/database';

export const dynamic = 'force-dynamic';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * GET /api/web-orders
 * Returns active products & public storefront settings for the hosted `/order` form.
 */
export async function GET() {
  try {
    if (!hasAdminCredentials()) {
      return NextResponse.json(
        {
          company: {
            company_name: DEFAULT_COMPANY_SETTINGS.company_name,
            currency_symbol: DEFAULT_COMPANY_SETTINGS.currency_symbol,
            default_delivery_fee: DEFAULT_COMPANY_SETTINGS.default_delivery_fee,
            invoice_accent_color: DEFAULT_COMPANY_SETTINGS.invoice_accent_color,
            support_phone: DEFAULT_COMPANY_SETTINGS.support_phone,
          },
          products: [],
        },
        { status: 200, headers: CORS_HEADERS }
      );
    }

    const db = getAdminDb();
    const [settingsSnap, prodSnap] = await Promise.all([
      db.collection('settings').doc('company').get(),
      db.collection('products').get(),
    ]);

    const settings = settingsSnap.exists
      ? { ...DEFAULT_COMPANY_SETTINGS, ...settingsSnap.data() }
      : DEFAULT_COMPANY_SETTINGS;

    const products = prodSnap.docs
      .map((d): Record<string, any> => ({ id: d.id, ...(d.data() as Record<string, any>) }))
      .filter((p) => !p.is_deleted && p.is_active !== false)
      .map((p) => ({
        id: p.id,
        sku: p.sku || '',
        title: p.title || 'Product',
        selling_price: Number(p.selling_price) || 0,
        description: p.description || '',
        image_url: p.image_url || '',
        category: p.category || '',
      }));

    return NextResponse.json(
      {
        company: {
          company_name: settings.company_name,
          currency_symbol: settings.currency_symbol,
          default_delivery_fee: Number(settings.default_delivery_fee) || 0,
          invoice_accent_color: settings.invoice_accent_color,
          invoice_logo_url: settings.invoice_logo_url || '',
          support_phone: settings.support_phone,
        },
        products,
      },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err: any) {
    console.error('[GET /api/web-orders Error]:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to load public catalog' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

/**
 * POST /api/web-orders
 * Public webhook / form ingestion endpoint for website order submissions.
 * Writes into `web_orders` in Firestore and flags unmatched SKUs with `needs_review: true`.
 */
export async function POST(req: NextRequest) {
  try {
    if (!hasAdminCredentials()) {
      return NextResponse.json(
        { error: 'Firebase Admin credentials are not configured on the server.' },
        { status: 500, headers: CORS_HEADERS }
      );
    }

    const body = await req.json();
    const customerName = String(body.customer_name || body.name || '').trim();
    const phoneNumber = String(body.phone_number || body.phone || '').trim();
    const deliveryAddress = String(body.delivery_address || body.address || '').trim();
    const deliveryCity = String(body.delivery_city || body.city || body.state || 'Lagos').trim();
    const deliveryState = String(body.delivery_state || body.state || deliveryCity).trim();
    const rawProductId = String(body.product_id || '').trim();
    const rawProductName = String(body.product_name || body.product || '').trim();
    const quantity = Math.max(1, parseInt(String(body.quantity || '1'), 10) || 1);
    const notes = String(body.notes || '').trim();
    const source = String(body.source || 'website_form').trim();

    if (!customerName || !phoneNumber || !deliveryAddress) {
      return NextResponse.json(
        { error: 'Customer name, phone number, and delivery address are required.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const db = getAdminDb();
    let matchedProduct: { id: string; title: string; selling_price: number } | null = null;

    if (rawProductId) {
      const pSnap = await db.collection('products').doc(rawProductId).get();
      if (pSnap.exists) {
        const d = pSnap.data() as Record<string, any>;
        matchedProduct = {
          id: pSnap.id,
          title: d.title || rawProductName || 'Product',
          selling_price: Number(d.selling_price) || 0,
        };
      }
    } else if (rawProductName) {
      const allProds = await db.collection('products').get();
      const lower = rawProductName.toLowerCase();
      for (const docSnap of allProds.docs) {
        const d = docSnap.data() as Record<string, any>;
        if (
          !d.is_deleted &&
          (String(d.title || '').toLowerCase() === lower ||
            String(d.sku || '').toLowerCase() === lower)
        ) {
          matchedProduct = {
            id: docSnap.id,
            title: d.title,
            selling_price: Number(d.selling_price) || 0,
          };
          break;
        }
      }
    }

    const needsReview = !matchedProduct;
    const unitPrice = matchedProduct ? matchedProduct.selling_price : Number(body.unit_price) || 0;
    const totalAmount = unitPrice * quantity;
    const now = new Date().toISOString();

    const docRef = await db.collection('web_orders').add({
      customer_name: customerName,
      phone_number: phoneNumber,
      delivery_address: deliveryAddress,
      delivery_city: deliveryCity,
      delivery_state: deliveryState,
      product_id: matchedProduct?.id || '',
      product_name: matchedProduct?.title || rawProductName || 'Unspecified Product',
      quantity,
      unit_price: unitPrice,
      total_amount: totalAmount,
      notes,
      source,
      status: 'pending_review',
      needs_review: needsReview,
      created_at: now,
    });

    return NextResponse.json(
      {
        success: true,
        id: docRef.id,
        needs_review: needsReview,
        message: 'Order received! Our team will confirm your delivery shortly.',
      },
      { status: 201, headers: CORS_HEADERS }
    );
  } catch (err: any) {
    console.error('[POST /api/web-orders Error]:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to submit web order' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
