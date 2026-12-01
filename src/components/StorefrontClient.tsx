'use client';

import { SALON_CONFIG } from '@/config/salon.config';
import type { PublicSalonCatalog } from '@/lib/db/salon';
import { getZonedDateAndMinutes, timeToMinutes } from '@/lib/booking/availability';
import { useState, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Scissors,
  Star,
  Clock,
  MapPin,
  Phone,
  MessageSquare,
  Sparkles,
  ChevronRight,
  Calendar,
  Building2,
  Play,
  Instagram,
  ArrowUpRight,
  Menu,
  X,
} from 'lucide-react';

export function StorefrontClient({ initialCatalog }: { initialCatalog: PublicSalonCatalog | null }) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const salon = initialCatalog?.salon ?? null;
  const services = useMemo(() => initialCatalog?.services ?? [], [initialCatalog?.services]);
  const staff = useMemo(() => initialCatalog?.staff ?? [], [initialCatalog?.staff]);
  const workingHours = useMemo(
    () => initialCatalog?.workingHours ?? [],
    [initialCatalog?.workingHours],
  );

  const salonName = salon?.name || SALON_CONFIG.name;
  const shortName = salon?.short_name || SALON_CONFIG.shortName;
  const tagline = salon?.tagline || SALON_CONFIG.tagline;
  const description = salon?.description || SALON_CONFIG.description;
  const whatsappNumber = salon?.whatsapp_number || SALON_CONFIG.contact.whatsappNumber;
  const phoneRaw = (salon?.phone || SALON_CONFIG.contact.phoneRaw).replace(/[^\d+]/g, '');

  const isOpenNow = useMemo(() => {
    const tz = salon?.timezone || 'Asia/Kolkata';
    const now = new Date();
    const zoned = getZonedDateAndMinutes(now, tz);
    const [y, m, d] = zoned.dateISO.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();

    const todayRow = workingHours.find((h) => h.day_of_week === dow);
    if (todayRow) {
      if (todayRow.is_closed || !todayRow.open_time || !todayRow.close_time) return false;
      return (
        zoned.minutes >= timeToMinutes(todayRow.open_time) &&
        zoned.minutes < timeToMinutes(todayRow.close_time)
      );
    }

    if (dow === 1) return false;
    return zoned.minutes >= SALON_CONFIG.hours.startHour * 60 && zoned.minutes < SALON_CONFIG.hours.endHour * 60;
  }, [salon?.timezone, workingHours]);

  const categories = useMemo(() => {
    const distinct = Array.from(new Set(services.map((s) => s.category)));
    return [
      { id: 'all', label: 'All Services' },
      ...distinct.map((cat) => ({ id: cat, label: cat })),
    ];
  }, [services]);

  const filteredServices = useMemo(() => {
    if (selectedCategory === 'all') return services;
    return services.filter((s) => s.category === selectedCategory);
  }, [services, selectedCategory]);

  return (
    <div className="min-h-screen bg-[#1C1A17] text-[#E8E5DF] font-sans selection:bg-[#A49A87] selection:text-[#1C1A17] pb-24 md:pb-0">
      <div className="bg-gradient-to-r from-[#8C8270] via-[#A49A87] to-[#A5A58D] text-[#1C1A17] text-[11px] sm:text-xs font-bold py-1.5 px-3 text-center tracking-wide flex items-center justify-center gap-1.5 leading-snug">
        <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
        <span className="truncate">Book online today & get a complimentary Kerastase ritual consultation</span>
        <Link href="/book" className="underline underline-offset-2 ml-1 hover:text-white transition-colors flex-shrink-0 font-extrabold">
          Claim Slot &rarr;
        </Link>
      </div>

      <header className="sticky top-0 z-50 bg-[#1C1A17]/95 backdrop-blur-md border-b border-[#968F83]/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3 group min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-tr from-[#A49A87] to-[#A5A58D] text-[#1C1A17] flex items-center justify-center shadow-lg shadow-[#A49A87]/20 group-hover:scale-105 transition-transform flex-shrink-0">
              <Scissors className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <span className="text-base sm:text-xl font-extrabold tracking-tight text-[#E8E5DF] block leading-tight truncate">
                {shortName}
              </span>
              <span className="hidden sm:block text-[11px] text-[#A49A87] font-medium tracking-widest uppercase truncate">
                {tagline}
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#CCC8C3]">
            <a href="#services" className="hover:text-[#A49A87] transition-colors">Services & Prices</a>
            <a href="#ambiance" className="hover:text-[#A49A87] transition-colors">Salon Ambiance</a>
            <a href="#stylists" className="hover:text-[#A49A87] transition-colors">Master Stylists</a>
            <a href="#lookbook" className="hover:text-[#A49A87] transition-colors">Lookbook</a>
            <a href="#reviews" className="hover:text-[#A49A87] transition-colors">Reviews</a>
            <a href="#location" className="hover:text-[#A49A87] transition-colors">Location & Hours</a>
          </nav>

          <div className="flex items-center gap-2 flex-shrink-0">
            <Link
              href="/my-bookings"
              className="hidden lg:flex items-center gap-1.5 text-xs text-[#B3ADA6] hover:text-[#E8E5DF] px-3 py-2 rounded-lg border border-[#968F83]/40 hover:border-[#A49A87] transition-colors"
            >
              <span>My Bookings</span>
            </Link>
            <Link
              href="/login"
              className="hidden lg:flex items-center gap-1.5 text-xs text-[#B3ADA6] hover:text-[#E8E5DF] px-3 py-2 rounded-lg border border-[#968F83]/40 hover:border-[#A49A87] transition-colors"
            >
              <Building2 className="w-3.5 h-3.5 text-[#A49A87]" />
              <span>Staff Portal</span>
            </Link>
            <Link
              href="/book"
              className="bg-[#A49A87] hover:bg-[#B3A794] text-[#1C1A17] font-bold px-3 py-2 sm:px-5 sm:py-2.5 rounded-xl text-xs sm:text-sm transition-all shadow-lg shadow-[#A49A87]/20 flex items-center gap-1.5"
            >
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Book <span className="hidden sm:inline">Appointment</span></span>
            </Link>

            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="md:hidden p-2 rounded-xl bg-[#262420] border border-[#968F83]/40 text-[#CCC8C3] hover:text-white transition-colors"
              aria-label="Toggle Menu"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {isMobileMenuOpen && (
          <div className="md:hidden border-b border-[#968F83]/40 bg-[#1C1A17]/98 backdrop-blur-2xl px-5 py-4 space-y-3">
            <a href="#services" onClick={() => setIsMobileMenuOpen(false)} className="block text-sm font-medium text-[#E8E5DF] hover:text-[#A49A87] py-1">Services & Prices</a>
            <a href="#ambiance" onClick={() => setIsMobileMenuOpen(false)} className="block text-sm font-medium text-[#E8E5DF] hover:text-[#A49A87] py-1">Salon Ambiance</a>
            <a href="#stylists" onClick={() => setIsMobileMenuOpen(false)} className="block text-sm font-medium text-[#E8E5DF] hover:text-[#A49A87] py-1">Master Stylists</a>
            <a href="#lookbook" onClick={() => setIsMobileMenuOpen(false)} className="block text-sm font-medium text-[#E8E5DF] hover:text-[#A49A87] py-1">Lookbook</a>
            <a href="#reviews" onClick={() => setIsMobileMenuOpen(false)} className="block text-sm font-medium text-[#E8E5DF] hover:text-[#A49A87] py-1">Reviews</a>
            <a href="#location" onClick={() => setIsMobileMenuOpen(false)} className="block text-sm font-medium text-[#E8E5DF] hover:text-[#A49A87] py-1">Location & Hours</a>
            <div className="pt-3 border-t border-[#968F83]/30 flex items-center justify-between">
              <Link href="/my-bookings" onClick={() => setIsMobileMenuOpen(false)} className="text-xs text-[#E8E5DF] hover:text-[#A49A87]">
                My Bookings
              </Link>
              <Link href="/login" onClick={() => setIsMobileMenuOpen(false)} className="text-xs text-[#B3ADA6] hover:text-[#E8E5DF] flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#A49A87]" />
                <span>Staff Portal</span>
              </Link>
            </div>
          </div>
        )}
      </header>

      <section className="relative min-h-[80vh] sm:min-h-[85vh] flex items-center justify-center overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat z-0 scale-105"
          style={{ backgroundImage: `url(${SALON_CONFIG.media.heroImage})` }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1C1A17] via-[#1C1A17]/85 to-[#1C1A17]/60 z-10" />

        <div className="relative z-20 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center py-12 sm:py-20">
          <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-[#262420]/90 border border-[#A49A87]/40 text-[#E8E5DF] text-[11px] sm:text-xs font-semibold mb-5">
            <Star className="w-3.5 h-3.5 fill-[#A49A87] text-[#A49A87] flex-shrink-0" />
            <span>{SALON_CONFIG.stats.rating} Star Google Rating ({SALON_CONFIG.stats.reviewsCount}+ Verified Reviews in Indiranagar)</span>
          </div>

          <h1 className="text-3xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-[#E8E5DF] leading-[1.15] mb-5">
            Where Style Meets <br />
            <span className="bg-gradient-to-r from-[#E8E5DF] via-[#A49A87] to-[#A5A58D] bg-clip-text text-transparent">
              Precision & Luxury
            </span>
          </h1>

          <p className="max-w-2xl mx-auto text-sm sm:text-lg text-[#CCC8C3] mb-8 leading-relaxed font-light">
            {description}
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <Link
              href="/book"
              className="w-full sm:w-auto bg-[#A49A87] hover:bg-[#B3A794] text-[#1C1A17] font-extrabold px-6 py-3.5 sm:px-8 sm:py-4 rounded-xl text-sm sm:text-base transition-all shadow-xl shadow-[#A49A87]/30 flex items-center justify-center gap-2.5 group"
            >
              <span>Book Your Appointment Online</span>
              <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 group-hover:translate-x-1 transition-transform" />
            </Link>

            <a
              href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
                'Hello! I would like to inquire about services and book an appointment.',
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto bg-[#262420]/90 hover:bg-[#332F2A] text-[#E8E5DF] font-semibold px-5 py-3.5 sm:px-6 sm:py-4 rounded-xl text-sm sm:text-base transition-all border border-[#968F83]/40 flex items-center justify-center gap-2"
            >
              <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5 text-[#A5A58D]" />
              <span>Chat on WhatsApp</span>
            </a>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mt-10 sm:mt-16 max-w-4xl mx-auto">
            <div className="bg-[#262420]/80 backdrop-blur-md border border-[#968F83]/30 p-3.5 sm:p-4 rounded-xl">
              <p className="text-xl sm:text-3xl font-extrabold text-[#A49A87]">{SALON_CONFIG.stats.happyClients}</p>
              <p className="text-[10px] sm:text-xs text-[#968F83] mt-0.5 uppercase tracking-wider font-semibold">Clients Styled</p>
            </div>
            <div className="bg-[#262420]/80 backdrop-blur-md border border-[#968F83]/30 p-3.5 sm:p-4 rounded-xl">
              <p className="text-xl sm:text-3xl font-extrabold text-[#A49A87]">{SALON_CONFIG.stats.rating} ★</p>
              <p className="text-[10px] sm:text-xs text-[#968F83] mt-0.5 uppercase tracking-wider font-semibold">Google Rating</p>
            </div>
            <div className="bg-[#262420]/80 backdrop-blur-md border border-[#968F83]/30 p-3.5 sm:p-4 rounded-xl">
              <p className="text-xl sm:text-3xl font-extrabold text-[#A49A87]">{staff.length || SALON_CONFIG.stats.stylistsCount} Masters</p>
              <p className="text-[10px] sm:text-xs text-[#968F83] mt-0.5 uppercase tracking-wider font-semibold">Expert Stylists</p>
            </div>
            <div className="bg-[#262420]/80 backdrop-blur-md border border-[#968F83]/30 p-3.5 sm:p-4 rounded-xl">
              <p className="text-xl sm:text-3xl font-extrabold text-[#A49A87]">Zero Wait</p>
              <p className="text-[10px] sm:text-xs text-[#968F83] mt-0.5 uppercase tracking-wider font-semibold">Instant Reserved</p>
            </div>
          </div>
        </div>
      </section>

      <section id="services" className="py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 border-t border-slate-900">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400 uppercase tracking-widest bg-amber-500/10 border border-amber-500/20 px-3 py-1 rounded-full mb-3">
            <Scissors className="w-3.5 h-3.5" />
            <span>Curated Service Menu</span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
            Exceptional Hair, Beard & Wellness
          </h2>
          <p className="text-slate-400 mt-3 text-sm sm:text-base">
            Transparent pricing, zero hidden charges. Every haircut and beard session includes a consultation and hair wash.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2 mt-8">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  selectedCategory === cat.id
                    ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                    : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white hover:border-slate-700'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredServices.map((service) => (
            <div
              key={service.id}
              className="bg-slate-900/60 border border-slate-800/90 hover:border-amber-500/40 rounded-2xl p-6 transition-all duration-300 hover:-translate-y-1 flex flex-col justify-between group"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-lg font-bold text-white group-hover:text-amber-300 transition-colors">
                    {service.name}
                  </h3>
                  <span className="text-xl font-extrabold text-amber-400">
                    ₹{Number(service.price).toLocaleString()}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-400 mt-2">
                  <span className="flex items-center gap-1 bg-slate-800/80 px-2 py-0.5 rounded text-amber-400/90 font-mono">
                    <Clock className="w-3 h-3" />
                    {service.duration_minutes} mins
                  </span>
                  <span>•</span>
                  <span>{service.category}</span>
                </div>

                <p className="text-xs text-slate-400 mt-4 leading-relaxed">
                  {service.description || 'Tailored to your facial structure and hair type using premium organic tonics.'}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between">
                <span className="text-xs text-slate-500">Instant Online Slot</span>
                <Link
                  href={`/book?service=${service.id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 px-3.5 py-1.5 rounded-lg transition-colors shadow-sm"
                >
                  <span>Book Now</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="ambiance" className="py-20 bg-slate-900/40 border-y border-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-12">
            <div>
              <span className="text-xs font-bold text-amber-400 uppercase tracking-widest">Atmosphere</span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-white mt-1">
                An Urban Sanctuary Designed for Relaxation
              </h2>
            </div>
            <p className="text-slate-400 text-sm max-w-md mt-4 md:mt-0">
              Immerse yourself in acoustic comfort, bespoke Italian leather stations, and artisanal espresso.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {SALON_CONFIG.media.interiorPhotos.map((photo, i) => (
              <div key={i} className="group relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 aspect-[4/5]">
                <Image
                  src={photo.url}
                  alt={photo.title}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  className="object-cover object-center group-hover:scale-110 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent opacity-90" />
                <div className="absolute bottom-0 inset-x-0 p-5">
                  <h4 className="text-base font-bold text-white">{photo.title}</h4>
                  <p className="text-xs text-slate-300 mt-1 leading-snug">{photo.caption}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 relative rounded-3xl overflow-hidden border border-slate-800 aspect-[21/9] max-h-[360px] group">
            <Image
              src={SALON_CONFIG.media.ambianceVideoThumb}
              alt="Salon Tour Preview"
              fill
              sizes="(max-width: 1280px) 100vw, 1280px"
              className="object-cover group-hover:scale-105 transition-transform duration-700"
            />
            <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center">
              <button
                type="button"
                onClick={() => setIsVideoModalOpen(true)}
                className="w-16 h-16 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center shadow-2xl mb-4"
                aria-label="Play video tour"
              >
                <Play className="w-7 h-7 fill-slate-950 translate-x-0.5" />
              </button>
              <h3 className="text-xl sm:text-2xl font-bold text-white">Experience {shortName} Tour</h3>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">Take a 60-second virtual walk through our styling suites</p>
            </div>
          </div>
        </div>
      </section>

      {isVideoModalOpen && (
        <div
          onClick={() => setIsVideoModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
        >
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden max-w-3xl w-full relative">
            <button
              type="button"
              onClick={() => setIsVideoModalOpen(false)}
              className="absolute top-3 right-3 bg-slate-800/80 hover:bg-slate-700 text-white rounded-full w-8 h-8 flex items-center justify-center z-10"
              aria-label="Close video tour"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="aspect-video w-full">
              <iframe
                src={`${SALON_CONFIG.media.ambianceVideoUrl}?autoplay=1`}
                title="Salon Tour"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}

      <section id="stylists" className="py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <span className="text-xs font-bold text-[#A49A87] uppercase tracking-widest">Master Artists</span>
          <h2 className="text-3xl sm:text-5xl font-extrabold text-[#E8E5DF] tracking-tight mt-1">
            Meet Your Personal Stylists
          </h2>
          <p className="text-[#968F83] mt-3 text-sm sm:text-base">
            Trained internationally. Passionate about detail. Choose your stylist when you book your appointment.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {staff.map((member) => (
            <div
              key={member.id}
              className="bg-[#262420]/80 border border-[#968F83]/30 hover:border-[#A49A87]/60 rounded-2xl p-6 transition-all duration-300 hover:-translate-y-1.5 flex flex-col justify-between group shadow-lg"
            >
              <div>
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#A49A87] to-[#A5A58D] text-[#1C1A17] font-extrabold text-xl flex items-center justify-center shadow-md">
                    {member.name.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-[#E8E5DF] group-hover:text-[#A49A87] transition-colors">
                      {member.name}
                    </h3>
                    <p className="text-xs text-[#A49A87] font-medium">{member.role_title}</p>
                    <div className="flex items-center gap-1 text-xs text-[#CCC8C3] mt-0.5">
                      <Star className="w-3.5 h-3.5 fill-[#A49A87] text-[#A49A87]" />
                      <span className="font-semibold">{member.rating ?? 4.9}</span>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[#968F83] mt-4 leading-relaxed line-clamp-2">
                  {member.bio || 'Specialist in custom haircut designs, razor tapers, and client consultations.'}
                </p>

                {member.specialties && member.specialties.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {member.specialties.map((spec) => (
                      <span
                        key={spec}
                        className="text-[10px] font-semibold bg-[#1C1A17] text-[#CCC8C3] px-2 py-0.5 rounded-md border border-[#968F83]/30"
                      >
                        {spec}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-6 pt-4 border-t border-[#968F83]/30">
                <Link
                  href={`/book?staff=${member.id}`}
                  className="w-full bg-[#1C1A17] hover:bg-[#A49A87] hover:text-[#1C1A17] text-[#E8E5DF] font-bold py-2.5 rounded-xl transition-all text-xs flex items-center justify-center gap-2 border border-[#968F83]/30"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Book with {member.name.split(' ')[0]}</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="lookbook" className="py-20 bg-[#262420]/40 border-y border-[#968F83]/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-12">
            <div>
              <span className="text-xs font-bold text-[#A49A87] uppercase tracking-widest">Portfolio</span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#E8E5DF] mt-1">Recent Transformations</h2>
            </div>
            <a
              href={SALON_CONFIG.contact.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#A49A87] hover:text-[#B3A794] mt-4 md:mt-0"
            >
              <Instagram className="w-4 h-4" />
              <span>Follow @zenymestudio on Instagram</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {SALON_CONFIG.media.lookbook.map((item, i) => (
              <div key={i} className="group relative overflow-hidden rounded-2xl border border-[#968F83]/30 aspect-square">
                <Image
                  src={item.url}
                  alt={item.title}
                  fill
                  sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 16vw"
                  className="object-cover group-hover:scale-110 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#1C1A17] via-[#1C1A17]/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-3 flex flex-col justify-end">
                  <p className="text-[10px] text-[#A49A87] font-bold uppercase">{item.category}</p>
                  <p className="text-xs font-bold text-[#E8E5DF] truncate">{item.title}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="reviews" className="py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <span className="text-xs font-bold text-[#A49A87] uppercase tracking-widest">Client Love</span>
          <h2 className="text-3xl sm:text-5xl font-extrabold text-[#E8E5DF] tracking-tight mt-1">
            Over 500+ Five-Star Reviews
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {SALON_CONFIG.testimonials.map((testi, i) => (
            <div key={i} className="bg-[#262420]/80 border border-[#968F83]/30 rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1 text-[#A49A87] mb-3">
                  {Array.from({ length: testi.rating }).map((_, r) => (
                    <Star key={r} className="w-4 h-4 fill-[#A49A87] text-[#A49A87]" />
                  ))}
                </div>
                <p className="text-sm text-[#CCC8C3] italic leading-relaxed">&ldquo;{testi.review}&rdquo;</p>
              </div>

              <div className="mt-6 pt-4 border-t border-[#968F83]/30 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#A49A87] to-[#A5A58D] text-[#1C1A17] font-extrabold text-xs flex items-center justify-center">
                    {testi.initials}
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[#E8E5DF]">{testi.name}</h4>
                    <p className="text-[11px] text-[#A49A87]">{testi.serviceTaken}</p>
                  </div>
                </div>
                <span className="text-[10px] text-[#968F83]">{testi.date}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="location" className="py-20 bg-slate-900/40 border-t border-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 space-y-6">
              <div>
                <div className="inline-flex items-center gap-2 mb-3">
                  <span className={`w-2.5 h-2.5 rounded-full ${isOpenNow ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                  <span className={`text-xs font-bold uppercase tracking-wider ${isOpenNow ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {isOpenNow ? 'Open Now For Bookings & Visits' : 'Currently Closed'}
                  </span>
                </div>
                <h2 className="text-3xl font-extrabold text-white">Visit {shortName}</h2>
              </div>

              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-3">
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-white">{salonName}</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {SALON_CONFIG.address.street}, {SALON_CONFIG.address.area}, {SALON_CONFIG.address.city} - {SALON_CONFIG.address.pincode}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-white mb-2">
                  <Clock className="w-4 h-4 text-amber-400" />
                  <span>Operating Schedule</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-900">
                  <span className="text-slate-400">Tuesday – Friday:</span>
                  <span className="font-semibold text-slate-200">{SALON_CONFIG.hours.weekdays}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-900">
                  <span className="text-slate-400">Saturday – Sunday:</span>
                  <span className="font-semibold text-slate-200">{SALON_CONFIG.hours.weekends}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-400">Monday:</span>
                  <span className="font-semibold text-rose-400">{SALON_CONFIG.hours.closedOn}</span>
                </div>
              </div>

              <div className="flex gap-3">
                <a
                  href={`tel:${phoneRaw}`}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-white font-bold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2 border border-slate-700"
                >
                  <Phone className="w-4 h-4 text-amber-400" />
                  <span>Call Reception</span>
                </a>
                <a
                  href={`https://wa.me/${whatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>WhatsApp Concierge</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-7 h-[380px] sm:h-[450px] rounded-3xl overflow-hidden border border-slate-800 relative shadow-2xl">
              <iframe
                src={SALON_CONFIG.address.googleMapsEmbedUrl}
                width="100%"
                height="100%"
                style={{ border: 0, filter: 'invert(90%) hue-rotate(180deg)' }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                title="Salon Location Map"
              />
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-900 bg-slate-950 py-12 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-bold">
              <Scissors className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-white text-sm">{salonName}</p>
              <p className="text-[11px] text-slate-500">© 2026 All Rights Reserved.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <a href="#services" className="hover:text-white transition-colors">Services</a>
            <a href="#stylists" className="hover:text-white transition-colors">Stylists</a>
            <Link href="/my-bookings" className="hover:text-white transition-colors">My Bookings</Link>
            <Link href="/privacy" className="hover:text-white transition-colors">Privacy</Link>
            <Link href="/terms" className="hover:text-white transition-colors">Terms</Link>
            <Link href="/support" className="hover:text-white transition-colors">Support</Link>
            <Link href="/login" className="text-amber-400 hover:text-amber-300 font-semibold border-b border-amber-400/40 pb-0.5">
              Salon Staff Portal &rarr;
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
