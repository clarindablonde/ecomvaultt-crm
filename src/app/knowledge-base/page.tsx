'use client';

import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import { snapshotToArray } from '@/lib/firebase/firestore';
import { KnowledgeArticle } from '@/types/database';
import {
  BookOpen,
  Search,
  FileText,
  ShieldAlert,
  Truck,
  CreditCard,
  MessageSquare,
  Sparkles,
  ExternalLink,
  ChevronRight,
  X,
} from 'lucide-react';

export default function KnowledgeBasePage() {
  const [articles, setArticles] = useState<KnowledgeArticle[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [selectedArticle, setSelectedArticle] = useState<KnowledgeArticle | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const db = getFirebaseDb();
    const unsubscribe = onSnapshot(
      query(collection(db, 'knowledge_articles'), orderBy('created_at', 'desc')),
      (snap) => {
        setArticles(snapshotToArray<KnowledgeArticle>(snap));
        setLoading(false);
      },
      () => {
        setArticles([]);
        setLoading(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, []);

  const filteredArticles = articles.filter((a) => {
    const matchesCat = activeCategory === 'all' || a.category === activeCategory;
    const matchesSearch =
      searchQuery === '' ||
      a.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (a.excerpt && a.excerpt.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCat && matchesSearch;
  });

  return (
    <section className="page on" id="page-knowledge-base">
      <div className="phead">
        <div>
          <div className="crumb">
            <b>TEAM</b> · SOPs & Playbooks
          </div>
          <h1>Knowledge Base & Standard Operating Procedures</h1>
          <p>Database documentation for company protocols, objection scripts, dispatch policies, and fulfillment rules.</p>
        </div>
      </div>

      {/* Search & Categories Bar */}
      <div
        style={{
          display: 'flex',
          gap: '12px',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '24px',
          background: 'var(--card)',
          padding: '12px 16px',
          borderRadius: 'var(--r-lg)',
          border: '1px solid var(--border)',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            className={`btn btn-sm ${activeCategory === 'all' ? 'btn-pri' : 'btn-ghost'}`}
            onClick={() => setActiveCategory('all')}
          >
            All Guides ({articles.length})
          </button>
          <button
            className={`btn btn-sm ${activeCategory === 'logistics' ? 'btn-pri' : 'btn-ghost'}`}
            onClick={() => setActiveCategory('logistics')}
          >
            Rider Logistics
          </button>
          <button
            className={`btn btn-sm ${activeCategory === 'finance' ? 'btn-pri' : 'btn-ghost'}`}
            onClick={() => setActiveCategory('finance')}
          >
            COD & Finance
          </button>
          <button
            className={`btn btn-sm ${activeCategory === 'sales' ? 'btn-pri' : 'btn-ghost'}`}
            onClick={() => setActiveCategory('sales')}
          >
            Sales Scripts
          </button>
          <button
            className={`btn btn-sm ${activeCategory === 'policy' ? 'btn-pri' : 'btn-ghost'}`}
            onClick={() => setActiveCategory('policy')}
          >
            Policies
          </button>
        </div>

        <div style={{ position: 'relative', width: '280px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--t3)' }} />
          <input
            className="inp"
            placeholder="Search guides, SOPs, policies…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '32px', height: '34px', fontSize: '12.5px', borderRadius: '8px', width: '100%' }}
          />
        </div>
      </div>

      {/* Articles Grid */}
      <div className="grid g2" style={{ gap: '20px' }}>
        {filteredArticles.map((art) => (
          <div
            key={art.id}
            className="card lift"
            style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
            onClick={() => setSelectedArticle(art)}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <span
                  className={`badge ${
                    art.category === 'logistics'
                      ? 'b-gold'
                      : art.category === 'finance'
                      ? 'b-green'
                      : art.category === 'sales'
                      ? 'b-purple'
                      : 'b-blue'
                  }`}
                  style={{ textTransform: 'capitalize' }}
                >
                  {art.category}
                </span>
                <span style={{ fontSize: '11px', color: 'var(--t3)' }}>{art.read_time || '3 min read'}</span>
              </div>

              <b style={{ fontSize: '14px', color: 'var(--t1)', display: 'block', lineHeight: 1.4, marginBottom: '6px' }}>
                {art.title}
              </b>

              <p style={{ fontSize: '12.5px', color: 'var(--t3)', lineHeight: 1.5 }}>
                {art.excerpt}
              </p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
              <span style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
                {art.updated_at ? `Updated ${new Date(art.updated_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}` : 'Updated recently'}
              </span>
              <span style={{ fontSize: '12.5px', color: 'var(--blue)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '3px' }}>
                Read Guide <ChevronRight size={14} />
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Article Detail Modal */}
      {selectedArticle && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.65)',
            display: 'grid',
            placeItems: 'center',
            zIndex: 100,
            padding: '20px',
            backdropFilter: 'blur(4px)',
          }}
        >
          <div
            className="card"
            style={{
              width: '100%',
              maxWidth: '680px',
              maxHeight: '85vh',
              overflowY: 'auto',
              padding: '28px',
              background: 'var(--card-elevated)',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
              <div>
                <span className="badge b-blue" style={{ textTransform: 'capitalize', marginBottom: '8px' }}>
                  {selectedArticle.category} SOP
                </span>
                <h2 style={{ fontSize: '18px', fontWeight: 700, lineHeight: 1.3 }}>{selectedArticle.title}</h2>
                <span style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '4px', display: 'block' }}>
                  {selectedArticle.read_time || '3 min read'}
                </span>
              </div>
              <button className="icon-btn" style={{ width: '32px', height: '32px' }} onClick={() => setSelectedArticle(null)}>
                <X size={15} />
              </button>
            </div>

            <div
              style={{
                fontSize: '13.5px',
                lineHeight: 1.8,
                color: 'var(--t2)',
                background: 'var(--bg-subtle)',
                padding: '20px',
                borderRadius: '12px',
                border: '1px solid var(--border)',
                whiteSpace: 'pre-line',
              }}
            >
              {selectedArticle.content}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }}>
              <button className="btn btn-pri" onClick={() => setSelectedArticle(null)}>
                Close SOP
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
