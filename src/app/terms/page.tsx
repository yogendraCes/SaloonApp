import Link from 'next/link';
import { SALON_CONFIG } from '@/config/salon.config';

export const metadata = {
  title: 'Terms & Conditions | Zenyme',
};

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-[#F9F8F6] text-[#262420] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-[#E8E5DF] p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-[#E8E5DF] pb-4">
          <h1 className="text-2xl font-bold">Terms & Conditions</h1>
          <Link href="/" className="text-xs font-semibold text-[#6F6656] hover:underline">
            Back to Home
          </Link>
        </div>

        <section className="space-y-2 text-sm text-[#4B453A] leading-relaxed">
          <h2 className="font-bold text-[#262420]">1. Appointments & Cancellations</h2>
          <p>
            Online bookings at {SALON_CONFIG.name} are confirmed upon OTP or account verification.
            Customers may reschedule or cancel appointments within the salon&apos;s configured
            cancellation window prior to the scheduled start time.
          </p>
        </section>

        <section className="space-y-2 text-sm text-[#4B453A] leading-relaxed">
          <h2 className="font-bold text-[#262420]">2. Pricing & Payments</h2>
          <p>
            Service prices and durations displayed at booking time are snapshotted for your
            appointment. Applicable refunds for online payments are processed back to the original
            payment method.
          </p>
        </section>

        <section className="space-y-2 text-sm text-[#4B453A] leading-relaxed">
          <h2 className="font-bold text-[#262420]">3. Support</h2>
          <p>
            For assistance, reach our team via our{' '}
            <Link href="/support" className="underline">
              Support page
            </Link>
            .
          </p>
        </section>
      </div>
    </main>
  );
}
