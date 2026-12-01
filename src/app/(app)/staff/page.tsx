'use client';

import { useEffect, useState } from 'react';
import { Plus, X, Edit2, Power, Award, Home, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CompensationModel, DbService, DbStaff } from '@/types/database';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const STAFF_COLORS = [
  { name: 'Pink', value: 'bg-pink-100 border-pink-200 text-pink-700' },
  { name: 'Blue', value: 'bg-blue-100 border-blue-200 text-blue-700' },
  { name: 'Purple', value: 'bg-purple-100 border-purple-200 text-purple-700' },
  { name: 'Green', value: 'bg-green-100 border-green-200 text-green-700' },
  { name: 'Amber', value: 'bg-amber-100 border-amber-200 text-amber-700' },
  { name: 'Indigo', value: 'bg-indigo-100 border-indigo-200 text-indigo-700' },
  { name: 'Rose', value: 'bg-rose-100 border-rose-200 text-rose-700' },
  { name: 'Cyan', value: 'bg-cyan-100 border-cyan-200 text-cyan-700' },
];

interface StaffWorkingHour {
  day_of_week: number;
  is_working: boolean;
  start_time: string;
  end_time: string;
  break_start: string;
  break_end: string;
}

interface EnrichedStaff extends DbStaff {
  service_ids: string[];
  working_hours: StaffWorkingHour[];
  compensation: {
    model: CompensationModel;
    commission_rate: number;
    booth_rent_amount: number;
    booth_rent_cadence: 'daily_worked' | 'daily_scheduled';
  } | null;
}

function defaultStaffHours(): StaffWorkingHour[] {
  return DAY_NAMES.map((_, i) => ({
    day_of_week: i,
    is_working: i !== 1,
    start_time: i === 0 || i === 6 ? '09:00' : '10:00',
    end_time: i === 0 || i === 6 ? '21:30' : '21:00',
    break_start: '',
    break_end: '',
  }));
}

