'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import {
  Wallet,
  Share2,
  Copy,
  Check,
  Calendar,
  Clock,
  Star,
  Award,
  Scissors,
  CheckCircle2,
  Sparkles,
  AlertCircle,
  Trash2,
  Plus,
} from 'lucide-react';
import { getLocalDateISO } from '@/lib/date';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface PortalData {
  staff: {
    id: string;
    name: string;
    role_title: string;
    bio: string | null;
    specialties: string[];
    rating: number | null;
    salons: { slug: string; name: string; timezone: string };
  } | null;
  compensation: {
    model: 'commission_only' | 'booth_rent_only' | 'hybrid';
    commission_rate: number;
    booth_rent_amount: number;
    booth_rent_cadence: string;
  } | null;
  ledgerSummary: {
    grossBilling: number;
    commissionEarned: number;
    totalTips: number;
    boothRentDeduction: number;
    adjustments: number;
    netTakeHome: number;
  };
  payouts: Array<{
    id: string;
    period_start: string;
    period_end: string;
    net_amount: number;
    status: string;
  }>;
  appointments: Array<{
    id: string;
    booking_reference: string;
    starts_at: string;
    total_duration_minutes: number;
    total_price: number;
    tips_amount: number;
    status: string;
    notes: string | null;
    customers: { id: string; name: string; phone_e164: string };
    appointment_services: Array<{ service_name_snapshot: string }>;
  }>;
  workingHours: Array<{
    day_of_week: number;
    is_working: boolean;
    start_time: string | null;
    end_time: string | null;
    break_start: string | null;
    break_end: string | null;
  }>;
  exceptions: Array<{
    id: string;
    exception_date: string;
    type: string;
    reason: string | null;
  }>;
}

