import Link from 'next/link';
import { SALON_CONFIG } from '@/config/salon.config';

export const metadata = {
  title: 'Privacy Policy | Zenyme',
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#F9F8F6] text-[#262420] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-[#E8E5DF] p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-[#E8E5DF] pb-4">
          <h1 className="text-2xl font-bold">Privacy Policy</h1>
          <Link href="/" className="text-xs font-semibold text-[#6F6656] hover:underline">
            Back to Home
          </Link>
        </div>

        <section className="space-y-2 text-sm text-[#4B453A] leading-relaxed">
          <h2 className="font-bold text-[#262420]">1. Information We Collect</h2>
          <p>
            When you book an appointment or create an account with {SALON_CONFIG.name}, we collect
            your name, phone number (verified via OTP), optional email address, and appointment
            preferences to manage your salon visits and send booking updates.
          </p>
        </section>

        <section className="space-y-2 text-sm text-[#4B453A] leading-relaxed">
          <h2 className="font-bold text-[#262420]">2. How We Protect Your Data</h2>
          <p>
            Data is stored in PostgreSQL with Row Level Security (RLS) isolating salon and
            customer records. Payment card details are never stored on Zenyme servers; online
            payments are processed through Razorpay.
          </p>
        </section>

        <section className="space-y-2 text-sm text-[#4B453A] leading-relaxed">
          <h2 className="font-bold text-[#262420]">3. Contact & Data Requests</h2>
          <p>
            To request access, correction, or deletion of your personal information, contact{' '}
            <a href={`mailto:${SALON_CONFIG.contact.email}`} className="underline">
              {SALON_CONFIG.contact.email}
            </a>
            .
          </p>
        </section>
      </div>
    </main>
  );
}
