'use client';

import { useEffect, useState } from 'react';
import { Download, CheckCircle2, FileText, AlertCircle } from 'lucide-react';

interface BillingTransaction {
  id: string;
  booking_reference: string;
  starts_at: string;
  total_price: number;
  tips_amount: number;
  status: 'pending' | 'confirmed' | 'completed';
  customers: { name: string; phone_e164: string };
  staff: { name: string };
  appointment_services: Array<{ service_name_snapshot: string; price_snapshot: number }>;
  payments: Array<{ id: string; amount: number; status: string; provider: string; paid_at: string | null }>;
}

export default function BillingPage() {
  const [salonName, setSalonName] = useState('Zenyme Studio');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [transactions, setTransactions] = useState<BillingTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generatedBillId, setGeneratedBillId] = useState<string | null>(null);

  const loadBilling = async () => {
    setError(null);
    try {
      const res = await fetch('/api/salon/billing');
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to load billing');
      setSalonName(json.salon?.name || 'Zenyme Studio');
      setTimezone(json.salon?.timezone || 'Asia/Kolkata');
      setTransactions(json.transactions ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load billing');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBilling();
  }, []);

  const paidRows = transactions.filter(
    (t) => t.status === 'completed' || t.payments.some((p) => p.status === 'paid'),
  );
  const pendingRows = transactions.filter((t) => !paidRows.some((p) => p.id === t.id));

  const totalRevenue = paidRows.reduce((sum, tx) => sum + Number(tx.total_price), 0);
  const pendingPayments = pendingRows.reduce((sum, tx) => sum + Number(tx.total_price), 0);

  const handleGenerateBill = async (id: string) => {
    setError(null);
    try {
      const res = await fetch('/api/salon/billing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appointmentId: id, paymentMethod: 'cash', tipsAmount: 0 }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to generate bill');
      setGeneratedBillId(id);
      await loadBilling();
      setTimeout(() => setGeneratedBillId(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Billing failed');
    }
  };

  const handleDownloadReceipt = (tx: BillingTransaction) => {
    const dateStr = new Date(tx.starts_at).toLocaleString('en-IN', { timeZone: timezone });
    const lines = [
      `========================================`,
      `${salonName} — PAYMENT RECEIPT`,
      `========================================`,
      `Reference : ${tx.booking_reference}`,
      `Date      : ${dateStr}`,
      `Customer  : ${tx.customers.name} (${tx.customers.phone_e164})`,
      `Stylist   : ${tx.staff.name}`,
      `----------------------------------------`,
      ...tx.appointment_services.map(
        (s) => `${s.service_name_snapshot} : INR ${Number(s.price_snapshot).toFixed(2)}`,
      ),
      `----------------------------------------`,
      `Service Total : INR ${Number(tx.total_price).toFixed(2)}`,
      `Tips          : INR ${Number(tx.tips_amount || 0).toFixed(2)}`,
      `Grand Total   : INR ${(Number(tx.total_price) + Number(tx.tips_amount || 0)).toFixed(2)}`,
      `Payment       : ${(tx.payments[0]?.provider || 'cash').toUpperCase()} (PAID)`,
      `========================================`,
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `receipt-${tx.booking_reference}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <div className="p-4 md:p-8 text-sm text-slate-500">Loading billing...</div>;
  }

  return (
    <div className="p-4 md:p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Billing & Invoices</h1>
        <p className="text-slate-500 mt-1">Record payments and download customer receipts.</p>
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase">Collected Revenue</p>
          <p className="text-3xl font-bold text-slate-900 mt-2">₹{totalRevenue.toLocaleString()}</p>
          <p className="text-xs text-slate-400 mt-2">{paidRows.length} paid invoices</p>
        </div>
        <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase">Pending Payments</p>
          <p className="text-3xl font-bold text-slate-900 mt-2">₹{pendingPayments.toLocaleString()}</p>
          <p className="text-xs text-slate-400 mt-2">{pendingRows.length} invoices pending</p>
        </div>
        <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase">Total Invoices</p>
          <p className="text-3xl font-bold text-slate-900 mt-2">{transactions.length}</p>
          <p className="text-xs text-slate-400 mt-2">Recent 200 bookings</p>
        </div>
      </div>

      <div className="bg-white shadow-sm rounded-lg border border-slate-200 overflow-hidden relative">
        {generatedBillId && (
          <div className="absolute top-4 right-4 bg-emerald-50 text-emerald-700 px-4 py-2 rounded-lg border border-emerald-100 shadow-sm flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5" />
            <span className="font-bold text-sm">Bill recorded successfully!</span>
          </div>
        )}
        <div className="p-5 border-b border-slate-200 bg-slate-50/50">
          <h2 className="text-lg font-bold text-slate-900">Transactions</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase hidden sm:table-cell">Date</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase">Customer</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase hidden md:table-cell">Services</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase">Amount</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase">Status</th>
                <th className="py-3 px-3 md:px-6 text-xs font-semibold text-slate-500 uppercase text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((tx) => {
                const isPaid = tx.status === 'completed' || tx.payments.some((p) => p.status === 'paid');
                return (
                  <tr key={tx.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 md:px-6 text-sm text-slate-600 hidden sm:table-cell">
                      {new Date(tx.starts_at).toLocaleDateString('en-IN', { timeZone: timezone })}
                    </td>
                    <td className="py-3 px-3 md:px-6">
                      <p className="text-sm font-semibold text-slate-900">{tx.customers.name}</p>
                      <p className="text-[11px] font-mono text-slate-400">{tx.booking_reference}</p>
                    </td>
                    <td className="py-3 px-3 md:px-6 text-sm text-slate-600 hidden md:table-cell">
                      {tx.appointment_services.map((s) => s.service_name_snapshot).join(', ')}
                    </td>
                    <td className="py-3 px-3 md:px-6 text-sm font-bold text-slate-900">
                      ₹{Number(tx.total_price).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 md:px-6">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          isPaid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {isPaid ? 'Paid' : 'Pending'}
                      </span>
                    </td>
                    <td className="py-3 px-3 md:px-6 text-right">
                      {isPaid ? (
                        <button
                          type="button"
                          onClick={() => handleDownloadReceipt(tx)}
                          className="text-slate-600 hover:text-slate-900 font-bold text-xs uppercase inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" /> Receipt
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleGenerateBill(tx.id)}
                          className="text-indigo-600 hover:text-indigo-900 font-bold text-xs uppercase inline-flex items-center gap-1 bg-indigo-50 px-3 py-1.5 rounded-lg"
                        >
                          <FileText className="w-3.5 h-3.5" /> Generate Bill
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {transactions.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 text-sm">
                    No billing transactions yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
