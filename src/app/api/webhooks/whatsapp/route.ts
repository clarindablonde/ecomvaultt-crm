import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

// WhatsApp Verify Token for Meta Webhook setup
const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN || 'ecomvaultt_cb_secret_token_live';

/**
 * 1. Webhook Verification (Meta WhatsApp Cloud API Handshake)
 * Meta makes a GET request with hub.mode, hub.verify_token, and hub.challenge
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);

  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('[WhatsApp Webhook] Handshake verified successfully with Meta');
    return new NextResponse(challenge, { status: 200 });
  }

  return new NextResponse('Forbidden', { status: 403 });
}

/**
 * 2. Inbound Message Handler
 * Meta posts inbound customer WhatsApp messages here in real time.
 * We extract the sender's phone, name, and message, match or create
 * the customer and conversation in Cloud Firestore, and insert the message.
 * This instantly triggers Firestore onSnapshot listeners in /inbox.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Verify WhatsApp message payload structure
    const entry = body.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;
    const messageData = value?.messages?.[0];

    if (!messageData) {
      // Could be a status receipt (delivered, read), acknowledge with 200 OK
      return NextResponse.json({ status: 'ignored_or_status_ack' }, { status: 200 });
    }

    const fromPhone = messageData.from; // e.g. "2348030000000"
    const formattedPhone = fromPhone.startsWith('+') ? fromPhone : `+${fromPhone}`;
    const contactProfile = value?.contacts?.[0]?.profile?.name || 'WhatsApp Customer';
    const messageText =
      messageData.text?.body ||
      (messageData.type === 'image' ? '[Customer sent an image]' : '[Customer sent media]');

    console.log(`[WhatsApp Inbound] Received message from ${formattedPhone}: "${messageText}"`);

    const db = getAdminDb();
    const now = new Date().toISOString();

    // 1. Find or create customer by phone number
    const custSnap = await db
      .collection('customers')
      .where('phone_number', '==', formattedPhone)
      .limit(1)
      .get();

    let customerId: string;
    if (!custSnap.empty) {
      customerId = custSnap.docs[0].id;
    } else {
      const newCustomerRef = await db.collection('customers').add({
        full_name: contactProfile,
        phone_number: formattedPhone,
        source_channel: 'whatsapp',
        health_score: 85,
        tags: ['new_lead', 'whatsapp'],
        lifetime_orders: 0,
        lifetime_spend: 0,
        created_at: now,
        updated_at: now,
      });
      customerId = newCustomerRef.id;
    }

    // 2. Find or create active conversation for this customer
    const convSnap = await db
      .collection('conversations')
      .where('customer_id', '==', customerId)
      .limit(1)
      .get();

    let conversationId: string;
    if (convSnap.empty) {
      const newConvRef = await db.collection('conversations').add({
        customer_id: customerId,
        channel: 'whatsapp',
        external_chat_id: formattedPhone,
        last_message: messageText,
        last_message_at: now,
        unread_count: 1,
        priority_flag: 'ready_to_buy',
        created_at: now,
      });
      conversationId = newConvRef.id;
    } else {
      const convDoc = convSnap.docs[0];
      conversationId = convDoc.id;
      const currentUnread = Number(convDoc.data().unread_count) || 0;

      await convDoc.ref.update({
        last_message: messageText,
        last_message_at: now,
        unread_count: currentUnread + 1,
      });
    }

    // 3. Insert inbound message into Firestore
    await db.collection('messages').add({
      conversation_id: conversationId,
      sender_type: 'customer',
      body: messageText,
      is_voice_note: messageData.type === 'audio',
      is_edited: false,
      created_at: now,
    });

    return NextResponse.json({ success: true, message: 'Message routed to live inbox' }, { status: 200 });
  } catch (err: any) {
    console.error('[WhatsApp Webhook Error]:', err);
    return NextResponse.json({ error: err.message || 'Webhook processing failed' }, { status: 500 });
  }
}
