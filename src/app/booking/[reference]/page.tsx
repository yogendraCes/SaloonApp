'use client';

import { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Scissors, Calendar, Clock, AlertCircle, CheckCircle2 } from 'lucide-react';

interface GuestBookingDetail {
  booking_reference: string;
  starts_at: string;
  total_price: number;
  status: string;
  salons: { name: string; timezone: string };
  staff: { name: string };
  appointment_services: Array<{ service_name_snapshot: string }>;
}

function GuestBookingView() {
  const params = useParams<{ reference: string }>();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const reference = params.reference;

  const [booking, setBooking] = useState<GuestBookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(`/api/bookings/${reference}?token=${encodeURIComponent(token)}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message || 'Unable to load booking');
        if (active) setBooking(json.booking);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load booking');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [reference, token]);

  const handleCancel = async () => {
    setError(null);
    try {
      const res = await fetch(`/api/bookings/${reference}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-guest-token': token,
        },
        body: JSON.stringify({ action: 'cancel', reason: 'Cancelled via guest link' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Cancel failed');
      setBooking((prev) => (prev ? { ...prev, status: 'cancelled' } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancel failed');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#1C1A17] flex items-center justify-center text-[#968F83] text-sm">
        Loading booking {reference}...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#1C1A17] text-[#E8E5DF] p-6 flex items-center justify-center">
      <div className="max-w-md w-full bg-[#262420] border border-[#968F83]/30 rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-[#A49A87] text-[#1C1A17]">
            <Scissors className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-[#A49A87]">Booking Details</p>
            <h1 className="text-lg font-bold font-mono">{reference}</h1>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/60 p-3 text-xs text-rose-200">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {booking && (
          <div className="space-y-3 text-sm bg-[#1C1A17] p-4 rounded-xl border border-[#968F83]/20">
            <div className="flex justify-between">
              <span className="text-[#968F83]">Status</span>
              <span className="font-bold uppercase text-xs text-[#A5A58D]">{booking.status}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#968F83]">Services</span>
              <span className="font-semibold text-right">
                {booking.appointment_services.map((s) => s.service_name_snapshot).join(', ')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#968F83]">Stylist</span>
              <span>{booking.staff.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#968F83] inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Date</span>
              <span>
                {new Date(booking.starts_at).toLocaleDateString('en-IN', {
                  timeZone: booking.salons.timezone,
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#968F83] inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Time</span>
              <span>
                {new Date(booking.starts_at).toLocaleTimeString('en-IN', {
                  timeZone: booking.salons.timezone,
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#968F83]/20">
              <span className="text-[#968F83]">Total</span>
              <span className="font-bold text-[#A49A87]">₹{Number(booking.total_price).toLocaleString()}</span>
            </div>
          </div>
        )}

        {booking?.status === 'confirmed' && (
          <button
            type="button"
            onClick={handleCancel}
            className="w-full py-2.5 rounded-xl text-xs font-bold border border-rose-500/40 bg-rose-950/50 text-rose-200 hover:bg-rose-900/60"
          >
            Cancel Appointment
          </button>
        )}

        {booking?.status === 'cancelled' && (
          <div className="flex items-center gap-2 text-xs text-emerald-400 justify-center">
            <CheckCircle2 className="w-4 h-4" />
            <span>This appointment has been cancelled.</span>
          </div>
        )}

        <Link
          href="/book"
          className="block w-full text-center py-2.5 rounded-xl text-xs font-bold bg-[#A49A87] text-[#1C1A17]"
        >
          Book Another Visit
        </Link>
      </div>
    </div>
  );
}

export default function GuestBookingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#1C1A17]" />}>
      <GuestBookingView />
    </Suspense>
  );
}
