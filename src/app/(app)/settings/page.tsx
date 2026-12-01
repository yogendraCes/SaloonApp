'use client';

import { useEffect, useState } from 'react';
import { Settings, Clock, CalendarOff, Plus, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface WorkingHourRow {
  day_of_week: number;
  is_closed: boolean;
  open_time: string;
  close_time: string;
}

interface HolidayRow {
  id: string;
  holiday_date: string;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
  reason: string | null;
}

function defaultHours(): WorkingHourRow[] {
  return DAY_NAMES.map((_, i) => ({
    day_of_week: i,
    is_closed: i === 1,
    open_time: i === 0 || i === 6 ? '09:00' : '10:00',
    close_time: i === 0 || i === 6 ? '21:30' : '21:00',
  }));
}

export default function SalonSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [street, setStreet] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('');
  const [stateVal, setStateVal] = useState('');
  const [pincode, setPincode] = useState('');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [slotInterval, setSlotInterval] = useState(15);
  const [defaultBuffer, setDefaultBuffer] = useState(0);
  const [leadMinutes, setLeadMinutes] = useState(30);
  const [cancelWindow, setCancelWindow] = useState(120);
  const [workingHours, setWorkingHours] = useState<WorkingHourRow[]>(defaultHours);
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);

  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayReason, setNewHolidayReason] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch('/api/salon/settings');
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message || 'Failed to load settings');
        if (!active) return;

        const s = json.salon;
        setName(s.name ?? '');
        setShortName(s.short_name ?? '');
        setTagline(s.tagline ?? '');
        setDescription(s.description ?? '');
        setPhone(s.phone ?? '');
        setWhatsapp(s.whatsapp_number ?? '');
        setEmail(s.email ?? '');
        const addr = (s.address_json || {}) as Record<string, string>;
        setStreet(addr.street ?? '');
        setArea(addr.area ?? '');
        setCity(addr.city ?? '');
        setStateVal(addr.state ?? '');
        setPincode(addr.pincode ?? '');
        setTimezone(s.timezone ?? 'Asia/Kolkata');
        setSlotInterval(s.slot_interval_minutes ?? 15);
        setDefaultBuffer(s.default_buffer_minutes ?? 0);
        setLeadMinutes(s.min_booking_lead_minutes ?? 30);
        setCancelWindow(s.cancellation_window_minutes ?? 120);

        if (Array.isArray(json.workingHours) && json.workingHours.length === 7) {
          setWorkingHours(
            json.workingHours.map((h: WorkingHourRow) => ({
              day_of_week: h.day_of_week,
              is_closed: h.is_closed,
              open_time: h.open_time ? h.open_time.slice(0, 5) : '10:00',
              close_time: h.close_time ? h.close_time.slice(0, 5) : '21:00',
            })),
          );
        }
        setHolidays(json.holidays ?? []);
      } catch (err) {
        if (active) {
          setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Load error' });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSaving(true);
    try {
      const res = await fetch('/api/salon/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          short_name: shortName || null,
          tagline: tagline || null,
          description: description || null,
          phone: phone || null,
          whatsapp_number: whatsapp || null,
          email: email || null,
          address_json: { street, area, city, state: stateVal, pincode },
          timezone,
          slot_interval_minutes: slotInterval,
          default_buffer_minutes: defaultBuffer,
          min_booking_lead_minutes: leadMinutes,
          cancellation_window_minutes: cancelWindow,
          working_hours: workingHours,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to save settings');
      setMessage({ type: 'ok', text: 'Salon settings and operating hours saved.' });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHolidayDate) return;
    setMessage(null);
    try {
      const res = await fetch('/api/salon/holidays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          holiday_date: newHolidayDate,
          is_closed: true,
          reason: newHolidayReason || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to add holiday');
      setHolidays((prev) =>
        [...prev.filter((h) => h.holiday_date !== json.holiday.holiday_date), json.holiday].sort(
          (a, b) => a.holiday_date.localeCompare(b.holiday_date),
        ),
      );
      setNewHolidayDate('');
      setNewHolidayReason('');
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to add holiday' });
    }
  };

  const handleDeleteHoliday = async (id: string) => {
    try {
      const res = await fetch(`/api/salon/holidays?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete holiday');
      setHolidays((prev) => prev.filter((h) => h.id !== id));
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed' });
    }
  };

  if (loading) {
    return <div className="p-6 text-sm text-[#7C756A]">Loading salon settings...</div>;
  }

  return (
    <div className="p-4 md:p-8 max-w-5xl space-y-8">
      <div className="flex items-center gap-3">
        <Settings className="w-7 h-7 text-[#8C8270]" />
        <div>
          <h1 className="text-2xl font-bold text-[#262420]">Salon Settings</h1>
          <p className="text-sm text-[#7C756A]">Manage salon profile, booking rules, operating hours, and holidays.</p>
        </div>
      </div>

      {message && (
        <div
          className={`flex items-center gap-2 rounded-lg px-4 py-3 text-xs font-medium border ${
            message.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {message.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{message.text}</span>
        </div>
      )}

      <form onSubmit={handleSaveSettings} className="space-y-6">
        <div className="bg-white rounded-xl border border-[#E8E5DF] p-6 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-[#262420]">Profile & Contact</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
                Salon Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
                Short Name
              </label>
              <input
                type="text"
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
                Tagline
              </label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm resize-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
                Phone
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
                WhatsApp Number
              </label>
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
                City
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
                Street & Area
              </label>
              <input
                type="text"
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                placeholder="Plot 42, 100 Feet Road"
                className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
                Pincode
              </label>
              <input
                type="text"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E8E5DF] p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#8C8270]" />
            <h2 className="text-base font-bold text-[#262420]">Booking Rules & Operating Hours</h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
                Timezone
              </label>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
                Slot Interval (min)
              </label>
              <select
                value={slotInterval}
                onChange={(e) => setSlotInterval(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm bg-white"
              >
                {[10, 15, 20, 30, 60].map((v) => (
                  <option key={v} value={v}>
                    {v} mins
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
                Default Buffer (min)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={defaultBuffer}
                onChange={(e) => setDefaultBuffer(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#605B52] mb-1">
                Lead Time (min)
              </label>
              <input
                type="number"
                min={0}
                value={leadMinutes}
                onChange={(e) => setLeadMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
              />
            </div>
          </div>

          <div className="divide-y divide-[#E8E5DF] border border-[#E8E5DF] rounded-lg overflow-hidden">
            {workingHours.map((row, idx) => (
              <div key={row.day_of_week} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#F9F8F6]/60">
                <span className="w-28 text-sm font-semibold text-[#262420]">
                  {DAY_NAMES[row.day_of_week]}
                </span>
                <label className="flex items-center gap-2 text-xs font-medium text-[#605B52]">
                  <input
                    type="checkbox"
                    checked={row.is_closed}
                    onChange={(e) =>
                      setWorkingHours((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, is_closed: e.target.checked } : r)),
                      )
                    }
                  />
                  Closed
                </label>
                {!row.is_closed ? (
                  <div className="flex items-center gap-2 text-sm">
                    <input
                      type="time"
                      value={row.open_time}
                      onChange={(e) =>
                        setWorkingHours((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, open_time: e.target.value } : r)),
                        )
                      }
                      className="px-2 py-1 border border-[#CCC8C3] rounded bg-white text-xs"
                    />
                    <span className="text-[#7C756A]">to</span>
                    <input
                      type="time"
                      value={row.close_time}
                      onChange={(e) =>
                        setWorkingHours((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, close_time: e.target.value } : r)),
                        )
                      }
                      className="px-2 py-1 border border-[#CCC8C3] rounded bg-white text-xs"
                    />
                  </div>
                ) : (
                  <span className="text-xs font-semibold text-rose-600">Closed all day</span>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg text-sm font-bold text-[#1C1A17] bg-[#A49A87] hover:bg-[#8C8270] hover:text-white transition-colors disabled:opacity-70"
            >
              {saving ? 'Saving...' : 'Save Salon Settings'}
            </button>
          </div>
        </div>
      </form>

      <div className="bg-white rounded-xl border border-[#E8E5DF] p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <CalendarOff className="w-5 h-5 text-[#8C8270]" />
          <h2 className="text-base font-bold text-[#262420]">Holidays & Exceptional Closures</h2>
        </div>

        <form onSubmit={handleAddHoliday} className="flex flex-wrap gap-3">
          <input
            type="date"
            required
            value={newHolidayDate}
            onChange={(e) => setNewHolidayDate(e.target.value)}
            className="px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
          />
          <input
            type="text"
            value={newHolidayReason}
            onChange={(e) => setNewHolidayReason(e.target.value)}
            placeholder="Reason (e.g. Diwali Closure)"
            className="flex-1 min-w-[200px] px-3 py-2 border border-[#CCC8C3] rounded-lg text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold bg-[#A49A87] text-[#1C1A17] hover:bg-[#8C8270] hover:text-white transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Holiday
          </button>
        </form>

        {holidays.length === 0 ? (
          <p className="text-xs text-[#968F83]">No upcoming holidays configured.</p>
        ) : (
          <div className="divide-y divide-[#E8E5DF] border border-[#E8E5DF] rounded-lg">
            {holidays.map((h) => (
              <div key={h.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <div>
                  <span className="font-semibold text-[#262420]">{h.holiday_date}</span>
                  {h.reason && <span className="text-xs text-[#7C756A] ml-2">• {h.reason}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteHoliday(h.id)}
                  className="p-1.5 text-[#968F83] hover:text-rose-600 rounded"
                  aria-label="Delete holiday"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
