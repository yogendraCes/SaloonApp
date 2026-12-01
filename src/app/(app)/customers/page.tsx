'use client';

import { useEffect, useState } from 'react';
import { Search, Plus, X, Edit2, History, AlertCircle } from 'lucide-react';

interface CustomerAppointmentSummary {
  id: string;
  booking_reference: string;
  starts_at: string;
  total_price: number;
  status: string;
}

interface DbCustomerRow {
  id: string;
  name: string;
  phone_e164: string;
  email: string | null;
  last_visit_at: string | null;
  appointments: CustomerAppointmentSummary[];
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<DbCustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<DbCustomerRow | null>(null);
  const [historyCustomer, setHistoryCustomer] = useState<DbCustomerRow | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);

  const loadCustomers = async () => {
    setError(null);
    try {
      const res = await fetch('/api/salon/customers');
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to load customers');
      setCustomers(json.customers ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load customers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.phone_e164.includes(searchTerm) ||
      (c.email ?? '').toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const openModal = (cust?: DbCustomerRow) => {
    if (cust) {
      setEditingCustomer(cust);
      setName(cust.name);
      setPhone(cust.phone_e164);
      setEmail(cust.email ?? '');
    } else {
      setEditingCustomer(null);
      setName('');
      setPhone('');
      setEmail('');
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = editingCustomer
        ? `/api/salon/customers/${editingCustomer.id}`
        : '/api/salon/customers';
      const method = editingCustomer ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, email }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to save customer');
      await loadCustomers();
      setIsModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-4 md:p-8 text-sm text-slate-500">Loading customers...</div>;
  }

  return (
    <div className="p-4 md:p-8">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6 md:mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Customers</h1>
          <p className="text-slate-500 mt-1">Manage your customer directory and visit history.</p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 font-semibold shadow-sm text-sm"
        >
          <Plus className="w-4 h-4" />
          Add Customer
        </button>
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white shadow-sm rounded-lg border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search customers by name, phone, or email..."
              className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg text-sm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase">Name</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase">Phone</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase hidden md:table-cell">Email</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase hidden sm:table-cell">Last Visit</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCustomers.map((customer) => (
                <tr key={customer.id} className="hover:bg-slate-50">
                  <td className="py-3 px-3 md:px-6">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-indigo-50 rounded-full flex items-center justify-center text-indigo-700 font-bold text-xs">
                        {customer.name.charAt(0)}
                      </div>
                      <span className="text-sm font-semibold text-slate-900">{customer.name}</span>
                    </div>
                  </td>
                  <td className="py-3 px-3 md:px-6 text-sm text-slate-600">{customer.phone_e164}</td>
                  <td className="py-3 px-3 md:px-6 text-sm text-slate-600 hidden md:table-cell">{customer.email || '—'}</td>
                  <td className="py-3 px-3 md:px-6 text-sm text-slate-600 hidden sm:table-cell">
                    {customer.last_visit_at ? new Date(customer.last_visit_at).toLocaleDateString('en-IN') : '—'}
                  </td>
                  <td className="py-3 px-3 md:px-6 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => setHistoryCustomer(customer)}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 rounded"
                      title="View Appointment History"
                    >
                      <History className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openModal(customer)}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 rounded"
                      title="Edit Customer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredCustomers.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400 text-sm">
                    {searchTerm ? `No customers found matching "${searchTerm}"` : 'No customers yet.'}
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
          <div className="bg-white rounded-t-xl sm:rounded-lg shadow-xl w-full sm:max-w-md">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <h2 className="text-base font-bold text-slate-900">
                {editingCustomer ? 'Edit Customer' : 'Add New Customer'}
              </h2>
              <button type="button" onClick={() => setIsModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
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
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Phone *</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210 or +919876543210"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-sm font-semibold border border-slate-200 rounded-lg">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg">
                  {saving ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {historyCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHistoryCustomer(null);
          }}
        >
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">{historyCustomer.name} — History</h3>
                <p className="text-xs text-slate-500">{historyCustomer.phone_e164}</p>
              </div>
              <button type="button" onClick={() => setHistoryCustomer(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            {historyCustomer.appointments.length === 0 ? (
              <p className="text-xs text-slate-400">No appointments recorded.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {historyCustomer.appointments.map((a) => (
                  <div key={a.id} className="py-2.5 flex justify-between text-xs">
                    <div>
                      <p className="font-mono font-bold text-slate-800">{a.booking_reference}</p>
                      <p className="text-slate-500">{new Date(a.starts_at).toLocaleString('en-IN')}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">₹{Number(a.total_price).toLocaleString()}</p>
                      <span className="uppercase text-[10px] font-semibold text-slate-500">{a.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
