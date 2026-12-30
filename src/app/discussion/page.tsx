'use client';

import React, { useEffect, useState, useRef } from 'react';
import { addDoc, collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import { snapshotToArray } from '@/lib/firebase/firestore';
import { useAuth } from '@/context/AuthContext';
import { DiscussionChannel, DiscussionMessage } from '@/types/database';
import {
  MessagesSquare,
  Send,
  Hash,
  Users,
  Search,
  Bell,
  CheckCheck,
  Pin,
  Clock,
  Plus,
} from 'lucide-react';

export default function DiscussionPage() {
  const [channels, setChannels] = useState<DiscussionChannel[]>([]);
  const [activeChannel, setActiveChannel] = useState('');
  const [messages, setMessages] = useState<DiscussionMessage[]>([]);
  const [newMsg, setNewMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const { profile } = useAuth();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const db = getFirebaseDb();

    const unsubChannels = onSnapshot(
      collection(db, 'discussion_channels'),
      (snap) => {
        const data = snapshotToArray<DiscussionChannel>(snap);
        setChannels(data);
        setActiveChannel((prev) => prev || (data[0]?.id ?? ''));
      },
      () => setChannels([])
    );

    const unsubMessages = onSnapshot(
      query(collection(db, 'discussion_messages'), orderBy('created_at', 'asc')),
      (snap) => {
        setMessages(snapshotToArray<DiscussionMessage>(snap));
        setLoading(false);
      },
      () => {
        setMessages([]);
        setLoading(false);
      }
    );

    return () => {
      unsubChannels();
      unsubMessages();
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, activeChannel]);

  const currentMessages = messages.filter(
    (m) => m.channel_id === activeChannel || m.is_pinned
  );

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMsg.trim()) return;

    const msgPayload = {
      channel_id: activeChannel,
      author: profile?.full_name || 'Clarinda O.',
      author_role: profile?.role ? profile.role.replace(/_/g, ' ') : 'Administrator',
      avatar_color: profile?.avatar_color || 'a1',
      content: newMsg.trim(),
      is_pinned: false,
    };

    try {
      const db = getFirebaseDb();
      const createdAt = new Date().toISOString();
      await addDoc(collection(db, 'discussion_messages'), {
        ...msgPayload,
        created_at: createdAt,
      });
    } catch {
      setMessages([...messages, { id: Date.now().toString(), ...msgPayload, created_at: new Date().toISOString() }]);
    }

    setNewMsg('');
  };

  const channelObj = channels.find((c) => c.id === activeChannel) || channels[0];

  return (
    <section className="page on" id="page-discussion">
      <div className="phead">
        <div>
          <div className="crumb">
            <b>TEAM</b> · Internal Communication
          </div>
          <h1>Team Discussion & Shift Handover</h1>
          <p>Collaborate across warehouse managers, dispatch fleet, and sales reps in real-time database channels.</p>
        </div>
      </div>

      {/* Discussion Layout */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '260px 1fr',
          gap: '20px',
          height: 'calc(100vh - 220px)',
          minHeight: '520px',
        }}
      >
        {/* Channels Sidebar */}
        <div
          className="card"
          style={{
            padding: '16px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            overflowY: 'auto',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px 10px', borderBottom: '1px solid var(--border)' }}>
            <b style={{ fontSize: '12px', textTransform: 'uppercase', color: 'var(--t3)', letterSpacing: '0.05em' }}>
              Channels
            </b>
            <span className="badge b-blue" style={{ fontSize: '10px' }}>{channels.length} channels</span>
          </div>

          {channels.map((ch) => (
            <button
              key={ch.id}
              onClick={() => setActiveChannel(ch.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: '8px',
                background: activeChannel === ch.id ? 'var(--blue-dim)' : 'transparent',
                color: activeChannel === ch.id ? 'var(--blue)' : 'var(--t2)',
                border: 'none',
                cursor: 'pointer',
                textAlign: 'left',
                fontWeight: activeChannel === ch.id ? 600 : 450,
                transition: 'all 0.15s ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Hash size={15} color={activeChannel === ch.id ? 'var(--blue)' : 'var(--t3)'} />
                <span style={{ fontSize: '13px' }}>{ch.name}</span>
              </div>
            </button>
          ))}
        </div>

        {/* Message Thread Panel */}
        <div
          className="card"
          style={{
            display: 'flex',
            flexDirection: 'column',
            padding: 0,
            overflow: 'hidden',
          }}
        >
          {/* Channel Header */}
          <div
            style={{
              padding: '14px 20px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-subtle)',
            }}
          >
            <div>
              <b style={{ fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Hash size={16} color="var(--blue)" /> {channelObj?.name || 'No channel selected'}
              </b>
              <p style={{ fontSize: '11.5px', color: 'var(--t3)', marginTop: '2px' }}>
                {channelObj?.description || 'Create a discussion channel in Firestore to start collaborating'}
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--t3)' }}>
              <Users size={14} /> Live Realtime Chat
            </div>
          </div>

          {/* Messages Feed */}
          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
          >
            {currentMessages.map((m) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  gap: '12px',
                  alignItems: 'flex-start',
                  padding: m.is_pinned ? '12px 14px' : '0',
                  borderRadius: m.is_pinned ? '10px' : '0',
                  background: m.is_pinned ? 'var(--blue-dim)' : 'transparent',
                  border: m.is_pinned ? '1px solid var(--card-border-active)' : 'none',
                }}
              >
                <div className={`av ${m.avatar_color || 'a1'}`} style={{ width: '34px', height: '34px', fontSize: '11px' }}>
                  {m.author.substring(0, 2).toUpperCase()}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <b style={{ fontSize: '13px', color: 'var(--t1)' }}>{m.author}</b>
                    <span className="badge b-gray" style={{ fontSize: '10px', padding: '1px 6px' }}>
                      {m.author_role}
                    </span>
                    <span style={{ fontSize: '11px', color: 'var(--t3)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Clock size={10} />{' '}
                      {m.created_at
                        ? new Date(m.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
                        : 'Just now'}
                    </span>
                    {m.is_pinned && (
                      <span style={{ fontSize: '10.5px', color: 'var(--blue)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '2px', marginLeft: 'auto' }}>
                        <Pin size={10} /> Pinned
                      </span>
                    )}
                  </div>
                  <p style={{ fontSize: '13px', color: 'var(--t2)', lineHeight: 1.5 }}>{m.content}</p>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* Message Input Box */}
          <form
            onSubmit={handleSendMessage}
            style={{
              padding: '12px 18px',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              gap: '10px',
              background: 'var(--bg-subtle)',
            }}
          >
            <input
              className="inp"
              placeholder={channelObj?.name ? `Post to #${channelObj.name}…` : 'No active channel…'}
              value={newMsg}
              onChange={(e) => setNewMsg(e.target.value)}
              disabled={!activeChannel}
              style={{ flex: 1, height: '40px' }}
            />
            <button
              type="submit"
              className="btn btn-pri"
              disabled={!activeChannel}
              style={{ padding: '0 18px', height: '40px' }}
            >
              <Send size={14} />
              <span>Send</span>
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
