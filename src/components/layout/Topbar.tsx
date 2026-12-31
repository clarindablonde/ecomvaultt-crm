'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Bell,
  Menu,
  Clock,
  Moon,
  Sun,
  LogIn,
  LogOut,
  AlertTriangle,
  Globe,
  PhoneCall,
  Receipt,
  ShoppingBag,
  Users,
  Package,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import { snapshotToArray } from '@/lib/firebase/firestore';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import type {
  AttendanceRecord,
  Customer,
  Expense,
  FollowUpItem,
  InventoryItem,
  Order,
  Product,
  WebOrderSubmission,
} from '@/types/database';

interface TopbarProps {
  onToggleSidebar: () => void;
}

interface SearchHit {
  type: 'order' | 'customer' | 'product';
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export function Topbar({ onToggleSidebar }: TopbarProps) {
  const { theme, toggleTheme } = useTheme();
  const { profile } = useAuth();
  const [showNotif, setShowNotif] = useState(false);

  // Live Clock-in state
  const [todayShift, setTodayShift] = useState<AttendanceRecord | null>(null);
  const [clockBusy, setClockBusy] = useState(false);

  // Live Alert counts
  const [lowStockCount, setLowStockCount] = useState(0);
  const [pendingWebCount, setPendingWebCount] = useState(0);
  const [dueFollowUpCount, setDueFollowUpCount] = useState(0);
  const [pendingExpCount, setPendingExpCount] = useState(0);

  // Global Search state
  const [searchText, setSearchText] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchIndex, setSearchIndex] = useState<SearchHit[]>([]);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const todayStr = new Date().toISOString().slice(0, 10);

