'use client';

import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
} from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase/client';
import { snapshotToArray } from '@/lib/firebase/firestore';
import { useAuth } from '@/context/AuthContext';
import { AttendanceRecord, LeaveRequest, StaffMember } from '@/types/database';
import {
  Users,
  Search,
  UserCheck,
  Phone,
  MapPin,
  Clock,
  Plus,
  X,
  Calendar,
  CheckCircle2,
  XCircle,
  BarChart3,
} from 'lucide-react';

export default function HRPage() {
  const { profile, isSuperAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<'roster' | 'attendance' | 'leave' | 'absenteeism'>('roster');
  const [employees, setEmployees] = useState<StaffMember[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Add Staff Modal
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState('');
  const [staffDept, setStaffDept] = useState('Logistics');
  const [staffHub, setStaffHub] = useState('Lagos Central Hub');
  const [staffPhone, setStaffPhone] = useState('');

  // Leave Request Modal
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [leaveType, setLeaveType] = useState('Annual');
  const [leaveStart, setLeaveStart] = useState(new Date().toISOString().slice(0, 10));
  const [leaveEnd, setLeaveEnd] = useState(new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');

  useEffect(() => {
    const db = getFirebaseDb();

    const unsubRoster = onSnapshot(
      query(collection(db, 'staff_roster'), orderBy('name', 'asc')),
      (snap) => {
        setEmployees(snapshotToArray<StaffMember>(snap));
        setLoading(false);
      },
      () => setLoading(false)
    );

    const unsubAtt = onSnapshot(
      query(collection(db, 'attendance'), orderBy('clock_in', 'desc')),
      (snap) => setAttendance(snapshotToArray<AttendanceRecord>(snap))
    );

    const unsubLeave = onSnapshot(
      query(collection(db, 'leave_requests'), orderBy('created_at', 'desc')),
      (snap) => setLeaves(snapshotToArray<LeaveRequest>(snap))
    );

    return () => {
      unsubRoster();
      unsubAtt();
      unsubLeave();
    };
  }, []);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName || !staffRole || !staffPhone) return;
    const db = getFirebaseDb();
    await addDoc(collection(db, 'staff_roster'), {
      name: staffName.trim(),
      role: staffRole.trim(),
      department: staffDept,
      hub: staffHub,
      phone: staffPhone.trim(),
      status: 'Active',
      rating: 4.8,
      avatar_color: 'a2',
      created_at: new Date().toISOString(),
    });
    setStaffName('');
    setStaffRole('');
    setStaffPhone('');
    setIsStaffModalOpen(false);
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveReason.trim()) return;
    const startMs = new Date(leaveStart).getTime();
    const endMs = new Date(leaveEnd).getTime();
    const days = Math.max(1, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)) + 1);

    const db = getFirebaseDb();
    await addDoc(collection(db, 'leave_requests'), {
      user_id: profile?.id || '',
      user_name: profile?.full_name || 'Staff Member',
      leave_type: leaveType,
      start_date: leaveStart,
      end_date: leaveEnd,
      days,
      reason: leaveReason.trim(),
      status: 'pending',
      created_at: new Date().toISOString(),
    });
    setLeaveReason('');
    setIsLeaveModalOpen(false);
  };

  const handleReviewLeave = async (id: string, status: 'approved' | 'rejected') => {
    const db = getFirebaseDb();
    await updateDoc(doc(db, 'leave_requests', id), {
      status,
      reviewed_by: profile?.full_name || 'Super Admin',
    });
  };

  const filteredEmployees = employees.filter((emp) => {
    const matchesDept = deptFilter === 'all' || emp.department === deptFilter;
    const matchesSearch =
      searchQuery === '' ||
      emp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.role.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.hub.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesDept && matchesSearch;
  });

  const todayStr = new Date().toISOString().slice(0, 10);
  const clockedInToday = attendance.filter((a) => a.date === todayStr);
  const pendingLeaves = leaves.filter((l) => l.status === 'pending');

  // Absenteeism / punctuality summary grouped by user_name
  const staffSummaryMap: Record<
    string,
    { name: string; daysPresent: number; lateCount: number; approvedLeaveDays: number }
  > = {};
  for (const a of attendance) {
    if (!staffSummaryMap[a.user_name]) {
      staffSummaryMap[a.user_name] = { name: a.user_name, daysPresent: 0, lateCount: 0, approvedLeaveDays: 0 };
    }
    staffSummaryMap[a.user_name].daysPresent += 1;
    if (a.status === 'late') staffSummaryMap[a.user_name].lateCount += 1;
  }
  for (const l of leaves.filter((x) => x.status === 'approved')) {
    if (!staffSummaryMap[l.user_name]) {
      staffSummaryMap[l.user_name] = { name: l.user_name, daysPresent: 0, lateCount: 0, approvedLeaveDays: 0 };
    }
    staffSummaryMap[l.user_name].approvedLeaveDays += Number(l.days) || 1;
  }
  const summaryRows = Object.values(staffSummaryMap);

  return (
    <section className="page on" id="page-hr">
      <div className="phead">
        <div>
          <div className="crumb">
            <b>TEAM & HR</b> · Workforce Operations
          </div>
          <h1>Human Resources, Attendance & Leave</h1>
          <p>
            Manage staff roster, live shift clock-in/out punctuality, leave requests, and absenteeism metrics.
          </p>
        </div>

        <div className="sp">
          <button className="btn btn-sec" onClick={() => setIsLeaveModalOpen(true)}>
            <Calendar size={14} /> Request Leave
          </button>
          <button className="btn btn-pri" onClick={() => setIsStaffModalOpen(true)}>
            <Plus size={15} /> Add Staff / Rider
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid g4" style={{ marginBottom: '20px' }}>
        <div className="card kpi lift">
          <div className="lbl">
            <span>Staff Roster</span>
            <Users size={14} color="var(--blue)" />
          </div>
          <div className="val">{employees.length}</div>
          <span className="chg">Active team members</span>
        </div>
        <div className="card kpi green lift">
          <div className="lbl">
            <span>Clocked In Today</span>
            <UserCheck size={14} color="var(--green)" />
          </div>
          <div className="val">{clockedInToday.length}</div>
          <span className="chg up">Via top-bar shift punch</span>
        </div>
        <div className="card kpi gold lift">
          <div className="lbl">
            <span>Pending Leave Requests</span>
            <Calendar size={14} color="var(--gold)" />
          </div>
          <div className="val">{pendingLeaves.length}</div>
          <span className="chg dn">Awaiting approval</span>
        </div>
        <div className="card kpi purple lift">
          <div className="lbl">
            <span>Total Shift Logs</span>
            <BarChart3 size={14} color="var(--purple)" />
          </div>
          <div className="val">{attendance.length}</div>
          <span className="chg">Punctuality records</span>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ marginBottom: '18px' }}>
        <div className="tabs">
          <button className={activeTab === 'roster' ? 'on' : ''} onClick={() => setActiveTab('roster')}>
            Staff Roster ({employees.length})
          </button>
          <button className={activeTab === 'attendance' ? 'on' : ''} onClick={() => setActiveTab('attendance')}>
            Attendance ({attendance.length})
          </button>
          <button className={activeTab === 'leave' ? 'on' : ''} onClick={() => setActiveTab('leave')}>
            Leave Requests ({pendingLeaves.length} pending)
          </button>
          <button className={activeTab === 'absenteeism' ? 'on' : ''} onClick={() => setActiveTab('absenteeism')}>
            Punctuality & Absenteeism
          </button>
        </div>
      </div>

      {/* TAB 1: ROSTER */}
      {activeTab === 'roster' && (
        <>
          <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', width: '260px' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--t3)' }} />
              <input
                className="inp"
                placeholder="Search name, role, hub…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ paddingLeft: '30px', height: '36px', fontSize: '12.5px' }}
              />
            </div>
            <select
              className="inp"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              style={{ width: '170px', height: '36px', fontSize: '12.5px' }}
            >
              <option value="all">All Departments</option>
              <option value="Executive">Executive</option>
              <option value="Operations">Operations</option>
              <option value="Sales">Sales</option>
              <option value="Logistics">Logistics</option>
            </select>
          </div>

          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name & Role</th>
                  <th>Department</th>
                  <th>Hub</th>
                  <th>Phone</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: '32px', color: 'var(--t3)' }}>
                      Loading staff roster…
                    </td>
                  </tr>
                ) : filteredEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: '36px', color: 'var(--t3)' }}>
                      No staff members in roster yet. Click <b>Add Staff / Rider</b> to register team members.
                    </td>
                  </tr>
                ) : (
                  filteredEmployees.map((emp) => (
                    <tr key={emp.id}>
                      <td>
                        <b>{emp.name}</b>
                        <div style={{ fontSize: '11.5px', color: 'var(--t3)' }}>{emp.role}</div>
                      </td>
                      <td>
                        <span className="badge b-blue">{emp.department}</span>
                      </td>
                      <td style={{ fontSize: '12.5px' }}>
                        <MapPin size={12} style={{ display: 'inline', marginRight: '4px' }} />
                        {emp.hub}
                      </td>
                      <td className="mono" style={{ fontSize: '12px' }}>
                        <Phone size={11} style={{ display: 'inline', marginRight: '4px' }} />
                        {emp.phone}
                      </td>
                      <td>
                        <span className="badge b-green">{emp.status}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TAB 2: ATTENDANCE */}
      {activeTab === 'attendance' && (
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Staff Member</th>
                <th>Clock In</th>
                <th>Clock Out</th>
                <th>Punctuality</th>
              </tr>
            </thead>
            <tbody>
              {attendance.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '36px', color: 'var(--t3)' }}>
                    No shift records yet. Use the <b>Clock In</b> button in the top bar to log attendance.
                  </td>
                </tr>
              ) : (
                attendance.map((a) => (
                  <tr key={a.id}>
                    <td className="mono" style={{ fontSize: '12px' }}>{a.date}</td>
                    <td><b>{a.user_name}</b></td>
                    <td className="mono" style={{ fontSize: '12px' }}>
                      <Clock size={11} style={{ display: 'inline', marginRight: '4px' }} />
                      {new Date(a.clock_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="mono" style={{ fontSize: '12px', color: 'var(--t3)' }}>
                      {a.clock_out
                        ? new Date(a.clock_out).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : 'Active shift'}
                    </td>
                    <td>
                      <span className={`badge ${a.status === 'on_time' ? 'b-green' : 'b-gold'}`}>
                        {a.status === 'on_time' ? 'On Time' : 'Late'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: LEAVE REQUESTS */}
      {activeTab === 'leave' && (
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Staff Member</th>
                <th>Type & Dates</th>
                <th>Days</th>
                <th>Reason</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {leaves.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '36px', color: 'var(--t3)' }}>
                    No leave requests submitted yet.
                  </td>
                </tr>
              ) : (
                leaves.map((l) => (
                  <tr key={l.id}>
                    <td><b>{l.user_name}</b></td>
                    <td style={{ fontSize: '12px' }}>
                      <b>{l.leave_type}</b>
                      <div className="mono" style={{ fontSize: '11px', color: 'var(--t3)' }}>
                        {l.start_date} → {l.end_date}
                      </div>
                    </td>
                    <td className="mono">{l.days}d</td>
                    <td style={{ fontSize: '12px', color: 'var(--t2)' }}>{l.reason}</td>
                    <td>
                      <span
                        className={`badge ${
                          l.status === 'approved' ? 'b-green' : l.status === 'rejected' ? 'b-red' : 'b-gold'
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                    <td>
                      {l.status === 'pending' && isSuperAdmin ? (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            className="btn btn-pri btn-sm"
                            style={{ background: 'var(--green)', borderColor: 'var(--green)' }}
                            onClick={() => handleReviewLeave(l.id, 'approved')}
                          >
                            <CheckCircle2 size={12} /> Approve
                          </button>
                          <button
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--red)' }}
                            onClick={() => handleReviewLeave(l.id, 'rejected')}
                          >
                            <XCircle size={12} /> Reject
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: '11.5px', color: 'var(--t3)' }}>
                          {l.reviewed_by ? `By ${l.reviewed_by}` : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: PUNCTUALITY & ABSENTEEISM */}
      {activeTab === 'absenteeism' && (
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Staff Member</th>
                <th>Days Clocked In</th>
                <th>Late Arrivals</th>
                <th>Punctuality Rate</th>
                <th>Approved Leave Days</th>
              </tr>
            </thead>
            <tbody>
              {summaryRows.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '36px', color: 'var(--t3)' }}>
                    Punctuality & absenteeism metrics will populate automatically as staff clock in.
                  </td>
                </tr>
              ) : (
                summaryRows.map((row) => {
                  const punctuality =
                    row.daysPresent > 0
                      ? Math.round(((row.daysPresent - row.lateCount) / row.daysPresent) * 100)
                      : 100;
                  return (
                    <tr key={row.name}>
                      <td><b>{row.name}</b></td>
                      <td className="mono">{row.daysPresent}</td>
                      <td className="mono">{row.lateCount}</td>
                      <td>
                        <span className={`badge ${punctuality >= 85 ? 'b-green' : 'b-gold'}`}>
                          {punctuality}%
                        </span>
                      </td>
                      <td className="mono">{row.approvedLeaveDays}d</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Staff Modal */}
      {isStaffModalOpen && (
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
          <div className="card modal-card" style={{ width: '100%', maxWidth: '460px', background: 'var(--card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h2 style={{ fontSize: '17px', fontWeight: 800 }}>Add Staff / Dispatch Rider</h2>
              <button className="icon-btn" onClick={() => setIsStaffModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAddStaff} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field">
                <label>Full Name *</label>
                <input className="inp" required value={staffName} onChange={(e) => setStaffName(e.target.value)} />
              </div>
              <div className="field">
                <label>Role / Title *</label>
                <input className="inp" required value={staffRole} onChange={(e) => setStaffRole(e.target.value)} placeholder="e.g. Lead Dispatch Rider" />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Department</label>
                  <select className="inp" value={staffDept} onChange={(e) => setStaffDept(e.target.value)}>
                    <option value="Logistics">Logistics</option>
                    <option value="Sales">Sales</option>
                    <option value="Operations">Operations</option>
                    <option value="Executive">Executive</option>
                  </select>
                </div>
                <div className="field">
                  <label>Hub / Location</label>
                  <input className="inp" value={staffHub} onChange={(e) => setStaffHub(e.target.value)} />
                </div>
              </div>
              <div className="field">
                <label>Phone / WhatsApp *</label>
                <input className="inp" required value={staffPhone} onChange={(e) => setStaffPhone(e.target.value)} />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setIsStaffModalOpen(false)} style={{ flex: 1 }}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-pri" style={{ flex: 2, justifyContent: 'center' }}>
                  Add to Roster →
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Leave Request Modal */}
      {isLeaveModalOpen && (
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
          <div className="card modal-card" style={{ width: '100%', maxWidth: '460px', background: 'var(--card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h2 style={{ fontSize: '17px', fontWeight: 800 }}>Submit Leave Request</h2>
              <button className="icon-btn" onClick={() => setIsLeaveModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSubmitLeave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field">
                <label>Leave Type</label>
                <select className="inp" value={leaveType} onChange={(e) => setLeaveType(e.target.value)}>
                  <option value="Annual">Annual Leave</option>
                  <option value="Sick">Sick Leave</option>
                  <option value="Personal">Personal / Family</option>
                  <option value="Emergency">Emergency</option>
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Start Date *</label>
                  <input className="inp" type="date" required value={leaveStart} onChange={(e) => setLeaveStart(e.target.value)} />
                </div>
                <div className="field">
                  <label>End Date *</label>
                  <input className="inp" type="date" required value={leaveEnd} onChange={(e) => setLeaveEnd(e.target.value)} />
                </div>
              </div>
              <div className="field">
                <label>Reason *</label>
                <textarea className="inp" rows={3} required value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setIsLeaveModalOpen(false)} style={{ flex: 1 }}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-pri" style={{ flex: 2, justifyContent: 'center' }}>
                  Submit Request →
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
