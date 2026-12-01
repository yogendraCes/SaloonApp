import Link from 'next/link';
import { SALON_CONFIG } from '@/config/salon.config';
import { Phone, Mail, MapPin, MessageSquare } from 'lucide-react';

export const metadata = {
  title: 'Support & Contact | Zenyme',
};

export default function SupportPage() {
  return (
    <main className="min-h-screen bg-[#F9F8F6] text-[#262420] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-[#E8E5DF] p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-[#E8E5DF] pb-4">
          <h1 className="text-2xl font-bold">Support & Contact</h1>
          <Link href="/" className="text-xs font-semibold text-[#6F6656] hover:underline">
            Back to Home
          </Link>
        </div>

        <p className="text-sm text-[#4B453A]">
          Need help with a booking, rescheduling, or your salon account? Reach out directly:
        </p>

        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-3 p-3 rounded-lg bg-[#F9F8F6] border border-[#E8E5DF]">
            <Phone className="w-4 h-4 text-[#8C8270]" />
            <span>{SALON_CONFIG.contact.phone}</span>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-lg bg-[#F9F8F6] border border-[#E8E5DF]">
            <Mail className="w-4 h-4 text-[#8C8270]" />
            <span>{SALON_CONFIG.contact.email}</span>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-lg bg-[#F9F8F6] border border-[#E8E5DF]">
            <MapPin className="w-4 h-4 text-[#8C8270]" />
            <span>
              {SALON_CONFIG.address.street}, {SALON_CONFIG.address.area}, {SALON_CONFIG.address.city}
            </span>
          </div>
          <a
            href={`https://wa.me/${SALON_CONFIG.contact.whatsappNumber}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#A49A87] text-[#1C1A17] font-bold text-xs"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Chat on WhatsApp Concierge</span>
          </a>
        </div>
      </div>
    </main>
  );
}
