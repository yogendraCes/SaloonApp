'use client';

import { SALON_CONFIG } from '@/config/salon.config';
import { getLocalDateISO } from '@/lib/date';
import { formatTime12h } from '@/lib/scheduling';
import type { DbSalon, DbService, DbStaff } from '@/types/database';
import { useState, useMemo, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Scissors,
  Clock,
  CheckCircle2,
  Sparkles,
  Star,
  ChevronRight,
  ChevronLeft,
  MessageSquare,
  Building2,
  Phone,
  Calendar,
  User,
  ShieldCheck,
  AlertCircle,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';

interface SlotItem {
  time: string;
  available: boolean;
  availableStaffIds: string[];
}

interface ConfirmedBooking {
  appointmentId: string;
  bookingReference: string;
  startsAt: string;
  endsAt: string;
  totalPrice: number;
  staffId: string;
  guestAccessToken?: string;
}

function BookingWizard() {
  const searchParams = useSearchParams();

  const [salon, setSalon] = useState<DbSalon | null>(null);
  const [services, setServices] = useState<DbService[]>([]);
  const [staff, setStaff] = useState<DbStaff[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedServices, setSelectedServices] = useState<DbService[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<string>('any');
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateISO());
  const [selectedTime, setSelectedTime] = useState<string>('');

  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');

  // OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpDevHint, setOtpDevHint] = useState<string | null>(null);
  const [otpToken, setOtpToken] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<ConfirmedBooking | null>(null);
  const [cancelledSuccess, setCancelledSuccess] = useState(false);

  // Load public catalog from PostgreSQL
  const salonSlugParam = searchParams.get('salon') || 'zenyme-studio';

  useEffect(() => {
    let active = true;
    async function loadCatalog() {
      try {
        const res = await fetch(`/api/public/salon?slug=${encodeURIComponent(salonSlugParam)}`);
        const json = await res.json();
        if (!active) return;
        setSalon(json.salon ?? null);
        setServices(json.services ?? []);
        setStaff(json.staff ?? []);

        const staffParam = searchParams.get('staff') || searchParams.get('stylist');
        const serviceParam = searchParams.get('service');

        if (staffParam && (json.staff ?? []).some((s: DbStaff) => s.id === staffParam)) {
          setSelectedStaffId(staffParam);
        }
        if (serviceParam) {
          const found = (json.services ?? []).find((s: DbService) => s.id === serviceParam);
          if (found) {
            setSelectedServices([found]);
            setStep(2);
          }
        }
      } catch {
        if (active) setErrorMsg('Unable to load salon services right now.');
      } finally {
        if (active) setCatalogLoading(false);
      }
    }
    loadCatalog();
    return () => {
      active = false;
    };
  }, [searchParams, salonSlugParam]);

  const totalDuration = useMemo(
    () => selectedServices.reduce((sum, s) => sum + s.duration_minutes, 0),
    [selectedServices],
  );
  const totalPrice = useMemo(
    () => selectedServices.reduce((sum, s) => sum + Number(s.price), 0),
    [selectedServices],
  );

  // Next 14 days
  const availableDates = useMemo(() => {
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() + i);
      return {
        iso: getLocalDateISO(d),
        dayName: d.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: d.getDate(),
        month: d.toLocaleDateString('en-US', { month: 'short' }),
      };
    });
  }, []);

  // Fetch real 15-minute availability whenever step 3 is active or inputs change
  useEffect(() => {
    if (step !== 3 || selectedServices.length === 0) return;
    let active = true;
    async function fetchSlots() {
      setSlotsLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams({
          salonSlug: salon?.slug || 'zenyme-studio',
          date: selectedDate,
          staffId: selectedStaffId,
          serviceIds: selectedServices.map((s) => s.id).join(','),
        });
        const res = await fetch(`/api/availability?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message || 'Failed to load slots');
        if (!active) return;

        const fetched: SlotItem[] = json.slots ?? [];
        setSlots(fetched);
        const stillValid = fetched.some((s) => s.time === selectedTime && s.available);
        if (!stillValid) {
          const firstOpen = fetched.find((s) => s.available);
          setSelectedTime(firstOpen?.time ?? '');
        }
      } catch (err) {
        if (active) {
          setSlots([]);
          setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch availability');
        }
      } finally {
        if (active) setSlotsLoading(false);
      }
    }
    fetchSlots();
    return () => {
      active = false;
    };
  }, [step, selectedDate, selectedStaffId, selectedServices, salon?.slug, selectedTime]);

  const toggleService = (srv: DbService) => {
    setSelectedServices((prev) =>
      prev.some((s) => s.id === srv.id)
        ? prev.filter((s) => s.id !== srv.id)
        : [...prev, srv],
    );
  };

  const handleSendOtp = async () => {
    setErrorMsg(null);
    setOtpLoading(true);
    try {
      const res = await fetch('/api/bookings/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          salonSlug: salon?.slug || 'zenyme-studio',
          phone: customerPhone,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to send OTP');
      setOtpSent(true);
      setOtpDevHint(json.devPreviewCode ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send OTP');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setErrorMsg(null);
    setOtpLoading(true);
    try {
      const res = await fetch('/api/bookings/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          salonSlug: salon?.slug || 'zenyme-studio',
          phone: customerPhone,
          code: otpCode,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'OTP verification failed');
      setOtpToken(json.otpVerificationToken);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OTP verification failed');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (selectedServices.length === 0 || !selectedTime) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          salonSlug: salon?.slug || 'zenyme-studio',
          staffId: selectedStaffId,
          serviceIds: selectedServices.map((s) => s.id),
          date: selectedDate,
          time: selectedTime,
          customerName,
          customerPhone,
          customerEmail: customerEmail || undefined,
          notes: notes || undefined,
          idempotencyKey: crypto.randomUUID(),
          otpVerificationToken: otpToken || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json?.error?.code === 'SLOT_UNAVAILABLE') {
          setStep(3);
        }
        throw new Error(json?.error?.message || 'Booking failed');
      }

      setConfirmed({
        ...json.booking,
        guestAccessToken: json.guestAccessToken,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to confirm booking');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelConfirmed = async () => {
    if (!confirmed) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/bookings/${confirmed.bookingReference}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(confirmed.guestAccessToken ? { 'x-guest-token': confirmed.guestAccessToken } : {}),
        },
        body: JSON.stringify({ action: 'cancel', reason: 'Cancelled by client' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Unable to cancel booking');
      setCancelledSuccess(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cancel failed');
    } finally {
      setSubmitting(false);
    }
  };

  const assignedStylist = staff.find((s) => s.id === (confirmed?.staffId || selectedStaffId));
  const whatsappNumber = salon?.whatsapp_number || SALON_CONFIG.contact.whatsappNumber;
  const whatsAppMessage = encodeURIComponent(
    `Hello ${salon?.name || SALON_CONFIG.name}! ✂️\n\nI just scheduled an appointment:\n` +
      `• Ref: ${confirmed?.bookingReference ?? ''}\n` +
      `• Services: ${selectedServices.map((s) => s.name).join(', ')} (₹${totalPrice})\n` +
      `• Stylist: ${assignedStylist?.name || 'Any Available'}\n` +
      `• Date: ${selectedDate} at ${formatTime12h(selectedTime)}\n` +
      `• Customer: ${customerName} (${customerPhone})\n` +
      (notes ? `• Notes: ${notes}\n` : '') +
      `\nLooking forward to my visit!`,
  );
  const whatsAppLink = `https://wa.me/${whatsappNumber}?text=${whatsAppMessage}`;

  if (catalogLoading) {
    return (
      <div className="min-h-screen bg-[#1C1A17] flex items-center justify-center text-[#968F83] text-sm">
        Loading Zenyme Studio booking experience...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#1C1A17] text-[#E8E5DF] font-sans pb-16">
      <header className="border-b border-[#968F83]/30 bg-[#1C1A17]/90 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 text-lg font-bold text-[#E8E5DF] group">
            <div className="bg-gradient-to-tr from-[#A49A87] to-[#A5A58D] text-[#1C1A17] p-2 rounded-xl shadow-md">
              <Scissors className="w-5 h-5 text-[#1C1A17] stroke-[2.5]" />
            </div>
            <div>
              <span className="tracking-tight text-[#E8E5DF] block leading-tight">
                {salon?.short_name || SALON_CONFIG.shortName}
              </span>
              <span className="text-[10px] text-[#A49A87] font-medium tracking-widest uppercase">
                Online Booking
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/" className="text-xs text-[#968F83] hover:text-[#E8E5DF] transition-colors">
              Back to Home
            </Link>
            <Link
              href="/login"
              className="text-xs text-[#CCC8C3] hover:text-[#E8E5DF] flex items-center gap-1.5 font-medium bg-[#262420] hover:bg-[#332F2A] px-3 py-1.5 rounded-lg border border-[#968F83]/40 transition-colors"
            >
              <Building2 className="w-3.5 h-3.5 text-[#A49A87]" />
              <span>Staff Portal</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8">
        {!confirmed && (
          <div className="mb-8">
            <div className="flex items-center justify-between max-w-md mx-auto mb-3">
              {[
                { num: 1, label: 'Services' },
                { num: 2, label: 'Stylist' },
                { num: 3, label: 'Date & Time' },
                { num: 4, label: 'Verify & Book' },
              ].map((s) => (
                <div key={s.num} className="flex flex-col items-center">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                      step >= s.num
                        ? 'bg-[#A49A87] text-[#1C1A17] shadow-md'
                        : 'bg-[#262420] text-[#968F83] border border-[#968F83]/30'
                    }`}
                  >
                    {s.num}
                  </div>
                  <span
                    className={`text-[11px] mt-1 font-medium ${
                      step >= s.num ? 'text-[#A49A87]' : 'text-[#968F83]'
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
              ))}
            </div>
            <div className="w-full bg-[#262420] h-1 rounded-full overflow-hidden max-w-md mx-auto">
              <div
                className="bg-gradient-to-r from-[#A49A87] to-[#A5A58D] h-full transition-all duration-300"
                style={{ width: `${((step - 1) / 3) * 100}%` }}
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-xs text-rose-200">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {confirmed ? (
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-6 md:p-8 space-y-6 shadow-2xl">
            <div className="text-center space-y-3">
              <div
                className={`w-16 h-16 border-2 rounded-full flex items-center justify-center mx-auto ${
                  cancelledSuccess
                    ? 'bg-rose-500/20 border-rose-500/40 text-rose-400'
                    : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                }`}
              >
                {cancelledSuccess ? <XCircle className="w-10 h-10" /> : <CheckCircle2 className="w-10 h-10" />}
              </div>
              <h2 className="text-2xl font-bold text-white">
                {cancelledSuccess ? 'Appointment Cancelled' : 'Appointment Confirmed!'}
              </h2>
              <p className="text-slate-400 text-sm">
                Booking Reference:{' '}
                <span className="font-mono font-bold text-amber-400">{confirmed.bookingReference}</span>
              </p>
            </div>

            <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 space-y-3 text-sm">
              <div className="flex justify-between border-b border-slate-800/80 pb-2">
                <span className="text-slate-400">Services:</span>
                <span className="font-bold text-white text-right">
                  {selectedServices.map((s) => s.name).join(', ')}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-800/80 pb-2">
                <span className="text-slate-400">Master Stylist:</span>
                <span className="font-bold text-amber-400">{assignedStylist?.name}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800/80 pb-2">
                <span className="text-slate-400">Date & Time:</span>
                <span className="font-bold text-white">
                  {selectedDate} at {formatTime12h(selectedTime)}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-800/80 pb-2">
                <span className="text-slate-400">Client:</span>
                <span className="font-medium text-white">
                  {customerName} ({customerPhone})
                </span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-slate-400">Total ({totalDuration} mins):</span>
                <span className="font-extrabold text-amber-400 text-lg">
                  ₹{Number(confirmed.totalPrice).toLocaleString()}
                </span>
              </div>
            </div>

            {!cancelledSuccess && (
              <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
                  <MessageSquare className="w-4 h-4" />
                  <span>WhatsApp Concierge</span>
                </div>
                <a
                  href={whatsAppLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-4 rounded-xl transition-all text-sm"
                >
                  <MessageSquare className="w-4 h-4 fill-white" />
                  <span>Share Booking on WhatsApp</span>
                </a>
              </div>
            )}

            <div className="flex items-center gap-2 text-xs text-slate-400 justify-center flex-wrap">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Slot locked in PostgreSQL with real-time double-booking protection.</span>
              {confirmed.guestAccessToken && (
                <Link
                  href={`/booking/${confirmed.bookingReference}?token=${encodeURIComponent(confirmed.guestAccessToken)}`}
                  className="text-amber-400 underline ml-1"
                >
                  Manage Booking &rarr;
                </Link>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              {!cancelledSuccess && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCancelConfirmed}
                  className="w-full bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 font-bold py-3 rounded-xl transition-colors text-sm"
                >
                  Cancel Appointment
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setConfirmed(null);
                  setCancelledSuccess(false);
                  setOtpToken(null);
                  setOtpSent(false);
                  setOtpCode('');
                  setStep(1);
                }}
                className="w-full bg-slate-800 hover:bg-slate-700 text-white font-bold py-3 rounded-xl transition-colors text-sm"
              >
                Book Another Appointment
              </button>
              <Link
                href="/"
                className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-3 rounded-xl transition-colors text-sm text-center flex items-center justify-center"
              >
                Back to Website
              </Link>
            </div>
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 md:p-8 shadow-xl">
            {step === 1 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-white">Choose Your Services</h2>
                    <p className="text-xs text-slate-400 mt-0.5">Select one or more treatments for your visit.</p>
                  </div>
                  <Sparkles className="w-5 h-5 text-amber-400" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                  {services.map((service) => {
                    const isSelected = selectedServices.some((s) => s.id === service.id);
                    return (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() => toggleService(service)}
                        className={`text-left p-4 rounded-xl border transition-all flex flex-col justify-between ${
                          isSelected
                            ? 'bg-amber-500/10 border-amber-500 ring-2 ring-amber-500/30 text-white'
                            : 'bg-slate-950 border-slate-800 hover:border-slate-700 text-slate-300'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-sm text-white">{service.name}</p>
                            <span className="text-sm font-extrabold text-amber-400">
                              ₹{Number(service.price).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-amber-400/80" />
                            <span>{service.duration_minutes} mins</span>
                            <span>•</span>
                            <span>{service.category}</span>
                          </p>
                        </div>
                        <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
                          <span className="text-slate-400">Includes consultation</span>
                          <span className={`text-[11px] font-semibold ${isSelected ? 'text-amber-400' : 'text-slate-500'}`}>
                            {isSelected ? 'Selected ✓' : 'Select'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={selectedServices.length === 0}
                  onClick={() => setStep(2)}
                  className="w-full mt-6 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold py-3.5 rounded-xl transition-all flex items-center justify-center gap-2"
                >
                  <span>
                    Continue ({selectedServices.length} selected • {totalDuration}m • ₹{totalPrice.toLocaleString()})
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-white">Choose Your Stylist</h2>
                    <p className="text-xs text-slate-400 mt-0.5">Pick a preferred artist or let us assign the first available.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs text-amber-400 hover:underline flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Back
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedStaffId('any')}
                  className={`w-full text-left p-4 rounded-xl border transition-all flex items-center justify-between ${
                    selectedStaffId === 'any'
                      ? 'bg-amber-500/10 border-amber-500 ring-2 ring-amber-500/30 text-white'
                      : 'bg-slate-950 border-slate-800 hover:border-slate-700 text-slate-300'
                  }`}
                >
                  <div>
                    <p className="font-bold text-sm text-white">Any Available Master Stylist</p>
                    <p className="text-xs text-slate-400 mt-0.5">Fastest availability across all qualified artists</p>
                  </div>
                  <span className="text-xs font-semibold text-amber-400">
                    {selectedStaffId === 'any' ? 'Selected ✓' : 'Select'}
                  </span>
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {staff.map((member) => (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setSelectedStaffId(member.id)}
                      className={`text-left p-4 rounded-xl border transition-all ${
                        selectedStaffId === member.id
                          ? 'bg-amber-500/10 border-amber-500 ring-2 ring-amber-500/30 text-white'
                          : 'bg-slate-950 border-slate-800 hover:border-slate-700 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center font-bold text-lg flex-shrink-0 border border-amber-500/30">
                          {member.name.charAt(0)}
                        </div>
                        <div>
                          <p className="font-bold text-sm text-white">{member.name}</p>
                          <p className="text-xs text-slate-400">{member.role_title}</p>
                          <div className="flex items-center gap-1 mt-1 text-xs text-amber-400">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            <span className="font-semibold">{member.rating ?? 4.9}</span>
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="w-full mt-6 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-3.5 rounded-xl transition-all flex items-center justify-center gap-2"
                >
                  <span>Continue to Date & Time</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-white">Select Date & Time (15-min Slots)</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Duration: {totalDuration} mins • Total: ₹{totalPrice.toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="text-xs text-amber-400 hover:underline flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Back
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-amber-400" />
                    <span>Choose Date</span>
                  </label>
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                    {availableDates.slice(0, 7).map((d) => (
                      <button
                        key={d.iso}
                        type="button"
                        onClick={() => setSelectedDate(d.iso)}
                        className={`p-2.5 rounded-xl border text-center transition-all ${
                          selectedDate === d.iso
                            ? 'bg-amber-500 border-amber-400 text-slate-950 font-bold'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        <p className="text-[10px] uppercase font-bold">{d.dayName}</p>
                        <p className="text-lg font-extrabold my-0.5">{d.dayNum}</p>
                        <p className="text-[9px]">{d.month}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span>Available Times</span>
                  </label>

                  {slotsLoading ? (
                    <div className="py-8 text-center text-xs text-slate-400">Checking real-time availability...</div>
                  ) : slots.length === 0 ? (
                    <div className="py-8 text-center text-xs text-rose-300 bg-slate-950 rounded-xl border border-slate-800">
                      Salon or selected stylist is closed/unavailable on this date. Please pick another day.
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                      {slots.map((slot) => (
                        <button
                          key={slot.time}
                          type="button"
                          disabled={!slot.available}
                          onClick={() => setSelectedTime(slot.time)}
                          className={`py-2.5 px-2 rounded-xl border text-xs font-bold transition-all ${
                            !slot.available
                              ? 'bg-slate-950/60 border-slate-900 text-slate-600 cursor-not-allowed opacity-40 line-through'
                              : selectedTime === slot.time
                                ? 'bg-amber-500 border-amber-400 text-slate-950 ring-2 ring-amber-400'
                                : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-amber-500/50'
                          }`}
                        >
                          {formatTime12h(slot.time)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!selectedTime || slotsLoading}
                  onClick={() => setStep(4)}
                  className="w-full mt-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold py-3.5 rounded-xl transition-all flex items-center justify-center gap-2"
                >
                  <span>Continue to Verification</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {step === 4 && (
              <form onSubmit={handleConfirmBooking} className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-white">Verify Phone & Confirm</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {selectedDate} at {formatTime12h(selectedTime)} • ₹{totalPrice.toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="text-xs text-amber-400 hover:underline flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Back
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Full Name *</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-500 absolute left-3 top-3.5" />
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="e.g. Rahul Sharma"
                        className="w-full pl-9 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">
                      Phone Number (OTP Verification Required) *
                    </label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-3.5" />
                        <input
                          type="tel"
                          required
                          disabled={Boolean(otpToken)}
                          value={customerPhone}
                          onChange={(e) => {
                            setCustomerPhone(e.target.value);
                            setOtpSent(false);
                            setOtpToken(null);
                          }}
                          placeholder="e.g. 9876543210"
                          className="w-full pl-9 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500 disabled:opacity-60"
                        />
                      </div>
                      {!otpToken && (
                        <button
                          type="button"
                          disabled={otpLoading || customerPhone.trim().length < 7}
                          onClick={handleSendOtp}
                          className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold border border-slate-700 disabled:opacity-50"
                        >
                          {otpLoading ? 'Sending...' : otpSent ? 'Resend OTP' : 'Send OTP'}
                        </button>
                      )}
                    </div>
                  </div>

                  {otpSent && !otpToken && (
                    <div className="p-3.5 rounded-xl bg-slate-950 border border-amber-500/30 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-semibold">Enter 6-digit OTP</span>
                        {otpDevHint && (
                          <span className="font-mono text-amber-400">Dev OTP: {otpDevHint}</span>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          maxLength={6}
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value)}
                          placeholder="6-digit code"
                          className="flex-1 px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white tracking-widest font-mono"
                        />
                        <button
                          type="button"
                          disabled={otpLoading || otpCode.length !== 6}
                          onClick={handleVerifyOtp}
                          className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-50"
                        >
                          Verify
                        </button>
                      </div>
                    </div>
                  )}

                  {otpToken && (
                    <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Phone verified</span>
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">
                      Email Address (Optional)
                    </label>
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="e.g. rahul@example.com"
                      className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">
                      Special Requests (Optional)
                    </label>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={2}
                      placeholder="Any styling preferences or notes"
                      className="w-full px-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500 resize-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !otpToken}
                  className="w-full mt-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold py-3.5 rounded-xl transition-all text-sm flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submitting ? 'Confirming...' : 'Confirm & Lock Appointment'}</span>
                </button>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function PublicBookingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#1C1A17] flex items-center justify-center text-[#968F83] text-sm">
          Loading booking experience...
        </div>
      }
    >
      <BookingWizard />
    </Suspense>
  );
}
