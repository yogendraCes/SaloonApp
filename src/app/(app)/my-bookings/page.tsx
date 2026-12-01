'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { getLocalDateISO } from '@/lib/date';
import { formatTime12h } from '@/lib/scheduling';
import {
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  Phone,
  Plus,
  RefreshCw,
} from 'lucide-react';

interface CustomerAppointment {
  id: string;
  booking_reference: string;
  staff_id: string;
  starts_at: string;
  ends_at: string;
  total_duration_minutes: number;
  total_price: number;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';
  notes: string | null;
  salons: { slug: string; name: string; timezone: string };
  staff: { id: string; name: string; role_title: string };
  appointment_services: Array<{
    service_id: string;
    service_name_snapshot: string;
    duration_minutes_snapshot: number;
    price_snapshot: number;
  }>;
}

function formatZoned(iso: string, tz: string) {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString('en-IN', { timeZone: tz, day: 'numeric', month: 'short', year: 'numeric' }),
    time: d.toLocaleTimeString('en-IN', { timeZone: tz, hour: '2-digit', minute: '2-digit' }),
  };
}

export default function MyBookingsPage() {
  const [appointments, setAppointments] = useState<CustomerAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Claim guest history via OTP
  const [claimPhone, setClaimPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpDevHint, setOtpDevHint] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);

  // Reschedule modal
  const [rescheduleTarget, setRescheduleTarget] = useState<CustomerAppointment | null>(null);
  const [resDate, setResDate] = useState(() => getLocalDateISO());
  const [resSlots, setResSlots] = useState<Array<{ time: string; available: boolean }>>([]);
  const [resTime, setResTime] = useState('');
  const [resLoading, setResLoading] = useState(false);

  const loadBookings = async () => {
    setError(null);
    try {
      const res = await fetch('/api/customer/appointments');
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to load bookings');
      setAppointments(json.appointments ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBookings();
  }, []);

  const upcoming = useMemo(
    () =>
      appointments.filter(
        (a) => (a.status === 'pending' || a.status === 'confirmed') && new Date(a.starts_at).getTime() >= Date.now() - 3600_000,
      ),
    [appointments],
  );
  const history = useMemo(
    () => appointments.filter((a) => !upcoming.some((u) => u.id === a.id)),
    [appointments, upcoming],
  );

  // Fetch reschedule slots
  useEffect(() => {
    if (!rescheduleTarget) return;
    let active = true;
    async function loadSlots() {
      if (!rescheduleTarget) return;
      setResLoading(true);
      try {
        const serviceIds = rescheduleTarget.appointment_services.map((s) => s.service_id).join(',');
        const params = new URLSearchParams({
          salonSlug: rescheduleTarget.salons.slug,
          date: resDate,
          staffId: rescheduleTarget.staff_id,
          serviceIds,
        });
        const res = await fetch(`/api/availability?${params.toString()}`);
        const json = await res.json();
        if (!active) return;
        const list = json.slots ?? [];
        setResSlots(list);
        const first = list.find((s: { available: boolean }) => s.available);
        setResTime(first?.time ?? '');
      } catch {
        if (active) setResSlots([]);
      } finally {
        if (active) setResLoading(false);
      }
    }
    loadSlots();
    return () => {
      active = false;
    };
  }, [rescheduleTarget, resDate]);

  const handleCancel = async (ref: string) => {
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/bookings/${ref}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel', reason: 'Cancelled by customer' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Cancel failed');
      setSuccessMsg(`Booking ${ref} cancelled.`);
      await loadBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancel failed');
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !resTime) return;
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/bookings/${rescheduleTarget.booking_reference}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reschedule', date: resDate, time: resTime }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Reschedule failed');
      setSuccessMsg(`Booking ${rescheduleTarget.booking_reference} rescheduled.`);
      setRescheduleTarget(null);
      await loadBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reschedule failed');
    }
  };

  const handleSendClaimOtp = async () => {
    setError(null);
    setClaiming(true);
    try {
      const res = await fetch('/api/bookings/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ salonSlug: 'zenyme-studio', phone: claimPhone }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to send OTP');
      setOtpSent(true);
      setOtpDevHint(json.devPreviewCode ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP send failed');
    } finally {
      setClaiming(false);
    }
  };

  const handleVerifyAndClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setClaiming(true);
    try {
      const verRes = await fetch('/api/bookings/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ salonSlug: 'zenyme-studio', phone: claimPhone, code: otpCode }),
      });
      const verJson = await verRes.json();
      if (!verRes.ok) throw new Error(verJson?.error?.message || 'OTP verification failed');

      const claimRes = await fetch('/api/customer/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: claimPhone,
          otpVerificationToken: verJson.otpVerificationToken,
        }),
      });
      const claimJson = await claimRes.json();
      if (!claimRes.ok) throw new Error(claimJson?.error?.message || 'Claim failed');

      setSuccessMsg(`Phone verified! Claimed ${claimJson.claimedCount} guest booking profile(s).`);
      setOtpSent(false);
      setOtpCode('');
      await loadBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Claim failed');
    } finally {
      setClaiming(false);
    }
  };

  if (loading) {
    return <div className="p-4 md:p-8 text-sm text-[#7C756A]">Loading your bookings...</div>;
  }

  return (
    <div className="p-4 md:p-8 max-w-5xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#262420]">My Bookings</h1>
          <p className="text-sm text-[#7C756A]">View upcoming appointments, reschedule, or claim past guest visits.</p>
        </div>
        <Link
          href="/book"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold bg-[#A49A87] text-[#1C1A17] hover:bg-[#8C8270] hover:text-white transition-colors"
        >
          <Plus className="w-4 h-4" />
          New Booking
        </Link>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Upcoming */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[#262420]">Upcoming Appointments ({upcoming.length})</h2>
        {upcoming.length === 0 ? (
          <div className="bg-white rounded-xl border border-[#E8E5DF] p-6 text-sm text-[#7C756A]">
            No upcoming appointments.{' '}
            <Link href="/book" className="font-semibold text-[#6F6656] underline">
              Book a slot
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {upcoming.map((appt) => {
              const dt = formatZoned(appt.starts_at, appt.salons.timezone);
              return (
                <div key={appt.id} className="bg-white rounded-xl border border-[#E8E5DF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold bg-[#E8E5DF] px-2 py-0.5 rounded text-[#2C2923]">
                        {appt.booking_reference}
                      </span>
                      <span className="text-xs font-semibold uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                        {appt.status}
                      </span>
                    </div>
                    <p className="font-bold text-sm text-[#262420]">
                      {appt.appointment_services.map((s) => s.service_name_snapshot).join(', ')}
                    </p>
                    <p className="text-xs text-[#605B52] flex items-center gap-3 flex-wrap">
                      <span>Stylist: <strong>{appt.staff.name}</strong></span>
                      <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> {dt.date}</span>
                      <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {dt.time}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleTarget(appt);
                        setResDate(getLocalDateISO(new Date(appt.starts_at)));
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#CCC8C3] hover:bg-[#F5F4F3]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reschedule
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCancel(appt.booking_reference)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-rose-200 text-rose-700 hover:bg-rose-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Claim Guest Bookings */}
      <section className="bg-white rounded-xl border border-[#E8E5DF] p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <Phone className="w-5 h-5 text-[#8C8270]" />
          <div>
            <h2 className="text-base font-bold text-[#262420]">Booked as a Guest Previously?</h2>
            <p className="text-xs text-[#7C756A]">
              Verify your phone number with OTP to claim your past and upcoming guest bookings.
            </p>
          </div>
        </div>

        <form onSubmit={handleVerifyAndClaim} className="space-y-3 max-w-md">
          <div className="flex gap-2">
            <input
              type="tel"
              required
              value={claimPhone}
              onChange={(e) => {
                setClaimPhone(e.target.value);
                setOtpSent(false);
              }}
              placeholder="e.g. 9876543210"
              className="flex-1 px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
            />
            <button
              type="button"
              disabled={claiming || claimPhone.trim().length < 7}
              onClick={handleSendClaimOtp}
              className="px-4 py-2 rounded-lg text-xs font-bold bg-[#E8E5DF] hover:bg-[#D8D3C8] text-[#2C2923] disabled:opacity-50"
            >
              {otpSent ? 'Resend OTP' : 'Send OTP'}
            </button>
          </div>

          {otpSent && (
            <div className="space-y-2">
              {otpDevHint && (
                <p className="text-xs font-mono text-[#6F6656]">Dev OTP: {otpDevHint}</p>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="6-digit OTP"
                  className="flex-1 px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm font-mono"
                />
                <button
                  type="submit"
                  disabled={claiming || otpCode.length !== 6}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-[#A49A87] text-[#1C1A17] hover:bg-[#8C8270] hover:text-white disabled:opacity-50"
                >
                  {claiming ? 'Claiming...' : 'Verify & Claim'}
                </button>
              </div>
            </div>
          )}
        </form>
      </section>

      {/* History */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[#262420]">Booking History ({history.length})</h2>
        {history.length === 0 ? (
          <p className="text-xs text-[#968F83]">No past bookings yet.</p>
        ) : (
          <div className="bg-white rounded-xl border border-[#E8E5DF] divide-y divide-[#E8E5DF]">
            {history.map((appt) => {
              const dt = formatZoned(appt.starts_at, appt.salons.timezone);
              return (
                <div key={appt.id} className="p-4 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-semibold text-[#262420]">
                      {appt.appointment_services.map((s) => s.service_name_snapshot).join(', ')}
                    </p>
                    <p className="text-xs text-[#7C756A]">
                      {appt.booking_reference} • {appt.staff.name} • {dt.date} {dt.time}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-[#262420]">₹{Number(appt.total_price).toLocaleString()}</p>
                    <span className="text-[10px] font-bold uppercase text-[#7C756A]">{appt.status}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRescheduleTarget(null);
          }}
        >
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#262420]">
                Reschedule {rescheduleTarget.booking_reference}
              </h3>
              <button type="button" onClick={() => setRescheduleTarget(null)}>
                <X className="w-5 h-5 text-[#7C756A]" />
              </button>
            </div>
            <form onSubmit={handleRescheduleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-[#605B52] mb-1">New Date</label>
                <input
                  type="date"
                  value={resDate}
                  min={getLocalDateISO()}
                  onChange={(e) => setResDate(e.target.value)}
                  className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#605B52] mb-1">Available Times</label>
                {resLoading ? (
                  <p className="text-xs text-[#7C756A]">Loading slots...</p>
                ) : resSlots.length === 0 ? (
                  <p className="text-xs text-rose-600">No slots available on this date.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 max-h-44 overflow-y-auto">
                    {resSlots.map((slot) => (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setResTime(slot.time)}
                        className={`py-2 rounded-lg text-xs font-bold border ${
                          !slot.available
                            ? 'opacity-40 line-through bg-slate-50'
                            : resTime === slot.time
                              ? 'bg-[#A49A87] text-[#1C1A17] border-[#A49A87]'
                              : 'bg-white border-[#CCC8C3]'
                        }`}
                      >
                        {formatTime12h(slot.time)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="px-4 py-2 text-xs font-semibold border border-[#CCC8C3] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!resTime}
                  className="px-4 py-2 text-xs font-bold bg-[#A49A87] text-[#1C1A17] rounded-lg disabled:opacity-50"
                >
                  Confirm New Time
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
