'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Users, Calendar, TrendingUp, DollarSign, AlertCircle, ArrowRight } from 'lucide-react';

interface OverviewResponse {
  salon: { id: string; name: string; slug: string; timezone: string };
  todayISO: string;
  metrics: {
    totalCustomers: number;
    totalAppointments: number;
    todayCount: number;
    upcomingCount: number;
    completedCount: number;
    cancelledCount: number;
    noShowCount: number;
    dailyRevenue: number;
    weeklyRevenue: number;
    monthlyRevenue: number;
  };
  todayAppointments: Array<{
    id: string;
    booking_reference: string;
    starts_at: string;
    total_price: number;
    status: string;
    staff: { id: string; name: string };
    customers: { id: string; name: string; phone_e164: string };
    appointment_services: Array<{ service_name_snapshot: string }>;
  }>;
  staffPerformance: Array<{ name: string; count: number; revenue: number }>;
  servicePerformance: Array<{ name: string; count: number; revenue: number }>;
}

export default function DashboardPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch('/api/salon/overview');
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message || 'Failed to load dashboard');
        if (active) setData(json);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="p-4 md:p-8 text-sm text-[#7C756A]">Loading salon overview...</div>;
  }

  if (error || !data) {
    return (
      <div className="p-4 md:p-8">
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          <AlertCircle className="w-4 h-4" />
          <span>{error || 'Dashboard data unavailable.'}</span>
        </div>
      </div>
    );
  }

  const { metrics, todayAppointments, staffPerformance, servicePerformance, salon } = data;
  const tz = salon.timezone || 'Asia/Kolkata';

  const stats = [
    {
      name: 'Total Customers',
      value: metrics.totalCustomers,
      sub: `${metrics.totalAppointments} total bookings`,
      icon: Users,
    },
    {
      name: 'Today / Upcoming',
      value: `${metrics.todayCount} / ${metrics.upcomingCount}`,
      sub: `${metrics.completedCount} completed • ${metrics.cancelledCount} cancelled`,
      icon: Calendar,
    },
    {
      name: 'Revenue Today',
      value: `₹${metrics.dailyRevenue.toLocaleString()}`,
      sub: `7-day: ₹${metrics.weeklyRevenue.toLocaleString()}`,
      icon: DollarSign,
    },
    {
      name: 'Monthly Revenue',
      value: `₹${metrics.monthlyRevenue.toLocaleString()}`,
      sub: `${metrics.noShowCount} no-shows recorded`,
      icon: TrendingUp,
    },
  ];

  return (
    <div className="p-4 md:p-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#262420]">{salon.name} — Overview</h1>
          <p className="text-[#7C756A] text-sm mt-1">Real-time salon operations and revenue metrics.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={salon.slug === 'zenyme-studio' ? '/book' : `/book?salon=${encodeURIComponent(salon.slug)}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-lg border border-[#E8E5DF] bg-white text-[#262420] hover:bg-[#F5F4F3] transition-colors"
          >
            <span>Public Booking Page</span>
          </Link>
          <Link
            href="/appointments"
            className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-lg bg-[#A49A87] text-[#1C1A17] hover:bg-[#8C8270] hover:text-white transition-colors"
          >
            <span>Open Calendar</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((item) => (
          <div key={item.name} className="bg-white overflow-hidden shadow-xs rounded-xl border border-[#E8E5DF] p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0 p-2.5 rounded-lg bg-[#E8E5DF]/60">
                <item.icon className="h-6 w-6 text-[#A49A87]" aria-hidden="true" />
              </div>
              <div className="ml-4 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-[#7C756A] truncate">{item.name}</dt>
                  <dd className="text-2xl font-bold text-[#262420]">{item.value}</dd>
                </dl>
              </div>
            </div>
            <p className="mt-3 text-xs text-[#968F83]">{item.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white shadow-xs rounded-xl border border-[#E8E5DF] overflow-hidden">
          <div className="p-5 border-b border-[#E8E5DF] bg-[#F5F4F3]">
            <h2 className="text-lg font-bold text-[#262420]">Today&apos;s Appointments</h2>
          </div>
          <div className="p-5">
            {todayAppointments.length > 0 ? (
              <div className="space-y-3">
                {todayAppointments.map((app) => {
                  const timeStr = new Date(app.starts_at).toLocaleTimeString('en-IN', {
                    timeZone: tz,
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                  return (
                    <div
                      key={app.id}
                      className="flex items-center justify-between p-4 bg-[#F9F8F6] rounded-xl border border-[#E8E5DF]"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-[#E8E5DF] rounded-full flex items-center justify-center text-[#6F6656] font-bold text-sm border border-[#CCC8C3]">
                          {app.customers.name.charAt(0)}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-[#262420]">{app.customers.name}</p>
                          <p className="text-[11px] text-[#7C756A] mt-0.5">
                            {timeStr} • {app.staff.name} •{' '}
                            {app.appointment_services.map((s) => s.service_name_snapshot).join(', ')}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
                          app.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : app.status === 'cancelled' || app.status === 'no_show'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-[#A49A87]/25 text-[#4B453A]'
                        }`}
                      >
                        {app.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[#968F83] text-sm py-4">No appointments scheduled for today.</p>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white shadow-xs rounded-xl border border-[#E8E5DF] p-5 space-y-3">
            <h3 className="text-base font-bold text-[#262420]">Top Stylists (Completed)</h3>
            {staffPerformance.length === 0 ? (
              <p className="text-xs text-[#968F83]">No completed appointments yet.</p>
            ) : (
              <div className="space-y-2 text-sm">
                {staffPerformance.slice(0, 5).map((s) => (
                  <div key={s.name} className="flex justify-between items-center py-1 border-b border-[#E8E5DF]/60 last:border-0">
                    <div>
                      <p className="font-semibold text-[#262420]">{s.name}</p>
                      <p className="text-[11px] text-[#7C756A]">{s.count} completed</p>
                    </div>
                    <span className="font-bold text-[#262420]">₹{s.revenue.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white shadow-xs rounded-xl border border-[#E8E5DF] p-5 space-y-3">
            <h3 className="text-base font-bold text-[#262420]">Top Services (Completed)</h3>
            {servicePerformance.length === 0 ? (
              <p className="text-xs text-[#968F83]">No completed services yet.</p>
            ) : (
              <div className="space-y-2 text-sm">
                {servicePerformance.slice(0, 5).map((s) => (
                  <div key={s.name} className="flex justify-between items-center py-1 border-b border-[#E8E5DF]/60 last:border-0">
                    <div>
                      <p className="font-semibold text-[#262420]">{s.name}</p>
                      <p className="text-[11px] text-[#7C756A]">{s.count} bookings</p>
                    </div>
                    <span className="font-bold text-[#262420]">₹{s.revenue.toLocaleString()}</span>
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
