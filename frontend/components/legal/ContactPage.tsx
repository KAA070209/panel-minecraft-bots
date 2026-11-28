'use client';

import { ArrowRight, Clock, MessageCircle } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { LegalShell } from './LegalShell';

const WHATSAPP_URL = 'https://wa.me/6281285554702?text=Halo%20MineBotPanel%2C%20saya%20ingin%20bertanya%20tentang%20layanan%20Anda.';

export function ContactPage() {
  const { language, setLanguage } = useLanguage();

  return (
    <LegalShell
      language={language}
      onLanguageChange={setLanguage}
      kicker={language === 'id' ? 'Kontak' : 'Contact'}
      title={language === 'id' ? 'Hubungi Kami via WhatsApp' : 'Contact Us on WhatsApp'}
      description={
        language === 'id'
          ? 'Punya pertanyaan, butuh bantuan, atau ingin mendiskusikan kebutuhan Enterprise? Chat langsung dengan tim MineBotPanel melalui WhatsApp.'
          : 'Have a question, need help, or want to discuss Enterprise needs? Chat directly with the MineBotPanel team on WhatsApp.'
      }
      updatedAt="28 November 2026"
    >
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-white sm:text-xl">
          {language === 'id' ? 'Chat WhatsApp' : 'WhatsApp Chat'}
        </h2>
        <p className="text-slate-400">
          {language === 'id'
            ? 'Untuk respon cepat, silakan hubungi kami melalui WhatsApp. Tim kami akan membantu pertanyaan umum, dukungan teknis, hingga kebutuhan paket Enterprise.'
            : 'For a fast response, please contact us via WhatsApp. Our team can help with general questions, technical support, and Enterprise plan needs.'}
        </p>

        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-mint-500/10 text-mint-300 ring-1 ring-mint-400/20">
                <MessageCircle className="h-6 w-6" />
              </span>
              <div>
                <h3 className="text-base font-semibold text-white">WhatsApp MineBotPanel</h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
                  {language === 'id'
                    ? 'Klik tombol di bawah untuk mulai chat. Sertakan detail akun, ID bot, atau paket yang Anda minati agar kami bisa membantu lebih cepat.'
                    : 'Click the button below to start a chat. Include your account details, bot ID, or the plan you are interested in so we can help faster.'}
                </p>
                <p className="mt-3 text-xs text-slate-500">+62 812-8555-4702</p>
              </div>
            </div>

            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-mint-400 px-5 py-3 text-sm font-semibold text-[#04120b] shadow-mint-sm transition hover:-translate-y-0.5 hover:bg-mint-300 hover:shadow-mint"
            >
              {language === 'id' ? 'Chat via WhatsApp' : 'Chat on WhatsApp'}
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-white sm:text-xl">
          {language === 'id' ? 'Waktu Respons' : 'Response Time'}
        </h2>
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mint-500/10 text-mint-300 ring-1 ring-mint-400/20">
              <Clock className="h-5 w-5" />
            </span>
            <div className="space-y-2 text-slate-400">
              <p>
                {language === 'id'
                  ? 'Tim kami biasanya membalas dalam 15 menit pada jam operasional. Untuk permintaan Enterprise, kami dapat melanjutkan diskusi kebutuhan Anda langsung melalui WhatsApp.'
                  : 'Our team usually replies within 15 minutes during operating hours. For Enterprise requests, we can continue discussing your needs directly on WhatsApp.'}
              </p>
            </div>
          </div>
        </div>
      </section>
    </LegalShell>
  );
}