export default function StaffPage() {
  const [staff, setStaff] = useState<EnrichedStaff[]>([]);
  const [services, setServices] = useState<DbService[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<EnrichedStaff | null>(null);

  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [bio, setBio] = useState('');
  const [specialtiesText, setSpecialtiesText] = useState('');
  const [color, setColor] = useState(STAFF_COLORS[0].value);
  const [model, setModel] = useState<CompensationModel>('hybrid');
  const [commissionRate, setCommissionRate] = useState(70);
  const [boothRent, setBoothRent] = useState(250);
  const [cadence, setCadence] = useState<'daily_worked' | 'daily_scheduled'>('daily_worked');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [workingHours, setWorkingHours] = useState<StaffWorkingHour[]>(defaultStaffHours);

  const loadData = async () => {
    setError(null);
    try {
      const [staffRes, srvRes] = await Promise.all([
        fetch('/api/salon/staff'),
        fetch('/api/salon/services'),
      ]);
      const [staffJson, srvJson] = await Promise.all([staffRes.json(), srvRes.json()]);
      if (!staffRes.ok) throw new Error(staffJson?.error?.message || 'Failed to load staff');
      if (!srvRes.ok) throw new Error(srvJson?.error?.message || 'Failed to load services');
      setStaff(staffJson.staff ?? []);
      setServices(srvJson.services ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openModal = (member?: EnrichedStaff) => {
    if (member) {
      setEditingStaff(member);
      setName(member.name);
      setRoleTitle(member.role_title);
      setBio(member.bio ?? '');
      setSpecialtiesText((member.specialties ?? []).join(', '));
      setColor(member.color || STAFF_COLORS[0].value);
      setModel(member.compensation?.model ?? 'hybrid');
      setCommissionRate(Number(member.compensation?.commission_rate ?? 70));
      setBoothRent(Number(member.compensation?.booth_rent_amount ?? 250));
      setCadence(member.compensation?.booth_rent_cadence ?? 'daily_worked');
      setSelectedServiceIds(member.service_ids ?? []);
      if (member.working_hours && member.working_hours.length === 7) {
        setWorkingHours(
          member.working_hours.map((h) => ({
            day_of_week: h.day_of_week,
            is_working: h.is_working,
            start_time: h.start_time ? h.start_time.slice(0, 5) : '10:00',
            end_time: h.end_time ? h.end_time.slice(0, 5) : '21:00',
            break_start: h.break_start ? h.break_start.slice(0, 5) : '',
            break_end: h.break_end ? h.break_end.slice(0, 5) : '',
          })),
        );
      } else {
        setWorkingHours(defaultStaffHours());
      }
    } else {
      setEditingStaff(null);
      setName('');
      setRoleTitle('Senior Stylist');
      setBio('');
      setSpecialtiesText('');
      setColor(STAFF_COLORS[0].value);
      setModel('hybrid');
      setCommissionRate(70);
      setBoothRent(250);
      setCadence('daily_worked');
      setSelectedServiceIds(services.filter((s) => s.is_active).map((s) => s.id));
      setWorkingHours(defaultStaffHours());
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name,
        role_title: roleTitle,
        bio: bio || null,
        specialties: specialtiesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        color,
        service_ids: selectedServiceIds,
        compensation: {
          model,
          commission_rate: model === 'booth_rent_only' ? 0 : commissionRate,
          booth_rent_amount: model === 'commission_only' ? 0 : boothRent,
          booth_rent_cadence: cadence,
        },
        working_hours: workingHours.map((h) => ({
          day_of_week: h.day_of_week,
          is_working: h.is_working,
          start_time: h.is_working ? h.start_time : null,
          end_time: h.is_working ? h.end_time : null,
          break_start: h.is_working && h.break_start ? h.break_start : null,
          break_end: h.is_working && h.break_end ? h.break_end : null,
        })),
      };

      const url = editingStaff ? `/api/salon/staff/${editingStaff.id}` : '/api/salon/staff';
      const method = editingStaff ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to save staff member');

      await loadData();
      setIsModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (member: EnrichedStaff) => {
    setError(null);
    try {
      const res = await fetch(`/api/salon/staff/${member.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !member.is_active }),
      });
      if (!res.ok) throw new Error('Failed to update status');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  if (loading) {
    return <div className="p-4 md:p-8 text-sm text-slate-500">Loading staff...</div>;
  }

  return (
    <div className="p-4 md:p-8">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6 md:mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Staff & Freelancer Management</h1>
          <p className="text-slate-500 mt-1">Manage team profiles, assigned services, compensation models, and working hours.</p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors font-semibold shadow-sm text-sm"
        >
          <Plus className="w-4 h-4" />
          Add Staff / Freelancer
        </button>
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white shadow-sm rounded-lg border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider">Staff Name</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider">Role</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider">Compensation</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider">Services</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staff.map((member) => (
                <tr key={member.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-4 px-3 md:px-6">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 font-bold text-xs">
                        {member.name.charAt(0)}
                      </div>
                      <span className="text-sm font-semibold text-slate-900">{member.name}</span>
                    </div>
                  </td>
                  <td className="py-4 px-3 md:px-6 text-sm text-slate-600">{member.role_title}</td>
                  <td className="py-4 px-3 md:px-6 text-xs text-slate-700">
                    {member.compensation ? (
                      <div className="flex flex-wrap gap-1.5">
                        {member.compensation.model !== 'booth_rent_only' && (
                          <span className="bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100 inline-flex items-center gap-1 font-semibold text-indigo-700">
                            <Award className="w-3 h-3" />
                            {member.compensation.commission_rate}%
                          </span>
                        )}
                        {member.compensation.model !== 'commission_only' && (
                          <span className="bg-slate-100 px-2 py-0.5 rounded inline-flex items-center gap-1 font-semibold">
                            <Home className="w-3 h-3" />
                            ₹{member.compensation.booth_rent_amount}/day
                          </span>
                        )}
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-4 px-3 md:px-6 text-xs text-slate-500">
                    {member.service_ids.length} assigned
                  </td>
                  <td className="py-4 px-3 md:px-6">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        member.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {member.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="py-4 px-3 md:px-6 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => openModal(member)}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-md"
                      title="Edit Staff"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(member)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md"
                      title={member.is_active ? 'Deactivate Staff' : 'Activate Staff'}
                    >
                      <Power className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {staff.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 text-sm">
                    No staff added yet. Add your first stylist!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsModalOpen(false);
          }}
        >
          <div className="bg-white rounded-t-xl sm:rounded-lg shadow-xl w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50 sticky top-0 z-10">
              <h2 className="text-base font-bold text-slate-900">
                {editingStaff ? 'Edit Staff Member' : 'Add New Staff'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-md hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Role / Title *</label>
                  <input
                    type="text"
                    required
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Bio</label>
                  <textarea
                    rows={2}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm resize-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Specialties (comma-separated)
                  </label>
                  <textarea
                    rows={2}
                    value={specialtiesText}
                    onChange={(e) => setSpecialtiesText(e.target.value)}
                    placeholder="Balayage, Haircut, Keratin"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm resize-none"
                  />
                </div>
              </div>

              <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/50">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">Compensation Model</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Model</label>
                    <select
                      value={model}
                      onChange={(e) => setModel(e.target.value as CompensationModel)}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                    >
                      <option value="commission_only">Commission Only</option>
                      <option value="booth_rent_only">Booth Rent Only</option>
                      <option value="hybrid">Hybrid (Commission + Rent)</option>
                    </select>
                  </div>
                  {model !== 'booth_rent_only' && (
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">Commission (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={commissionRate}
                        onChange={(e) => setCommissionRate(Number(e.target.value))}
                        className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm"
                      />
                    </div>
                  )}
                  {model !== 'commission_only' && (
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">Daily Booth Rent (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={boothRent}
                        onChange={(e) => setBoothRent(Number(e.target.value))}
                        className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-2">
                  Assigned Services
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-3">
                  {services.map((srv) => {
                    const checked = selectedServiceIds.includes(srv.id);
                    return (
                      <label key={srv.id} className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedServiceIds((prev) =>
                              e.target.checked ? [...prev, srv.id] : prev.filter((id) => id !== srv.id),
                            )
                          }
                        />
                        <span>{srv.name}</span>
                      </label>
                    );
                  })}
                  {services.length === 0 && (
                    <span className="text-xs text-slate-400">Add services first to assign them.</span>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-2">
                  Weekly Working Hours & Breaks
                </label>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {workingHours.map((row, idx) => (
                    <div key={row.day_of_week} className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
                      <span className="w-10 font-semibold">{DAY_NAMES[row.day_of_week]}</span>
                      <label className="flex items-center gap-1 mr-2">
                        <input
                          type="checkbox"
                          checked={row.is_working}
                          onChange={(e) =>
                            setWorkingHours((prev) =>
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
                              setWorkingHours((prev) =>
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
                              setWorkingHours((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, end_time: e.target.value } : r)),
                              )
                            }
                            className="px-1.5 py-1 border border-slate-200 rounded"
                          />
                          <span className="text-slate-400 ml-1">Break:</span>
                          <input
                            type="time"
                            value={row.break_start}
                            onChange={(e) =>
                              setWorkingHours((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, break_start: e.target.value } : r)),
                              )
                            }
                            className="px-1.5 py-1 border border-slate-200 rounded"
                          />
                          <span>-</span>
                          <input
                            type="time"
                            value={row.break_end}
                            onChange={(e) =>
                              setWorkingHours((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, break_end: e.target.value } : r)),
                              )
                            }
                            className="px-1.5 py-1 border border-slate-200 rounded"
                          />
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-2">Calendar Color</label>
                <div className="grid grid-cols-4 gap-2">
                  {STAFF_COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setColor(c.value)}
                      className={cn(
                        'h-9 rounded-md border text-[10px] font-bold uppercase',
                        c.value,
                        color === c.value ? 'ring-2 ring-indigo-500 ring-offset-1' : 'opacity-60 hover:opacity-100',
                      )}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingStaff ? 'Save Changes' : 'Add Staff'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
