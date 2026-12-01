'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Clock, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getLocalDateISO } from '@/lib/date';
import { getZonedDateAndMinutes } from '@/lib/booking/availability';
import {
  BookingModal,
  AppointmentDetailModal,
  type CalendarAppointment,
  type CalendarCustomer,
  type CalendarService,
  type CalendarStaff,
} from '@/components/BookingModal';

const HOURS = Array.from({ length: 13 }, (_, i) => i + 9); // 9 AM to 9 PM
const PX_PER_MIN = 1.6;

export default function AppointmentsPage() {
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [statusFilter, setStatusFilter] = useState('all');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [staff, setStaff] = useState<CalendarStaff[]>([]);
  const [services, setServices] = useState<CalendarService[]>([]);
  const [customers, setCustomers] = useState<CalendarCustomer[]>([]);
  const [appointments, setAppointments] = useState<CalendarAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<{ staffId: string; time: string } | null>(null);
  const [detailAppointment, setDetailAppointment] = useState<CalendarAppointment | null>(null);

  const formattedDate = getLocalDateISO(currentDate);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const params = new URLSearchParams({ date: formattedDate, status: statusFilter });
      const res = await fetch(`/api/salon/appointments?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to load appointments');
      setTimezone(json.salon?.timezone || 'Asia/Kolkata');
      setStaff(json.staff ?? []);
      setAppointments(json.appointments ?? []);
      setServices(json.services ?? []);
      setCustomers(json.customers ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load appointments');
    } finally {
      setLoading(false);
    }
  }, [formattedDate, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const groupedAppointments = useMemo(() => {
    const groups: Record<string, CalendarAppointment[]> = {};
    for (const app of appointments) {
      const label = new Date(app.starts_at).toLocaleTimeString('en-IN', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
      });
      if (!groups[label]) groups[label] = [];
      groups[label].push(app);
    }
    return groups;
  }, [appointments, timezone]);

  const handlePrevDay = () => {
    setCurrentDate((d) => {
      const next = new Date(d);
      next.setDate(d.getDate() - 1);
      return next;
    });
  };

  const handleNextDay = () => {
    setCurrentDate((d) => {
      const next = new Date(d);
      next.setDate(d.getDate() + 1);
      return next;
    });
  };

  const openBookingModal = (staffId?: string, time?: string) => {
    setSelectedSlot(staffId && time ? { staffId, time } : null);
    setIsBookingOpen(true);
  };

  const getAppointmentLayout = (app: CalendarAppointment) => {
    const zoned = getZonedDateAndMinutes(new Date(app.starts_at), timezone);
    const startMinutes = zoned.minutes - 9 * 60;
    const px = Math.max(app.total_duration_minutes * PX_PER_MIN, 28);
    return {
      style: { top: `${Math.max(startMinutes, 0) * PX_PER_MIN}px`, height: `${px}px` },
      px,
      timeStr: new Date(app.starts_at).toLocaleTimeString('en-IN', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
  };

  return (
    <div className="flex flex-col h-full bg-slate-50">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 md:p-6 border-b border-slate-200 bg-white flex-shrink-0">
        <div className="flex flex-wrap items-center gap-3 md:gap-4">
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">Appointments</h1>
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            <button type="button" onClick={handlePrevDay} className="p-1.5 hover:bg-white rounded-md">
              <ChevronLeft className="w-4 h-4 text-slate-600" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentDate(new Date())}
              className="px-3 py-1 text-sm font-semibold text-slate-700 hover:bg-white rounded-md"
            >
              Today
            </button>
            <button type="button" onClick={handleNextDay} className="p-1.5 hover:bg-white rounded-md">
              <ChevronRight className="w-4 h-4 text-slate-600" />
            </button>
          </div>
          <span className="text-base md:text-lg font-semibold text-slate-700">
            {currentDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
          </span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
            <option value="no_show">No-show</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => openBookingModal()}
          className="hidden md:flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 font-semibold shadow-sm text-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Add Booking</span>
        </button>
      </div>

      {error && (
        <div className="m-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="p-6 text-sm text-slate-500">Loading calendar...</div>
      ) : (
        <>
          <div className="hidden md:flex flex-1 overflow-auto bg-slate-50">
            <div className="w-14 md:w-20 flex-shrink-0 border-r border-slate-200 bg-white">
              <div className="h-14 border-b border-slate-200" />
              {HOURS.map((hour) => (
                <div key={hour} className="h-24 border-b border-slate-100 relative pr-4">
                  <span className="absolute -top-2.5 right-3 text-[11px] text-slate-400 font-medium uppercase">
                    {hour > 12 ? `${hour - 12} PM` : hour === 12 ? '12 PM' : `${hour} AM`}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex-1 flex min-w-max">
              {staff.map((member) => {
                const memberAppointments = appointments.filter((a) => a.staff_id === member.id);
                return (
                  <div key={member.id} className="flex-1 min-w-[200px] md:min-w-[260px] border-r border-slate-200 bg-white/50">
                    <div className="h-14 border-b border-slate-200 flex flex-col items-center justify-center sticky top-0 bg-white/80 backdrop-blur-sm z-10">
                      <span className="font-semibold text-sm text-slate-900">{member.name}</span>
                      <span className="text-[10px] font-medium text-slate-400 uppercase">{member.role_title}</span>
                    </div>

                    <div className="relative">
                      {HOURS.map((hour) => (
                        <div key={hour} className="h-24 border-b border-slate-100 relative">
                          <div
                            role="button"
                            onClick={() => openBookingModal(member.id, `${hour.toString().padStart(2, '0')}:00`)}
                            className="absolute top-0 left-0 w-full h-1/2 hover:bg-indigo-50/50 cursor-pointer border-b border-slate-50 z-0"
                          />
                          <div
                            role="button"
                            onClick={() => openBookingModal(member.id, `${hour.toString().padStart(2, '0')}:30`)}
                            className="absolute bottom-0 left-0 w-full h-1/2 hover:bg-indigo-50/50 cursor-pointer z-0"
                          />
                        </div>
                      ))}

                      {memberAppointments.map((app) => {
                        const { style, px, timeStr } = getAppointmentLayout(app);
                        const isSmall = px <= 48;
                        const isLarge = px >= 96;
                        const serviceNames = app.appointment_services.map((s) => s.service_name_snapshot).join(', ');

                        return (
                          <div
                            key={app.id}
                            role="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetailAppointment(app);
                            }}
                            className={cn(
                              'absolute left-1.5 right-1.5 rounded-lg shadow-sm border overflow-hidden cursor-pointer hover:opacity-95 z-20',
                              isSmall ? 'p-1.5' : 'p-2.5 flex flex-col justify-between',
                              app.status === 'cancelled' || app.status === 'no_show'
                                ? 'bg-slate-100 border-slate-200 text-slate-400 line-through'
                                : app.status === 'completed'
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : member.color,
                            )}
                            style={style}
                          >
                            <p className="text-xs font-semibold truncate">{app.customers.name}</p>
                            {!isSmall && <p className="text-[11px] truncate opacity-85">{serviceNames}</p>}
                            {isLarge && (
                              <p className="text-[10px] opacity-70 flex items-center gap-1">
                                <Clock className="w-3 h-3" /> {timeStr} ({app.total_duration_minutes}m)
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto bg-slate-50 flex flex-col md:hidden p-4 space-y-6 pb-28">
            {Object.entries(groupedAppointments).length > 0 ? (
              Object.entries(groupedAppointments).map(([time, apps]) => (
                <div key={time} className="space-y-3">
                  <h3 className="text-sm font-bold text-slate-500 sticky top-0 bg-slate-50 py-1 z-10">{time}</h3>
                  <div className="space-y-2">
                    {apps.map((app) => (
                      <div
                        key={app.id}
                        role="button"
                        onClick={() => setDetailAppointment(app)}
                        className="flex flex-col p-3 rounded-xl border bg-white shadow-sm"
                      >
                        <div className="flex justify-between items-start mb-1">
                          <span className="font-semibold text-sm">{app.customers.name}</span>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100">
                            {app.total_duration_minutes}m
                          </span>
                        </div>
                        <div className="flex justify-between items-center text-xs text-slate-500">
                          <span className="truncate pr-2">
                            {app.appointment_services.map((s) => s.service_name_snapshot).join(', ')}
                          </span>
                          <span>{app.staff.name}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-slate-400 space-y-3 pt-10">
                <Clock className="w-10 h-10 opacity-20" />
                <p className="text-sm font-medium">No appointments on this date.</p>
              </div>
            )}
          </div>
        </>
      )}

      <div className="md:hidden fixed bottom-0 left-0 right-0 p-4 bg-white border-t border-slate-200 z-30">
        <button
          type="button"
          onClick={() => openBookingModal()}
          className="w-full flex items-center justify-center gap-2 bg-indigo-600 text-white px-4 py-3.5 rounded-xl font-bold text-base"
        >
          <Plus className="w-5 h-5" />
          New Booking
        </button>
      </div>

      <BookingModal
        isOpen={isBookingOpen}
        onClose={() => setIsBookingOpen(false)}
        onSuccess={loadData}
        initialData={selectedSlot}
        currentDate={formattedDate}
        staff={staff}
        services={services}
        customers={customers}
      />
      <AppointmentDetailModal
        appointment={detailAppointment}
        timezone={timezone}
        onClose={() => setDetailAppointment(null)}
        onUpdated={loadData}
      />
    </div>
  );
}
