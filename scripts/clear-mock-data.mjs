/**
 * EcomVaultt Commerce OS — Clear Mock Data Script
 * Deletes all documents from every Firestore collection except the Super Admin
 * profile in `profiles` (and keeps the Super Admin account in Firebase Auth).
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

  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (!projectId || !clientEmail || !privateKey) {
    console.error('❌ Missing Firebase Admin credentials in .env.local.');
    process.exit(1);
  }

  initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    projectId,
  });
}

async function deleteCollection(db, collectionRef, keepDocId = null) {
  const snap = await collectionRef.get();
  if (snap.empty) return 0;

  let deleted = 0;
  let batch = db.batch();
  let ops = 0;

  for (const docSnap of snap.docs) {
    if (keepDocId && docSnap.id === keepDocId) continue;
    batch.delete(docSnap.ref);
    deleted++;
    ops++;
    if (ops === 450) {
      await batch.commit();
      batch = db.batch();
      ops = 0;
    }
  }

  if (ops > 0) {
    await batch.commit();
  }
  return deleted;
}

async function clearMockData() {
  initAdmin();
  const auth = getAuth();
  const db = getFirestore();

  const adminEmail = 'admin@ecomvaultt.africa';
  const adminUser = await auth.getUserByEmail(adminEmail);
  console.log(`🔒 Preserving Super Admin: ${adminEmail} (uid: ${adminUser.uid})`);

  const collections = await db.listCollections();
  let totalDeleted = 0;

  for (const col of collections) {
    const keepId = col.id === 'profiles' ? adminUser.uid : null;
    const count = await deleteCollection(db, col, keepId);
    totalDeleted += count;
    console.log(`🧹 ${col.id}: deleted ${count} doc(s)${keepId ? ' (kept admin profile)' : ''}`);
  }

  console.log(`✅ Done! Cleared ${totalDeleted} mock document(s). Only the Super Admin login & profile remain.`);
}

clearMockData().catch((err) => {
  console.error('❌ Failed to clear mock data:', err);
  process.exit(1);
});
