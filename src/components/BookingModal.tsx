'use client';

import { useEffect, useState } from 'react';
import { X, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatTime12h } from '@/lib/scheduling';

export interface CalendarStaff {
  id: string;
  name: string;
  role_title: string;
  color: string;
}

export interface CalendarService {
  id: string;
  name: string;
  duration_minutes: number;
  price: number;
}

export interface CalendarCustomer {
  id: string;
  name: string;
  phone_e164: string;
}

export interface CalendarAppointment {
  id: string;
  booking_reference: string;
  customer_id: string;
  staff_id: string;
  starts_at: string;
  ends_at: string;
  total_duration_minutes: number;
  total_price: number;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';
  tips_amount: number;
  notes: string | null;
  customers: { id: string; name: string; phone_e164: string; email: string | null };
  staff: { id: string; name: string; role_title: string; color: string };
  appointment_services: Array<{
    service_id: string;
    service_name_snapshot: string;
    duration_minutes_snapshot: number;
    price_snapshot: number;
  }>;
}

const TIME_SLOTS = Array.from({ length: 48 }, (_, i) => {
  const mins = 9 * 60 + i * 15;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}).filter((t) => t <= '21:00');

export function BookingModal({
  isOpen,
  onClose,
  onSuccess,
  initialData,
  currentDate,
  staff,
  services,
  customers,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialData?: { staffId: string; time: string } | null;
  currentDate: string;
  staff: CalendarStaff[];
  services: CalendarService[];
  customers: CalendarCustomer[];
}) {
  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>(
    customers.length > 0 ? 'existing' : 'new',
  );
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [staffId, setStaffId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [startTime, setStartTime] = useState('10:00');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setCustomerMode(customers.length > 0 ? 'existing' : 'new');
      setCustomerId(customers[0]?.id ?? '');
      setCustomerName('');
      setCustomerPhone('');
      setStaffId(initialData?.staffId || staff[0]?.id || '');
      setServiceId(services[0]?.id || '');
      setStartTime(initialData?.time || '10:00');
      setNotes('');
    }
  }, [isOpen, initialData, customers, staff, services]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const payload = {
        staffId,
        serviceIds: [serviceId],
        date: currentDate,
        time: startTime,
        ...(customerMode === 'existing'
          ? { customerId }
          : { customerName, customerPhone }),
        notes: notes || undefined,
      };

      const res = await fetch('/api/salon/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Booking failed');
      onSuccess();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create booking');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-t-xl sm:rounded-lg shadow-xl w-full sm:max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
          <h2 className="text-base font-bold text-slate-900">New Walk-in / Internal Booking</h2>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-md">
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mx-6 mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {customers.length > 0 && (
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setCustomerMode('existing')}
                className={`flex-1 py-1.5 rounded-lg font-semibold border ${
                  customerMode === 'existing' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                Existing Customer
              </button>
              <button
                type="button"
                onClick={() => setCustomerMode('new')}
                className={`flex-1 py-1.5 rounded-lg font-semibold border ${
                  customerMode === 'new' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                New Walk-in
              </button>
            </div>
          )}

          {customerMode === 'existing' && customers.length > 0 ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Customer *</label>
              <select
                required
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-sm"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone_e164})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Name *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Client name"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Phone *</label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="9876543210"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Service *</label>
            <select
              required
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-sm"
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.duration_minutes}m — ₹{s.price})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Stylist *</label>
              <select
                required
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-sm"
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Start Time *</label>
              <select
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-sm"
              >
                {TIME_SLOTS.map((t) => (
                  <option key={t} value={t}>
                    {formatTime12h(t)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-semibold text-slate-700 border border-slate-200 rounded-lg">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? 'Booking...' : 'Confirm Booking'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AppointmentDetailModal({
  appointment,
  timezone,
  onClose,
  onUpdated,
}: {
  appointment: CalendarAppointment | null;
  timezone: string;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [tips, setTips] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'card'>('cash');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (appointment) {
      setTips(Number(appointment.tips_amount ?? 0));
      setErrorMsg(null);
    }
  }, [appointment]);

  if (!appointment) return null;

  const updateStatus = async (status: 'completed' | 'cancelled' | 'no_show') => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/salon/appointments/${appointment.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          status === 'completed'
            ? { status, tips_amount: tips, payment_method: paymentMethod }
            : { status },
        ),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Update failed');
      onUpdated();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const startStr = new Date(appointment.starts_at).toLocaleTimeString('en-IN', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
  });
  const dateStr = new Date(appointment.starts_at).toLocaleDateString('en-IN', {
    timeZone: timezone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const canAct = appointment.status === 'pending' || appointment.status === 'confirmed';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-t-xl sm:rounded-lg shadow-xl w-full sm:max-w-sm max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h2 className="text-base font-bold text-slate-900">Appointment Details</h2>
            <p className="text-[11px] font-mono text-slate-500">{appointment.booking_reference}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-md">
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mx-5 mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {errorMsg}
          </div>
        )}

        <div className="p-6 space-y-3 text-sm">
          <Row label="Customer" value={appointment.customers.name} isBold />
          <Row label="Phone" value={appointment.customers.phone_e164} />
          <Row
            label="Services"
            value={appointment.appointment_services.map((s) => s.service_name_snapshot).join(', ')}
          />
          <Row label="Total" value={`₹${Number(appointment.total_price).toLocaleString()}`} isBold />
          <Row label="Stylist" value={appointment.staff.name} />
          <Row label="Date" value={dateStr} />
          <Row label="Time" value={`${startStr} (${appointment.total_duration_minutes}m)`} />
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Status</span>
            <span
              className={cn(
                'inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider',
                appointment.status === 'completed'
                  ? 'bg-emerald-50 text-emerald-700'
                  : appointment.status === 'cancelled' || appointment.status === 'no_show'
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-amber-50 text-amber-700',
              )}
            >
              {appointment.status}
            </span>
          </div>

          {canAct && (
            <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Tips (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={tips}
                  onChange={(e) => setTips(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Payment</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as 'cash' | 'upi' | 'card')}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {canAct && (
          <div className="flex flex-wrap gap-2 p-4 border-t border-slate-100 bg-slate-50/50">
            <button
              type="button"
              disabled={saving}
              onClick={() => updateStatus('cancelled')}
              className="px-3 py-2 text-xs font-semibold text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => updateStatus('no_show')}
              className="px-3 py-2 text-xs font-semibold text-amber-700 bg-white border border-amber-200 rounded-lg hover:bg-amber-50"
            >
              No-show
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => updateStatus('completed')}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
            >
              <CheckCircle2 className="w-4 h-4" />
              Complete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ label, value, isBold }: { label: string; value: string; isBold?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{label}</span>
      <span className={cn('text-sm text-slate-900 text-right', isBold ? 'font-bold' : 'font-medium')}>{value}</span>
    </div>
  );
}
