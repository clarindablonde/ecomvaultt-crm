/**
 * EcomVaultt Commerce OS — Firebase Auth & Cloud Firestore Seed Script
 *
 * Usage:
 *   1. Fill in your Firebase Admin credentials in `.env.local`
 *   2. Run: `pnpm seed:firebase` (or `node scripts/seed-firebase.mjs`)
 */

import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

function loadEnvFile(fileName) {
  const filePath = path.resolve(process.cwd(), fileName);
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env');

function initAdmin() {
  if (getApps().length > 0) return;

  if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    const parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
    initializeApp({
      credential: cert(parsed),
      projectId: parsed.project_id || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    });
    return;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (!projectId || !clientEmail || !privateKey) {
    console.error(
      '❌ Missing Firebase Admin credentials. Please set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY in .env.local.'
    );
    process.exit(1);
  }

  initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    projectId,
  });
}

async function seed() {
  initAdmin();
  const auth = getAuth();
  const db = getFirestore();
  const now = new Date().toISOString();

  console.log('🚀 Seeding EcomVaultt Commerce OS into Firebase...');

  // 1. Seed Initial Super Admin in Firebase Auth + profiles
  const adminEmail = 'admin@ecomvaultt.africa';
  const adminPassword = 'AdminPassword2026!';
  const adminDisplayName = 'Clarinda O. (Super Admin)';

  let adminUid;
  try {
    const existing = await auth.getUserByEmail(adminEmail);
    adminUid = existing.uid;
    console.log(`ℹ️  Super Admin already exists in Firebase Auth (${adminEmail})`);
  } catch (err) {
    if (err.code === 'auth/user-not-found') {
      const created = await auth.createUser({
        email: adminEmail,
        password: adminPassword,
        displayName: adminDisplayName,
        emailVerified: true,
      });
      adminUid = created.uid;
      console.log(`✅ Created Super Admin in Firebase Auth (${adminEmail} / ${adminPassword})`);
    } else {
      throw err;
    }
  }

  await auth.setCustomUserClaims(adminUid, { role: 'super_admin' });
  await db.collection('profiles').doc(adminUid).set(
    {
      full_name: adminDisplayName,
      role: 'super_admin',
      avatar_code: 'CL',
      avatar_color: 'a2',
      phone_number: '+234 802 000 0001',
      is_online: true,
      last_seen_at: now,
      created_at: now,
      updated_at: now,
    },
    { merge: true }
  );

  const batch = db.batch();

  // 2. Warehouses
  const warehouses = [
    {
      id: '11111111-1111-1111-1111-111111111101',
      name: 'Lagos (Ikeja)',
      code: 'LOS-IKJ',
      state_city: 'Lagos',
      address: '12 Allen Avenue, Ikeja, Lagos',
      is_active: true,
      created_at: now,
    },
    {
      id: '11111111-1111-1111-1111-111111111102',
      name: 'Abuja (Wuse II)',
      code: 'ABJ-WUS',
      state_city: 'Abuja',
      address: 'Plot 42 Aminu Kano Crescent, Wuse II, Abuja',
      is_active: true,
      created_at: now,
    },
    {
      id: '11111111-1111-1111-1111-111111111103',
      name: 'Port Harcourt (GRA)',
      code: 'PH-GRA',
      state_city: 'Rivers',
      address: '18 Tombia Street, GRA Phase 2, Port Harcourt',
      is_active: true,
      created_at: now,
    },
    {
      id: '11111111-1111-1111-1111-111111111104',
      name: 'Accra (Ghana)',
      code: 'ACC-GH',
      state_city: 'Greater Accra',
      address: 'Spintex Road, Accra',
      is_active: true,
      created_at: now,
    },
  ];
  for (const { id, ...data } of warehouses) {
    batch.set(db.collection('warehouses').doc(id), data, { merge: true });
  }

  // 3. Products
  const products = [
    {
      id: '22222222-2222-2222-2222-222222222201',
      sku: 'SKU-SRS-01',
      title: 'Skin Repair Set',
      description: 'Full set with repair serum, night cream and cleanser. NAFDAC approved.',
      selling_price: 48500,
      cost_price: 22000,
      nafdac_reg_number: 'NAFDAC-04-8921',
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: '22222222-2222-2222-2222-222222222202',
      sku: 'SKU-DW-02',
      title: 'Duchess White Luxury Cream',
      description: 'Advanced brightening and glow maintenance cream.',
      selling_price: 38000,
      cost_price: 16500,
      nafdac_reg_number: 'NAFDAC-04-7714',
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: '22222222-2222-2222-2222-222222222203',
      sku: 'SKU-RNS-03',
      title: 'Radiance Night Serum',
      description: 'Intensive hyaluronic and vitamin complex for overnight repair.',
      selling_price: 28000,
      cost_price: 11500,
      nafdac_reg_number: 'NAFDAC-04-9910',
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: '22222222-2222-2222-2222-222222222204',
      sku: 'SKU-GS-04',
      title: 'Glow Clarifying Soap',
      description: 'Gentle exfoliating botanical cleansing bar.',
      selling_price: 6500,
      cost_price: 2500,
      nafdac_reg_number: 'NAFDAC-04-3320',
      is_active: true,
      created_at: now,
      updated_at: now,
    },
  ];
  for (const { id, ...data } of products) {
    batch.set(db.collection('products').doc(id), data, { merge: true });
  }

  // 4. Inventory
  const inventory = [
    {
      id: 'inv-los-srs',
      warehouse_id: '11111111-1111-1111-1111-111111111101',
      product_id: '22222222-2222-2222-2222-222222222201',
      stock_on_hand: 340,
      stock_reserved: 15,
      reorder_threshold: 50,
      updated_at: now,
    },
    {
      id: 'inv-los-dw',
      warehouse_id: '11111111-1111-1111-1111-111111111101',
      product_id: '22222222-2222-2222-2222-222222222202',
      stock_on_hand: 210,
      stock_reserved: 8,
      reorder_threshold: 40,
      updated_at: now,
    },
    {
      id: 'inv-abj-srs',
      warehouse_id: '11111111-1111-1111-1111-111111111102',
      product_id: '22222222-2222-2222-2222-222222222201',
      stock_on_hand: 180,
      stock_reserved: 5,
      reorder_threshold: 30,
      updated_at: now,
    },
    {
      id: 'inv-ph-srs',
      warehouse_id: '11111111-1111-1111-1111-111111111103',
      product_id: '22222222-2222-2222-2222-222222222201',
      stock_on_hand: 95,
      stock_reserved: 2,
      reorder_threshold: 25,
      updated_at: now,
    },
  ];
  for (const { id, ...data } of inventory) {
    batch.set(db.collection('inventory').doc(id), data, { merge: true });
  }

  // 5. Customers
  const customers = [
    {
      id: '33333333-3333-3333-3333-333333333301',
      full_name: 'Adaeze Okafor',
      phone_number: '+2348034521187',
      instagram_handle: '@adaeze.glow',
      delivery_address: 'Plot 14 Admiralty Way, Lekki Phase 1',
      city: 'Lekki',
      state: 'Lagos',
      health_score: 86,
      tags: ['loyal', 'ready_to_buy'],
      source_channel: 'instagram',
      lifetime_orders: 7,
      lifetime_spend: 412300,
      created_at: now,
      updated_at: now,
    },
    {
      id: '33333333-3333-3333-3333-333333333302',
      full_name: 'Ibrahim Musa',
      phone_number: '+2348021123456',
      delivery_address: 'Block 4, Flat 2, Wuse Zone 4',
      city: 'Wuse',
      state: 'Abuja',
      health_score: 92,
      tags: ['loyal'],
      source_channel: 'facebook',
      lifetime_orders: 4,
      lifetime_spend: 280000,
      created_at: now,
      updated_at: now,
    },
    {
      id: '33333333-3333-3333-3333-333333333303',
      full_name: 'Chioma Eze',
      phone_number: '+2348098765432',
      delivery_address: '7 Tombia Extension, GRA',
      city: 'GRA',
      state: 'Rivers',
      health_score: 70,
      tags: ['at_risk'],
      source_channel: 'tiktok',
      lifetime_orders: 3,
      lifetime_spend: 165000,
      created_at: now,
      updated_at: now,
    },
    {
      id: '33333333-3333-3333-3333-333333333304',
      full_name: 'Tunde Bakare',
      phone_number: '+2348076543210',
      delivery_address: '18 Toyin Street, Ikeja',
      city: 'Ikeja',
      state: 'Lagos',
      health_score: 78,
      tags: ['follow_up'],
      source_channel: 'whatsapp',
      lifetime_orders: 2,
      lifetime_spend: 95000,
      created_at: now,
      updated_at: now,
    },
    {
      id: '33333333-3333-3333-3333-333333333305',
      full_name: 'Fatima Bello',
      phone_number: '+2348123456789',
      instagram_handle: '@fatima.bello',
      delivery_address: 'Nassarawa GRA',
      city: 'Kano',
      state: 'Kano',
      health_score: 95,
      tags: ['vip'],
      source_channel: 'instagram',
      lifetime_orders: 11,
      lifetime_spend: 740000,
      created_at: now,
      updated_at: now,
    },
  ];
  for (const { id, ...data } of customers) {
    batch.set(db.collection('customers').doc(id), data, { merge: true });
  }

  // 6. Orders
  const orders = [
    {
      id: '44444444-4444-4444-4444-444444444401',
      order_code: 'EV-4821',
      customer_id: '33333333-3333-3333-3333-333333333301',
      warehouse_id: '11111111-1111-1111-1111-111111111101',
      status: 'out_for_delivery',
      payment_method: 'cod_cash',
      payment_status: 'pending',
      subtotal: 86500,
      discount_amount: 0,
      delivery_fee: 0,
      total_amount: 86500,
      delivery_address: 'Plot 14 Admiralty Way, Lekki Phase 1',
      delivery_city: 'Lekki',
      delivery_state: 'Lagos',
      created_at: now,
      updated_at: now,
    },
    {
      id: '44444444-4444-4444-4444-444444444402',
      order_code: 'EV-4820',
      customer_id: '33333333-3333-3333-3333-333333333302',
      warehouse_id: '11111111-1111-1111-1111-111111111102',
      status: 'delivered_paid',
      payment_method: 'cod_cash',
      payment_status: 'holding_by_dispatcher',
      subtotal: 142000,
      discount_amount: 0,
      delivery_fee: 0,
      total_amount: 142000,
      delivery_address: 'Block 4, Flat 2, Wuse Zone 4',
      delivery_city: 'Wuse',
      delivery_state: 'Abuja',
      created_at: new Date(Date.now() - 86400000).toISOString(),
      updated_at: now,
    },
    {
      id: '44444444-4444-4444-4444-444444444403',
      order_code: 'EV-4819',
      customer_id: '33333333-3333-3333-3333-333333333303',
      warehouse_id: '11111111-1111-1111-1111-111111111103',
      status: 'delivered_paid',
      payment_method: 'cod_transfer',
      payment_status: 'transferred_to_bank',
      subtotal: 58000,
      discount_amount: 0,
      delivery_fee: 0,
      total_amount: 58000,
      delivery_address: '7 Tombia Extension, GRA',
      delivery_city: 'GRA',
      delivery_state: 'Rivers',
      created_at: new Date(Date.now() - 172800000).toISOString(),
      updated_at: now,
    },
    {
      id: '44444444-4444-4444-4444-444444444404',
      order_code: 'EV-4818',
      customer_id: '33333333-3333-3333-3333-333333333304',
      warehouse_id: '11111111-1111-1111-1111-111111111101',
      status: 'awaiting_dispatch',
      payment_method: 'cod_cash',
      payment_status: 'pending',
      subtotal: 210400,
      discount_amount: 0,
      delivery_fee: 0,
      total_amount: 210400,
      delivery_address: '18 Toyin Street, Ikeja',
      delivery_city: 'Ikeja',
      delivery_state: 'Lagos',
      created_at: new Date(Date.now() - 259200000).toISOString(),
      updated_at: now,
    },
    {
      id: '44444444-4444-4444-4444-444444444405',
      order_code: 'EV-4817',
      customer_id: '33333333-3333-3333-3333-333333333305',
      warehouse_id: '11111111-1111-1111-1111-111111111102',
      status: 'failed_unreachable',
      payment_method: 'cod_cash',
      payment_status: 'pending',
      subtotal: 74900,
      discount_amount: 0,
      delivery_fee: 0,
      total_amount: 74900,
      delivery_address: 'Nassarawa GRA',
      delivery_city: 'Kano',
      delivery_state: 'Kano',
      created_at: new Date(Date.now() - 345600000).toISOString(),
      updated_at: now,
    },
  ];
  for (const { id, ...data } of orders) {
    batch.set(db.collection('orders').doc(id), data, { merge: true });
  }

  // 7. Sample Conversation & Messages
  batch.set(
    db.collection('conversations').doc('conv-adaeze'),
    {
      customer_id: '33333333-3333-3333-3333-333333333301',
      channel: 'whatsapp',
      external_chat_id: '+2348034521187',
      last_message: 'Hi! Please confirm if my Skin Repair Set will arrive before 4 PM today.',
      last_message_at: now,
      unread_count: 1,
      priority_flag: 'ready_to_buy',
      created_at: now,
    },
    { merge: true }
  );

  batch.set(
    db.collection('messages').doc('msg-adaeze-1'),
    {
      conversation_id: 'conv-adaeze',
      sender_type: 'customer',
      body: 'Hi! Please confirm if my Skin Repair Set will arrive before 4 PM today.',
      is_voice_note: false,
      is_edited: false,
      created_at: now,
    },
    { merge: true }
  );

  // 8. Expenses
  const expenses = [
    {
      id: 'exp-1092',
      code: 'EXP-1092',
      title: 'Dispatch Rider Fuel Allowance & Bike Maintenance (Lagos Mainland)',
      category: 'logistics',
      amount: 85000,
      paid_via: 'Zenith Corporate Transfer',
      recorded_by: 'Clarinda O.',
      status: 'approved',
      expense_date: now,
      created_at: now,
    },
    {
      id: 'exp-1091',
      code: 'EXP-1091',
      title: 'Custom Clarinda Blonde Holographic Bubble Mailers (x2,500 units)',
      category: 'packaging',
      amount: 320000,
      paid_via: 'Access Bank OPEX',
      recorded_by: 'Admin Ops',
      status: 'approved',
      expense_date: now,
      created_at: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'exp-1090',
      code: 'EXP-1090',
      title: 'Meta Ads Manager Campaign (WhatsApp Click-to-Chat Scaling)',
      category: 'marketing',
      amount: 450000,
      paid_via: 'USD Virtual Card',
      recorded_by: 'Growth Lead',
      status: 'approved',
      expense_date: now,
      created_at: new Date(Date.now() - 172800000).toISOString(),
    },
    {
      id: 'exp-1089',
      code: 'EXP-1089',
      title: 'Abuja Regional Fulfillment Hub Backup Generator Diesel (150L)',
      category: 'warehousing',
      amount: 195000,
      paid_via: 'Petty Cash',
      recorded_by: 'Hub Supervisor',
      status: 'approved',
      expense_date: now,
      created_at: new Date(Date.now() - 259200000).toISOString(),
    },
  ];
  for (const { id, ...data } of expenses) {
    batch.set(db.collection('expenses').doc(id), data, { merge: true });
  }

  // 9. Marketing Campaigns & Promo Codes
  const campaigns = [
    {
      id: 'camp-black-friday',
      name: 'Black Friday VIP Early Access (Royal Velvet Bundle)',
      channel: 'WhatsApp Broadcast',
      audience_size: 1420,
      delivery_rate: '98.6%',
      click_rate: '34.2%',
      orders_generated: 86,
      revenue: 3096000,
      status: 'active',
      created_at: now,
    },
    {
      id: 'camp-abuja-free',
      name: 'Abuja Free Delivery Weekend Flash Blast',
      channel: 'WhatsApp Broadcast',
      audience_size: 840,
      delivery_rate: '99.1%',
      click_rate: '28.5%',
      orders_generated: 42,
      revenue: 1512000,
      status: 'completed',
      created_at: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'camp-abandoned-cart',
      name: 'Abandoned Cart 2-Hour Recovery Automation',
      channel: 'WhatsApp Broadcast',
      audience_size: 310,
      delivery_rate: '97.4%',
      click_rate: '41.0%',
      orders_generated: 58,
      revenue: 2088000,
      status: 'active',
      created_at: new Date(Date.now() - 172800000).toISOString(),
    },
  ];
  for (const { id, ...data } of campaigns) {
    batch.set(db.collection('marketing_campaigns').doc(id), data, { merge: true });
  }

  const promos = [
    {
      id: 'promo-vip10',
      code: 'VIP10',
      discount_type: 'percentage',
      discount_value: 10,
      description: '10% Off Orders over ₦50,000 for VIP Customers',
      min_order_amount: 50000,
      usage_count: 68,
      is_active: true,
      created_at: now,
    },
    {
      id: 'promo-abujafree',
      code: 'ABUJAFREE',
      discount_type: 'fixed',
      discount_value: 3500,
      description: 'Free Delivery Discount in Abuja Regional Hub',
      min_order_amount: 30000,
      usage_count: 42,
      is_active: true,
      created_at: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'promo-welcome5',
      code: 'WELCOME5',
      discount_type: 'percentage',
      discount_value: 5,
      description: '5% Off First-Time Customer Orders',
      min_order_amount: 20000,
      usage_count: 115,
      is_active: true,
      created_at: new Date(Date.now() - 172800000).toISOString(),
    },
  ];
  for (const { id, ...data } of promos) {
    batch.set(db.collection('promo_codes').doc(id), data, { merge: true });
  }

  // 10. Discussion Channels & Messages
  const channels = [
    { id: 'general-ops', name: 'general-ops', description: 'Company announcements & general staff updates', created_at: now },
    { id: 'dispatch-alerts', name: 'dispatch-alerts', description: 'Rider delays, failed addresses & transit notes', created_at: now },
    { id: 'vip-escalations', name: 'vip-escalations', description: 'High-value customer requests & urgent changes', created_at: now },
    { id: 'shift-handover', name: 'shift-handover', description: 'Morning / evening sales rep order handovers', created_at: now },
  ];
  for (const { id, ...data } of channels) {
    batch.set(db.collection('discussion_channels').doc(id), data, { merge: true });
  }

  const discussionMessages = [
    {
      id: 'dmsg-1',
      channel_id: 'dispatch-alerts',
      author: 'Tunde Dispatch',
      author_role: 'Lagos Fleet Lead',
      avatar_color: 'a2',
      content: '🚨 Notice: Heavy traffic along Lekki-Epe expressway due to road maintenance. Riders assigned to Ajah and Sangotedo deliveries might experience a 30-45 minute delay.',
      is_pinned: true,
      created_at: new Date(Date.now() - 3600000).toISOString(),
    },
    {
      id: 'dmsg-2',
      channel_id: 'dispatch-alerts',
      author: 'Clarinda O.',
      author_role: 'Administrator',
      avatar_color: 'a1',
      content: 'Thanks for the update Tunde. Please let customer service know so we can send proactive WhatsApp notifications to the 6 customers in that delivery zone.',
      is_pinned: false,
      created_at: new Date(Date.now() - 1800000).toISOString(),
    },
  ];
  for (const { id, ...data } of discussionMessages) {
    batch.set(db.collection('discussion_messages').doc(id), data, { merge: true });
  }

  // 11. Knowledge Base Articles
  const articles = [
    {
      id: 'kb-dispatch-sop',
      title: 'Standard Operating Procedure: Rider Same-Day Dispatch & Delivery Escalations',
      category: 'logistics',
      excerpt: 'Detailed workflow for assigning orders to Lagos and Abuja hubs, handling uncontactable customers, and recording delivery attempts.',
      content:
        '1. Order Verification: Before dispatching any rider, confirm customer availability by calling 30 minutes prior to departure.\n2. In-Transit Delays: If a customer does not pick up at the location after 3 attempts, rider must log a "Delivery Attempt Failed" status in the Clarinda OS Dispatch portal.\n3. Package Handover: Cash-On-Delivery packages must only be handed over after physical cash or instant bank transfer confirmation. Never leave parcels on promise to transfer later.',
      read_time: '4 min read',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'kb-cod-reconciliation',
      title: 'Cash-on-Delivery (COD) Reconciliation & Daily Bank Remittance Policy',
      category: 'finance',
      excerpt: 'Accounting controls for auditing cash held by dispatchers and confirming remittance into Zenith/Access accounts.',
      content:
        '1. Daily Cash Drop: All riders must remit cash collected from delivered COD orders before 6:30 PM daily at their respective warehouse hub.\n2. Bank Transfer Verification: For customers paying via bank transfer on delivery, riders must demand payment receipt with valid session ID, confirmed by warehouse finance officer.\n3. Audit Clearance: Once funds reflect in corporate bank statement, mark order as "Verified in Bank" in the Payments module.',
      read_time: '3 min read',
      created_at: new Date(Date.now() - 86400000).toISOString(),
      updated_at: now,
    },
    {
      id: 'kb-whatsapp-scripts',
      title: 'WhatsApp Sales Scripts: Handling Objections on Delivery Fees & Pricing',
      category: 'sales',
      excerpt: 'High-converting objection handling playbooks for customer service representatives when closing WhatsApp leads.',
      content:
        '1. Objection: "Is delivery free to Port Harcourt?"\nResponse: "Hello lovely! All Lagos orders qualify for subsidised ₦2,000 same-day dispatch. For Port Harcourt, we offer insured air cargo at ₦3,500. However, if you purchase our Royal Velvet Suite Duo today, we cover your delivery 100% free!"\n\n2. Objection: "Can I pay after testing the fragrance?"\nResponse: "Our products arrive factory sealed with holographic authenticity seals. You can inspect the intact packaging upon delivery with our dedicated rider before settling your payment!"',
      read_time: '5 min read',
      created_at: new Date(Date.now() - 172800000).toISOString(),
      updated_at: now,
    },
    {
      id: 'kb-damaged-goods',
      title: 'Damaged Goods & Return Replacement Guidelines',
      category: 'policy',
      excerpt: 'Customer satisfaction protocol for transit damage, broken perfume atomizers, and exchange authorization.',
      content:
        '1. Reporting Window: Customers must notify customer support with photo/video evidence within 24 hours of package receipt.\n2. Immediate Replacement: For verified transit leaks or broken glass, dispatch replacement immediately from the nearest regional warehouse hub at company expense.\n3. Reverse Logistics: The rider collects the damaged unit for quality inspection logging.',
      read_time: '3 min read',
      created_at: new Date(Date.now() - 259200000).toISOString(),
      updated_at: now,
    },
  ];
  for (const { id, ...data } of articles) {
    batch.set(db.collection('knowledge_articles').doc(id), data, { merge: true });
  }

  // 12. Staff Roster
  const roster = [
    { id: 'staff-clarinda', name: 'Clarinda O.', role: 'Managing Director & Founder', department: 'Executive', hub: 'Lagos Headquarters', phone: '+234 802 000 0001', status: 'Active', rating: 5.0, avatar_color: 'a1', created_at: now },
    { id: 'staff-tunde', name: 'Tunde Babalola', role: 'Lead Dispatch Rider', department: 'Logistics', hub: 'Lagos Island & Lekki Phase 1', phone: '+234 803 441 9021', status: 'On Delivery', rating: 4.9, avatar_color: 'a2', created_at: now },
    { id: 'staff-sarah', name: 'Sarah Adekunle', role: 'Senior WhatsApp Sales Specialist', department: 'Sales', hub: 'Lagos HQ / Remote', phone: '+234 812 559 1042', status: 'Active', rating: 4.8, avatar_color: 'a4', created_at: now },
    { id: 'staff-emeka', name: 'Emeka Nwosu', role: 'Abuja Regional Hub Supervisor', department: 'Operations', hub: 'Abuja Capital Hub (Wuse 2)', phone: '+234 901 883 2291', status: 'Active', rating: 4.9, avatar_color: 'a3', created_at: now },
    { id: 'staff-musa', name: 'Musa Ibrahim', role: 'Express Dispatch Rider', department: 'Logistics', hub: 'Abuja Capital Hub (Wuse & Garki)', phone: '+234 809 112 4003', status: 'On Delivery', rating: 4.7, avatar_color: 'a2', created_at: now },
    { id: 'staff-fatima', name: 'Fatima Sanusi', role: 'Customer Care & Retention Rep', department: 'Sales', hub: 'Port Harcourt Hub', phone: '+234 703 661 8890', status: 'Active', rating: 4.8, avatar_color: 'a3', created_at: now },
  ];
  for (const { id, ...data } of roster) {
    batch.set(db.collection('staff_roster').doc(id), data, { merge: true });
  }

  await batch.commit();

  console.log('✅ Firestore collections seeded successfully!');
  console.log('   Super Admin Login: admin@ecomvaultt.africa / AdminPassword2026!');
}

seed().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