  // Keyboard shortcut: Cmd+K or Ctrl+K to focus global search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth <= 900) {
          setMobileSearchOpen(true);
          if (searchIndex.length === 0) loadSearchIndex();
        } else {
          searchInputRef.current?.focus();
          setSearchOpen(true);
        }
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setMobileSearchOpen(false);
        setShowNotif(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchIndex.length]);

  // Load today's attendance shift for logged-in user
  useEffect(() => {
    if (!profile?.id) return;
    const db = getFirebaseDb();
    const attId = `${profile.id}_${todayStr}`;
    getDoc(doc(db, 'attendance', attId))
      .then((snap) => {
        if (snap.exists()) {
          setTodayShift({ id: snap.id, ...(snap.data() as Omit<AttendanceRecord, 'id'>) });
        } else {
          setTodayShift(null);
        }
      })
      .catch(() => {});
  }, [profile?.id, todayStr]);

  // Live notification listeners
  useEffect(() => {
    const db = getFirebaseDb();

    const unsubInv = onSnapshot(collection(db, 'inventory'), (snap) => {
      const items = snapshotToArray<InventoryItem>(snap);
      const low = items.filter(
        (i) => (Number(i.stock_on_hand) || 0) - (Number(i.stock_reserved) || 0) <= (Number(i.reorder_threshold) || 20)
      );
      setLowStockCount(low.length);
    });

    const unsubWeb = onSnapshot(collection(db, 'web_orders'), (snap) => {
      const list = snapshotToArray<WebOrderSubmission>(snap);
      setPendingWebCount(list.filter((w) => w.status === 'pending_review').length);
    });

    const unsubFu = onSnapshot(collection(db, 'follow_ups'), (snap) => {
      const list = snapshotToArray<FollowUpItem>(snap);
      setDueFollowUpCount(
        list.filter((f) => f.is_active !== false && f.stage !== 'completed' && (!f.remind_at || f.remind_at <= todayStr)).length
      );
    });

    const unsubExp = onSnapshot(collection(db, 'expenses'), (snap) => {
      const list = snapshotToArray<Expense>(snap);
      setPendingExpCount(list.filter((e) => e.status === 'pending').length);
    });

    return () => {
      unsubInv();
      unsubWeb();
      unsubFu();
      unsubExp();
    };
  }, [todayStr]);

  // Lazy-load global search index when user focuses search bar
  const loadSearchIndex = async () => {
    try {
      const db = getFirebaseDb();
      const [ordSnap, custSnap, prodSnap] = await Promise.all([
        getDocs(collection(db, 'orders')),
        getDocs(collection(db, 'customers')),
        getDocs(collection(db, 'products')),
      ]);

      const hits: SearchHit[] = [];
      for (const o of snapshotToArray<Order>(ordSnap)) {
        hits.push({
          type: 'order',
          id: o.id,
          title: o.order_code,
          subtitle: `${o.delivery_city || ''} · ${o.status.replace(/_/g, ' ')}`,
          href: '/orders',
        });
      }
      for (const c of snapshotToArray<Customer>(custSnap)) {
        hits.push({
          type: 'customer',
          id: c.id,
          title: c.full_name,
          subtitle: `${c.phone_number}${c.city ? ` · ${c.city}` : ''}`,
          href: '/customers',
        });
      }
      for (const p of snapshotToArray<Product>(prodSnap).filter((x) => !x.is_deleted)) {
        hits.push({
          type: 'product',
          id: p.id,
          title: p.title,
          subtitle: `${p.sku} · ₦${Number(p.selling_price || 0).toLocaleString()}`,
          href: '/products',
        });
      }
      setSearchIndex(hits);
    } catch (err) {
      console.error('Global search index load error:', err);
    }
  };

  const handleClockToggle = async () => {
    if (!profile?.id || clockBusy) return;
    setClockBusy(true);
    try {
      const db = getFirebaseDb();
      const attId = `${profile.id}_${todayStr}`;
      const now = new Date();
      const nowIso = now.toISOString();

      if (!todayShift) {
        // Mark late if after 9:15 AM local time
        const isLate = now.getHours() > 9 || (now.getHours() === 9 && now.getMinutes() > 15);
        const record: Omit<AttendanceRecord, 'id'> = {
          user_id: profile.id,
          user_name: profile.full_name || 'Staff',
          date: todayStr,
          clock_in: nowIso,
          status: isLate ? 'late' : 'on_time',
        };
        await setDoc(doc(db, 'attendance', attId), record);
        setTodayShift({ id: attId, ...record });
      } else if (!todayShift.clock_out) {
        await updateDoc(doc(db, 'attendance', attId), { clock_out: nowIso });
        setTodayShift({ ...todayShift, clock_out: nowIso });
      }
    } finally {
      setClockBusy(false);
    }
  };

  const totalAlerts = lowStockCount + pendingWebCount + dueFollowUpCount + pendingExpCount;

  const searchResults =
    searchText.trim().length > 0
      ? searchIndex
          .filter(
            (h) =>
              h.title.toLowerCase().includes(searchText.toLowerCase()) ||
              h.subtitle.toLowerCase().includes(searchText.toLowerCase())
          )
          .slice(0, 8)
      : [];

  return (
    <header className="topbar">
      <button className="hamb" onClick={onToggleSidebar} aria-label="Toggle Navigation">
        <Menu size={18} />
      </button>

      {/* Live Global Search Bar */}
      <div className="gsearch" style={{ position: 'relative' }}>
        <Search size={15} className="search-icon" />
        <input
          ref={searchInputRef}
          value={searchText}
          onFocus={() => {
            setSearchOpen(true);
            if (searchIndex.length === 0) loadSearchIndex();
          }}
          onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Search orders, phone numbers, customers, products…"
        />
        <kbd>⌘K</kbd>

        {searchOpen && searchText.trim().length > 0 && (
          <div
            style={{
              position: 'absolute',
              top: '44px',
              left: 0,
              right: 0,
              background: 'var(--card-elevated)',
              border: '1px solid var(--border2)',
              borderRadius: '12px',
              boxShadow: 'var(--shadow-lg)',
              padding: '8px',
              zIndex: 90,
            }}
          >
            {searchResults.length === 0 ? (
              <div style={{ padding: '12px', fontSize: '12px', color: 'var(--t3)', textAlign: 'center' }}>
                No matching orders, customers, or products.
              </div>
            ) : (
              searchResults.map((hit) => (
                <Link
                  key={`${hit.type}-${hit.id}`}
                  href={hit.href}
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchText('');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    fontSize: '12.5px',
                    color: 'var(--t1)',
                  }}
                >
                  {hit.type === 'order' ? (
                    <ShoppingBag size={14} color="var(--blue)" />
                  ) : hit.type === 'customer' ? (
                    <Users size={14} color="var(--green)" />
                  ) : (
                    <Package size={14} color="var(--purple)" />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ display: 'block' }}>{hit.title}</b>
                    <span style={{ fontSize: '11px', color: 'var(--t3)' }}>{hit.subtitle}</span>
                  </div>
                  <span className="badge b-blue" style={{ fontSize: '9.5px', textTransform: 'capitalize' }}>
                    {hit.type}
                  </span>
                </Link>
              ))
            )}
          </div>
        )}
      </div>

      {/* Top Actions */}
      <div className="top-actions">
        {/* Compact Search Trigger (for narrow/mobile viewports) */}
        <button
          className="icon-btn"
          onClick={() => {
            setMobileSearchOpen((v) => !v);
            if (searchIndex.length === 0) loadSearchIndex();
          }}
          title="Global Search (Ctrl+K)"
          aria-label="Global Search"
        >
          <Search size={15} />
        </button>

        {/* Live Shift Clock In / Clock Out */}
        {profile && (
          <button
            className={`btn btn-sm ${todayShift && !todayShift.clock_out ? 'btn-sec' : 'btn-pri'}`}
            onClick={handleClockToggle}
            disabled={clockBusy || Boolean(todayShift?.clock_out)}
            title="Log shift attendance"
            style={{ height: '32px', fontSize: '11.5px', gap: '5px' }}
          >
            {todayShift?.clock_out ? (
              <>
                <Clock size={12} color="var(--green)" />
                <span>Shift Done</span>
              </>
            ) : todayShift ? (
              <>
                <LogOut size={12} color="var(--gold)" />
                <span>Clock Out</span>
              </>
            ) : (
              <>
                <LogIn size={12} />
                <span>Clock In</span>
              </>
            )}
          </button>
        )}

        {/* Live Notifications Popover */}
        <div style={{ position: 'relative' }}>
          <button
            className="icon-btn"
            onClick={() => setShowNotif(!showNotif)}
            aria-label="Notifications"
          >
            <Bell size={16} />
            {totalAlerts > 0 && <span className="dot" />}
          </button>

          {showNotif && (
            <div
              style={{
                position: 'absolute',
                top: '46px',
                right: 0,
                width: '320px',
                maxWidth: 'calc(100vw - 32px)',
                background: 'var(--card-elevated)',
                border: '1px solid var(--border2)',
                borderRadius: '16px',
                boxShadow: 'var(--shadow-lg)',
                padding: '16px',
                zIndex: 80,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: '12px',
                  borderBottom: '1px solid var(--border)',
                }}
              >
                <b style={{ fontSize: '13.5px' }}>Needs Attention</b>
                <span className="badge b-blue">{totalAlerts} active</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
                {totalAlerts === 0 ? (
                  <div style={{ fontSize: '12px', color: 'var(--t3)', textAlign: 'center', padding: '16px 0' }}>
                    All caught up — no pending alerts!
                  </div>
                ) : (
                  <>
                    {pendingWebCount > 0 && (
                      <Link
                        href="/orders"
                        onClick={() => setShowNotif(false)}
                        style={{ display: 'flex', gap: '10px', padding: '10px', borderRadius: '8px', background: 'var(--bg-subtle)', border: '1px solid var(--border)', fontSize: '12px' }}
                      >
                        <Globe size={15} color="var(--blue)" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <div>
                          <b>{pendingWebCount} Web Form Order{pendingWebCount > 1 ? 's' : ''}</b>
                          <div style={{ color: 'var(--t3)', fontSize: '11px' }}>Ready to review & convert</div>
                        </div>
                      </Link>
                    )}
                    {dueFollowUpCount > 0 && (
                      <Link
                        href="/followup"
                        onClick={() => setShowNotif(false)}
                        style={{ display: 'flex', gap: '10px', padding: '10px', borderRadius: '8px', background: 'var(--bg-subtle)', border: '1px solid var(--border)', fontSize: '12px' }}
                      >
                        <PhoneCall size={15} color="var(--gold)" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <div>
                          <b>{dueFollowUpCount} Due Follow-Up{dueFollowUpCount > 1 ? 's' : ''}</b>
                          <div style={{ color: 'var(--t3)', fontSize: '11px' }}>Scheduled for today or overdue</div>
                        </div>
                      </Link>
                    )}
                    {lowStockCount > 0 && (
                      <Link
                        href="/inventory"
                        onClick={() => setShowNotif(false)}
                        style={{ display: 'flex', gap: '10px', padding: '10px', borderRadius: '8px', background: 'var(--bg-subtle)', border: '1px solid var(--border)', fontSize: '12px' }}
                      >
                        <AlertTriangle size={15} color="var(--red)" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <div>
                          <b>{lowStockCount} Low / Out-of-Stock SKU{lowStockCount > 1 ? 's' : ''}</b>
                          <div style={{ color: 'var(--t3)', fontSize: '11px' }}>At or below reorder threshold</div>
                        </div>
                      </Link>
                    )}
                    {pendingExpCount > 0 && (
                      <Link
                        href="/expenses"
                        onClick={() => setShowNotif(false)}
                        style={{ display: 'flex', gap: '10px', padding: '10px', borderRadius: '8px', background: 'var(--bg-subtle)', border: '1px solid var(--border)', fontSize: '12px' }}
                      >
                        <Receipt size={15} color="var(--purple)" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <div>
                          <b>{pendingExpCount} Pending Expense{pendingExpCount > 1 ? 's' : ''}</b>
                          <div style={{ color: 'var(--t3)', fontSize: '11px' }}>Awaiting Super Admin approval</div>
                        </div>
                      </Link>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Theme Mode Switcher */}
        <button
          className="icon-btn"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle theme mode"
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </div>

      {/* Responsive Global Search Modal */}
      {mobileSearchOpen && (
        <div
          onClick={() => setMobileSearchOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(4px)',
            zIndex: 120,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
            padding: '72px 16px 16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="card"
            style={{ width: '100%', maxWidth: '480px', padding: '14px', background: 'var(--card)' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <Search size={15} color="var(--t3)" />
              <input
                autoFocus
                className="inp"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search orders, customers, products…"
                style={{ flex: 1, height: '38px' }}
              />
            </div>
            <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
              {searchText.trim().length === 0 ? (
                <div style={{ padding: '12px', fontSize: '12px', color: 'var(--t3)', textAlign: 'center' }}>
                  Type an order code, customer name, phone, or SKU…
                </div>
              ) : searchResults.length === 0 ? (
                <div style={{ padding: '12px', fontSize: '12px', color: 'var(--t3)', textAlign: 'center' }}>
                  No matching results found.
                </div>
              ) : (
                searchResults.map((hit) => (
                  <Link
                    key={`m-${hit.type}-${hit.id}`}
                    href={hit.href}
                    onClick={() => {
                      setMobileSearchOpen(false);
                      setSearchText('');
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      fontSize: '12.5px',
                      color: 'var(--t1)',
                    }}
                  >
                    {hit.type === 'order' ? (
                      <ShoppingBag size={14} color="var(--blue)" />
                    ) : hit.type === 'customer' ? (
                      <Users size={14} color="var(--green)" />
                    ) : (
                      <Package size={14} color="var(--purple)" />
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b style={{ display: 'block' }}>{hit.title}</b>
                      <span style={{ fontSize: '11px', color: 'var(--t3)' }}>{hit.subtitle}</span>
                    </div>
                    <span className="badge b-blue" style={{ fontSize: '9.5px', textTransform: 'capitalize' }}>
                      {hit.type}
                    </span>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
