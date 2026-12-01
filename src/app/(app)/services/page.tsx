'use client';

import { useEffect, useState } from 'react';
import { Plus, X, Edit2, Power, AlertCircle } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { serviceInputSchema } from '@/lib/validators/salon';
import type { DbService } from '@/types/database';
import * as z from 'zod';

type ServiceFormValues = z.infer<typeof serviceInputSchema>;

const SERVICE_CATEGORIES = [
  'Hair & Styling',
  'Color & Treatments',
  'Beard & Grooming',
  'Skin & Spa',
  'Other',
];

export default function ServicesPage() {
  const [services, setServices] = useState<DbService[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<DbService | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ServiceFormValues>({
    resolver: zodResolver(serviceInputSchema),
  });

  const loadServices = async () => {
    setError(null);
    try {
      const res = await fetch('/api/salon/services');
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to load services');
      setServices(json.services ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load services');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadServices();
  }, []);

  const openModal = (service?: DbService) => {
    if (service) {
      setEditingService(service);
      reset({
        category: service.category,
        name: service.name,
        description: service.description ?? '',
        duration_minutes: service.duration_minutes,
        buffer_minutes: service.buffer_minutes ?? undefined,
        price: Number(service.price),
        is_active: service.is_active,
      });
    } else {
      setEditingService(null);
      reset({
        category: SERVICE_CATEGORIES[0],
        name: '',
        description: '',
        duration_minutes: 30,
        buffer_minutes: undefined,
        price: 500,
        is_active: true,
      });
    }
    setIsModalOpen(true);
  };

  const onSubmit = async (data: ServiceFormValues) => {
    setSaving(true);
    setError(null);
    try {
      const url = editingService
        ? `/api/salon/services/${editingService.id}`
        : '/api/salon/services';
      const method = editingService ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to save service');

      await loadServices();
      setIsModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (service: DbService) => {
    setError(null);
    try {
      const res = await fetch(`/api/salon/services/${service.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !service.is_active }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to update status');
      setServices((prev) => prev.map((s) => (s.id === service.id ? json.service : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  if (loading) {
    return <div className="p-4 md:p-8 text-sm text-slate-500">Loading services...</div>;
  }

  return (
    <div className="p-4 md:p-8">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6 md:mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Services</h1>
          <p className="text-slate-500 mt-1">Configure your salon&apos;s service menu, categories, durations, and pricing.</p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors font-semibold shadow-sm text-sm"
        >
          <Plus className="w-4 h-4" />
          Add Service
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
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider">Service</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider">Category</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider">Duration</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider">Price</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {services.map((service) => (
                <tr key={service.id} className="hover:bg-slate-50 transition-colors group">
                  <td className="py-4 px-3 md:px-6">
                    <p className="text-sm font-semibold text-slate-900">{service.name}</p>
                    {service.description && (
                      <p className="text-xs text-slate-400 truncate max-w-xs">{service.description}</p>
                    )}
                  </td>
                  <td className="py-4 px-3 md:px-6 text-xs font-medium text-slate-600">{service.category}</td>
                  <td className="py-4 px-3 md:px-6 text-sm text-slate-600">
                    {service.duration_minutes} mins
                    {service.buffer_minutes ? (
                      <span className="text-xs text-slate-400 ml-1">(+{service.buffer_minutes}m buf)</span>
                    ) : null}
                  </td>
                  <td className="py-4 px-3 md:px-6 text-sm font-bold text-slate-900">
                    ₹{Number(service.price).toLocaleString()}
                  </td>
                  <td className="py-4 px-3 md:px-6">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        service.is_active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {service.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="py-4 px-3 md:px-6 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => openModal(service)}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors"
                      title="Edit Service"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(service)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                      title={service.is_active ? 'Deactivate Service' : 'Activate Service'}
                    >
                      <Power className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {services.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 text-sm">
                    No services found. Add your first service!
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
          <div className="bg-white rounded-t-xl sm:rounded-lg shadow-xl w-full sm:max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <h2 className="text-base font-bold text-slate-900">
                {editingService ? 'Edit Service' : 'Add New Service'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-md hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Category *
                </label>
                <select
                  {...register('category')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                >
                  {SERVICE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Service Name *
                </label>
                <input
                  type="text"
                  {...register('name')}
                  placeholder="e.g. Signature Haircut"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
                {errors.name && <p className="mt-1 text-[10px] text-rose-500">{errors.name.message}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  {...register('description')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm resize-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Duration (m) *
                  </label>
                  <input
                    type="number"
                    {...register('duration_minutes')}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                  {errors.duration_minutes && (
                    <p className="mt-1 text-[10px] text-rose-500">{errors.duration_minutes.message}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Buffer (m)
                  </label>
                  <input
                    type="number"
                    {...register('buffer_minutes', {
                      setValueAs: (v) => (v === '' || v === null ? undefined : Number(v)),
                    })}
                    placeholder="Default"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    {...register('price')}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                  {errors.price && <p className="mt-1 text-[10px] text-rose-500">{errors.price.message}</p>}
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
                  {saving ? 'Saving...' : editingService ? 'Save Changes' : 'Add Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