export default function FreelancerPortalPage() {
  const [period, setPeriod] = useState<'month' | 'week' | 'all'>('month');
  const [data, setData] = useState<PortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Editable profile & schedule state
  const [bio, setBio] = useState('');
  const [specialtiesText, setSpecialtiesText] = useState('');
  const [hours, setHours] = useState<
    Array<{
      day_of_week: number;
      is_working: boolean;
      start_time: string;
      end_time: string;
      break_start: string;
      break_end: string;
    }>
  >([]);
  const [dayOffDate, setDayOffDate] = useState('');
  const [dayOffReason, setDayOffReason] = useState('');

  const dateRangeParams = useMemo((): Record<string, string> => {
    const today = getLocalDateISO();
    if (period === 'month') {
      return { from: `${today.slice(0, 7)}-01`, to: today };
    }
    if (period === 'week') {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      return { from: getLocalDateISO(d), to: today };
    }
    return {};
  }, [period]);

  const loadPortal = useCallback(async () => {
    setError(null);
    try {
      const params = new URLSearchParams(dateRangeParams);
      const res = await fetch(`/api/stylist/portal?${params.toString()}`);
      const json: PortalData & { error?: { message: string } } = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to load stylist portal');
      setData(json);

      if (json.staff) {
        setBio(json.staff.bio ?? '');
        setSpecialtiesText((json.staff.specialties ?? []).join(', '));
      }
      if (json.workingHours && json.workingHours.length === 7) {
        setHours(
          json.workingHours.map((h) => ({
            day_of_week: h.day_of_week,
            is_working: h.is_working,
            start_time: h.start_time ? h.start_time.slice(0, 5) : '10:00',
            end_time: h.end_time ? h.end_time.slice(0, 5) : '21:00',
            break_start: h.break_start ? h.break_start.slice(0, 5) : '',
            break_end: h.break_end ? h.break_end.slice(0, 5) : '',
          })),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load error');
    } finally {
      setLoading(false);
    }
  }, [dateRangeParams]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const handleCopyLink = (link: string) => {
    navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/stylist/portal', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_profile',
          bio: bio || null,
          specialties: specialtiesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to update profile');
      setSuccessMsg('Stylist profile updated.');
      await loadPortal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleSaveHours = async () => {
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/stylist/portal', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_working_hours',
          working_hours: hours.map((h) => ({
            day_of_week: h.day_of_week,
            is_working: h.is_working,
            start_time: h.is_working ? h.start_time : null,
            end_time: h.is_working ? h.end_time : null,
            break_start: h.is_working && h.break_start ? h.break_start : null,
            break_end: h.is_working && h.break_end ? h.break_end : null,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to update schedule');
      setSuccessMsg('Working hours saved.');
      await loadPortal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Schedule update failed');
    }
  };

  const handleAddDayOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dayOffDate) return;
    setError(null);
    try {
      const res = await fetch('/api/stylist/portal', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_exception',
          exception_date: dayOffDate,
          type: 'day_off',
          reason: dayOffReason || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to add day off');
      setDayOffDate('');
      setDayOffReason('');
      await loadPortal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add day off');
    }
  };

  const handleDeleteException = async (id: string) => {
    try {
      await fetch('/api/stylist/portal', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_exception', exception_id: id }),
      });
      await loadPortal();
    } catch {
      // ignore
    }
  };

  const handleStatusChange = async (apptId: string, status: 'completed' | 'no_show') => {
    setError(null);
    try {
      const res = await fetch(`/api/salon/appointments/${apptId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Status update failed');
      await loadPortal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  if (loading) {
    return <div className="p-4 md:p-8 text-sm text-slate-500">Loading stylist workspace...</div>;
  }

  if (!data?.staff) {
    return (
      <div className="p-4 md:p-8 max-w-4xl mx-auto">
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500 text-sm">
          No stylist profile is linked to this account yet. Ask your salon owner to link your profile in Staff Management.
        </div>
      </div>
    );
  }

  const { staff, compensation, ledgerSummary, payouts, appointments, exceptions } = data;
  const tz = staff.salons?.timezone || 'Asia/Kolkata';
  const salonQuery =
    staff.salons?.slug && staff.salons.slug !== 'zenyme-studio'
      ? `&salon=${encodeURIComponent(staff.salons.slug)}`
      : '';
  const bookingPath = `/book?staff=${staff.id}${salonQuery}`;
  const bookingLink = `${typeof window !== 'undefined' ? window.location.origin : ''}${bookingPath}`;

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-8">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-900 to-slate-900 rounded-2xl p-6 md:p-8 text-white shadow-xl">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-emerald-500/20 border-2 border-emerald-400/40 flex items-center justify-center text-emerald-300 font-bold text-2xl">
              {staff.name.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{staff.name}</h1>
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  {compensation ? compensation.model.replace('_', ' ') : 'Stylist'}
                </span>
              </div>
              <p className="text-indigo-200 text-sm mt-1">{staff.role_title}</p>
              <div className="flex items-center gap-4 mt-3 text-xs text-slate-300 flex-wrap">
                <span className="flex items-center gap-1 text-amber-300 font-semibold">
                  <Star className="w-4 h-4 fill-amber-300 text-amber-300" />
                  {staff.rating ?? 4.9}
                </span>
                {compensation && compensation.model !== 'booth_rent_only' && (
                  <span className="flex items-center gap-1 text-indigo-300">
                    <Award className="w-4 h-4" />
                    {compensation.commission_rate}% Commission
                  </span>
                )}
                {compensation && compensation.model !== 'commission_only' && (
                  <span className="text-slate-300">Booth Rent: ₹{compensation.booth_rent_amount}/day</span>
                )}
              </div>
            </div>
          </div>

          <Link
            href={bookingPath}
            className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-2.5 rounded-xl font-bold text-sm transition-all"
          >
            <Scissors className="w-4 h-4" />
            Preview My Booking Link
          </Link>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700">
          <CheckCircle2 className="w-4 h-4" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Earnings Ledger Summary */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Wallet className="w-5 h-5 text-emerald-600" />
            Earnings & Ledger Summary
          </h2>
          <div className="flex gap-1.5 bg-white p-1 rounded-lg border border-slate-200 text-xs font-semibold">
            {[
              { id: 'week', label: 'Last 7 Days' },
              { id: 'month', label: 'This Month' },
              { id: 'all', label: 'All Time' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id as 'week' | 'month' | 'all')}
                className={`px-3 py-1 rounded-md ${
                  period === p.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <p className="text-xs font-semibold text-slate-500 uppercase">Gross Billing</p>
            <p className="text-2xl font-bold text-slate-900 mt-2">₹{ledgerSummary.grossBilling.toLocaleString()}</p>
          </div>
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <p className="text-xs font-semibold text-slate-500 uppercase">Service Share</p>
            <p className="text-2xl font-bold text-indigo-600 mt-2">₹{ledgerSummary.commissionEarned.toLocaleString()}</p>
          </div>
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <p className="text-xs font-semibold text-slate-500 uppercase">Tips (100%)</p>
            <p className="text-2xl font-bold text-amber-600 mt-2">₹{ledgerSummary.totalTips.toLocaleString()}</p>
          </div>
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <p className="text-xs font-semibold text-slate-500 uppercase">Booth Rent</p>
            <p className="text-2xl font-bold text-rose-600 mt-2">-₹{ledgerSummary.boothRentDeduction.toLocaleString()}</p>
          </div>
          <div className="bg-gradient-to-br from-emerald-600 to-teal-700 p-5 rounded-xl text-white shadow-md sm:col-span-2 lg:col-span-1">
            <p className="text-xs font-bold uppercase text-emerald-100 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              Net Take-Home
            </p>
            <p className="text-3xl font-extrabold mt-2">₹{ledgerSummary.netTakeHome.toLocaleString()}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {/* Assigned Appointments */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">My Appointments</h3>
              <span className="bg-indigo-50 text-indigo-700 text-xs font-semibold px-2.5 py-1 rounded-full">
                {appointments.length} Bookings
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {appointments.length > 0 ? (
                appointments.map((app) => {
                  const dt = new Date(app.starts_at);
                  const dateStr = dt.toLocaleDateString('en-IN', { timeZone: tz, day: 'numeric', month: 'short' });
                  const timeStr = dt.toLocaleTimeString('en-IN', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
                  return (
                    <div key={app.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-slate-900">{app.customers.name}</p>
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                              app.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : app.status === 'cancelled' || app.status === 'no_show'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {app.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-700">
                            {app.appointment_services.map((s) => s.service_name_snapshot).join(', ')}
                          </span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1"><Calendar className="w-3 h-3" /> {dateStr}</span>
                          <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {timeStr}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 mr-2">
                          ₹{Number(app.total_price).toLocaleString()}
                        </span>
                        {(app.status === 'pending' || app.status === 'confirmed') && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStatusChange(app.id, 'completed')}
                              className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-semibold"
                            >
                              Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStatusChange(app.id, 'no_show')}
                              className="px-2.5 py-1 rounded border border-rose-200 text-rose-700 text-xs font-semibold"
                            >
                              No-show
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center text-slate-400 text-sm">
                  No appointments assigned yet. Share your booking link!
                </div>
              )}
            </div>
          </div>

          {/* Self-Service Schedule & Exceptions */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">My Working Hours & Breaks</h3>
              <button
                type="button"
                onClick={handleSaveHours}
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold"
              >
                Save Schedule
              </button>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {hours.map((row, idx) => (
                <div key={row.day_of_week} className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
                  <span className="w-10 font-semibold">{DAY_NAMES[row.day_of_week]}</span>
                  <label className="flex items-center gap-1 mr-2">
                    <input
                      type="checkbox"
                      checked={row.is_working}
                      onChange={(e) =>
                        setHours((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, is_working: e.target.checked } : r)),
                        )
                      }
                    />
                    Work
                  </label>
                  {row.is_working && (
                    <>
                      <input
                        type="time"
                        value={row.start_time}
                        onChange={(e) =>
                          setHours((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, start_time: e.target.value } : r)),
                          )
                        }
                        className="px-1.5 py-1 border border-slate-200 rounded"
                      />
                      <span>-</span>
                      <input
                        type="time"
                        value={row.end_time}
                        onChange={(e) =>
                          setHours((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, end_time: e.target.value } : r)),
                          )
                        }
                        className="px-1.5 py-1 border border-slate-200 rounded"
                      />
                    </>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-3">
              <h4 className="text-xs font-bold uppercase text-slate-500">Days Off / Time-Off Exceptions</h4>
              <form onSubmit={handleAddDayOff} className="flex flex-wrap gap-2">
                <input
                  type="date"
                  required
                  value={dayOffDate}
                  onChange={(e) => setDayOffDate(e.target.value)}
                  className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
                <input
                  type="text"
                  value={dayOffReason}
                  onChange={(e) => setDayOffReason(e.target.value)}
                  placeholder="Reason (optional)"
                  className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Day Off
                </button>
              </form>
              {exceptions.length > 0 && (
                <div className="space-y-1.5">
                  {exceptions.map((ex) => (
                    <div key={ex.id} className="flex items-center justify-between text-xs bg-slate-50 px-3 py-2 rounded">
                      <span>
                        <strong>{ex.exception_date}</strong> ({ex.type}) {ex.reason ? `• ${ex.reason}` : ''}
                      </span>
                      <button type="button" onClick={() => handleDeleteException(ex.id)} className="text-slate-400 hover:text-rose-600">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Shareable Link + Real QR Code + Profile + Payouts */}
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="bg-indigo-100 text-indigo-700 p-2.5 rounded-xl">
                <Share2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Your Direct Booking Link</h3>
                <p className="text-xs text-slate-500">Share on Instagram, WhatsApp, or cards</p>
              </div>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
              <input
                type="text"
                readOnly
                value={bookingLink}
                className="bg-transparent text-xs font-mono text-slate-700 truncate focus:outline-none flex-1"
              />
              <button
                type="button"
                onClick={() => handleCopyLink(bookingLink)}
                className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg font-semibold text-xs"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>

            <div className="border border-dashed border-slate-200 bg-slate-50/50 p-5 rounded-xl text-center space-y-3">
              <div className="inline-block bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                <QRCodeSVG value={bookingLink} size={112} />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-800">Scan & Book {staff.name.split(' ')[0]}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Clients can scan to book directly</p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-3">
            <h3 className="text-base font-bold text-slate-900">Edit Bio & Specialties</h3>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Describe your experience and signature styles"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs resize-none"
            />
            <input
              type="text"
              value={specialtiesText}
              onChange={(e) => setSpecialtiesText(e.target.value)}
              placeholder="Balayage, Haircut, Keratin"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
            />
            <button type="submit" className="w-full py-2 rounded-lg bg-slate-900 text-white text-xs font-bold">
              Save Bio & Specialties
            </button>
          </form>

          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-3">
            <h3 className="text-base font-bold text-slate-900">Payout History</h3>
            {payouts.length === 0 ? (
              <p className="text-xs text-slate-400">No settled payouts recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {payouts.map((p) => (
                  <div key={p.id} className="py-2 flex justify-between items-center">
                    <span>
                      {p.period_start} → {p.period_end}
                    </span>
                    <span className="font-bold text-slate-900">
                      ₹{Number(p.net_amount).toLocaleString()} ({p.status})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
