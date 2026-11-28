'use client';

import { type LandingLanguage } from '@/components/landing/copy';
import { useLanguage } from '@/components/LanguageProvider';
import { LegalShell } from './LegalShell';

type Localized = { id: string; en: string };

type Section = {
  title: Localized;
  paragraphs?: Localized[];
  bullets?: Localized[];
};

const sections: Section[] = [
  {
    title: { id: '1. Penerimaan Syarat', en: '1. Acceptance of Terms' },
    paragraphs: [
      {
        id: 'Dengan mengakses atau menggunakan MineBotPanel ("Layanan"), Anda setuju untuk terikat oleh Syarat & Ketentuan ini. Jika Anda tidak menyetujui syarat ini, mohon untuk tidak menggunakan Layanan.',
        en: 'By accessing or using MineBotPanel ("Service"), you agree to be bound by these Terms & Conditions. If you do not agree to these terms, please do not use the Service.'
      }
    ]
  },
  {
    title: { id: '2. Deskripsi Layanan', en: '2. Service Description' },
    paragraphs: [
      {
        id: 'MineBotPanel menyediakan panel web untuk mengelola, mengonfigurasi, menjalankan, dan memantau bot Minecraft. Fitur, batas paket, dan ketersediaan dapat berubah seiring pengembangan produk.',
        en: 'MineBotPanel provides a web panel for managing, configuring, running, and monitoring Minecraft bots. Features, plan limits, and availability may change as the product evolves.'
      }
    ]
  },
  {
    title: { id: '3. Akun dan Keamanan', en: '3. Accounts and Security' },
    paragraphs: [
      {
        id: 'Anda bertanggung jawab untuk menjaga kerahasiaan kredensial akun dan semua aktivitas yang terjadi di bawah akun Anda. Anda harus memberikan informasi yang akurat dan segera memberi tahu kami jika terjadi akses tidak sah.',
        en: 'You are responsible for maintaining the confidentiality of your account credentials and all activity that occurs under your account. You must provide accurate information and promptly notify us of any unauthorized access.'
      }
    ]
  },
  {
    title: { id: '4. Penggunaan yang Diperbolehkan', en: '4. Acceptable Use' },
    paragraphs: [
      {
        id: 'Anda setuju untuk tidak menyalahgunakan Layanan. Anda dilarang:',
        en: 'You agree not to misuse the Service. You must not:'
      }
    ],
    bullets: [
      {
        id: 'Menggunakan Layanan untuk aktivitas ilegal, penipuan, distribusi malware, atau pelanggaran hak pihak lain.',
        en: 'Use the Service for illegal activity, fraud, malware distribution, or violation of others’ rights.'
      },
      {
        id: 'Mencoba mengakses sistem, akun, atau data tanpa izin, termasuk menyerang, memindai, atau mengganggu infrastruktur Layanan.',
        en: 'Attempt to access systems, accounts, or data without authorization, including attacking, scanning, or disrupting Service infrastructure.'
      },
      {
        id: 'Menggunakan bot untuk melecehkan, spam, griefing, atau merusak pengalaman pemain/server lain secara tidak sah.',
        en: 'Use bots to harass, spam, grief, or unlawfully disrupt other players or servers.'
      },
      {
        id: 'Menjual kembali, menyalahgunakan, atau membebani Layanan secara berlebihan di luar batas paket yang berlaku.',
        en: 'Resell, abuse, or excessively overload the Service beyond applicable plan limits.'
      }
    ]
  },
  {
    title: { id: '5. Tanggung Jawab Pengguna atas Bot & Server', en: '5. User Responsibility for Bots & Servers' },
    paragraphs: [
      {
        id: 'Anda bertanggung jawab penuh atas konfigurasi bot, akun yang digunakan, dan server tujuan yang Anda hubungkan. Anda harus memastikan bahwa penggunaan bot mematuhi aturan server tujuan, hukum yang berlaku, serta ketentuan pihak ketiga yang relevan. MineBotPanel tidak berafiliasi dengan Mojang Studios atau Microsoft.',
        en: 'You are fully responsible for bot configuration, accounts used, and target servers you connect to. You must ensure bot usage complies with target server rules, applicable laws, and relevant third-party terms. MineBotPanel is not affiliated with Mojang Studios or Microsoft.'
      }
    ]
  },
  {
    title: { id: '6. Pembayaran dan Langganan', en: '6. Payments and Subscriptions' },
    paragraphs: [
      {
        id: 'Beberapa fitur tersedia melalui paket berbayar atau pembelian satu kali sesuai informasi harga yang ditampilkan. Harga, pajak, dan manfaat paket dapat diperbarui. Kecuali dinyatakan lain, pembayaran yang telah berhasil diproses mengikuti ketentuan pengembalian dana yang berlaku saat pembelian.',
        en: 'Some features are available through paid plans or one-time purchases as shown in pricing information. Prices, taxes, and plan benefits may be updated. Unless otherwise stated, successfully processed payments follow the refund terms applicable at the time of purchase.'
      }
    ]
  },
  {
    title: { id: '7. Ketersediaan dan Perubahan Layanan', en: '7. Availability and Service Changes' },
    paragraphs: [
      {
        id: 'Kami berupaya menjaga Layanan tetap tersedia dan aman, tetapi kami tidak menjamin Layanan akan selalu bebas gangguan, bebas error, atau tersedia tanpa henti. Kami dapat memodifikasi, menangguhkan, atau menghentikan bagian tertentu dari Layanan untuk pemeliharaan, keamanan, atau peningkatan produk.',
        en: 'We strive to keep the Service available and secure, but we do not guarantee that the Service will always be uninterrupted, error-free, or continuously available. We may modify, suspend, or discontinue parts of the Service for maintenance, security, or product improvement.'
      }
    ]
  },
  {
    title: { id: '8. Kekayaan Intelektual', en: '8. Intellectual Property' },
    paragraphs: [
      {
        id: 'Layanan MineBotPanel, termasuk merek, desain, kode, dan konten yang disediakan oleh kami, dilindungi oleh hukum yang berlaku. Anda diberikan lisensi terbatas, non-eksklusif, dan tidak dapat dialihkan untuk menggunakan Layanan sesuai syarat ini.',
        en: 'The MineBotPanel Service, including our branding, design, code, and content provided by us, is protected by applicable laws. You are granted a limited, non-exclusive, non-transferable license to use the Service in accordance with these terms.'
      }
    ]
  },
  {
    title: { id: '9. Penangguhan dan Penghentian', en: '9. Suspension and Termination' },
    paragraphs: [
      {
        id: 'Kami dapat menangguhkan atau menghentikan akses Anda ke Layanan jika kami secara wajar meyakini bahwa Anda melanggar Syarat ini, menimbulkan risiko keamanan, atau menyalahgunakan Layanan. Anda juga dapat berhenti menggunakan Layanan kapan saja.',
        en: 'We may suspend or terminate your access to the Service if we reasonably believe you have violated these Terms, created a security risk, or misused the Service. You may also stop using the Service at any time.'
      }
    ]
  },
  {
    title: { id: '10. Batasan Tanggung Jawab', en: '10. Limitation of Liability' },
    paragraphs: [
      {
        id: 'Sejauh diizinkan oleh hukum, MineBotPanel dan afiliasinya tidak bertanggung jawab atas kerugian tidak langsung, insidental, khusus, konsekuensial, atau kehilangan data, keuntungan, atau reputasi yang timbul dari penggunaan atau ketidakmampuan menggunakan Layanan. Penggunaan bot pada server pihak ketiga sepenuhnya merupakan risiko Anda sendiri.',
        en: 'To the extent permitted by law, MineBotPanel and its affiliates are not liable for indirect, incidental, special, consequential damages, or loss of data, profits, or reputation arising from the use or inability to use the Service. Use of bots on third-party servers is entirely at your own risk.'
      }
    ]
  },
  {
    title: { id: '11. Perubahan Syarat', en: '11. Changes to Terms' },
    paragraphs: [
      {
        id: 'Kami dapat memperbarui Syarat & Ketentuan ini dari waktu ke waktu. Versi terbaru akan dipublikasikan di halaman ini dengan tanggal pembaruan. Dengan terus menggunakan Layanan setelah perubahan berlaku, Anda dianggap menyetujui syarat yang diperbarui.',
        en: 'We may update these Terms & Conditions from time to time. The latest version will be published on this page with an updated date. By continuing to use the Service after changes take effect, you are deemed to accept the updated terms.'
      }
    ]
  },
  {
    title: { id: '12. Kontak', en: '12. Contact' },
    paragraphs: [
      {
        id: 'Untuk pertanyaan terkait Syarat & Ketentuan ini, hubungi tim MineBotPanel melalui kanal dukungan atau komunitas resmi kami.',
        en: 'For questions regarding these Terms & Conditions, contact the MineBotPanel team through our official support or community channels.'
      }
    ]
  }
];

function pick(value: Localized, language: LandingLanguage) {
  return language === 'id' ? value.id : value.en;
}

export function TermsPage() {
  const { language, setLanguage } = useLanguage();

  return (
    <LegalShell
      language={language}
      onLanguageChange={setLanguage}
      kicker="Legal"
      title={language === 'id' ? 'Syarat & Ketentuan' : 'Terms & Conditions'}
      description={
        language === 'id'
          ? 'Syarat ini mengatur penggunaan MineBotPanel. Harap baca dengan seksama sebelum menggunakan layanan kami.'
          : 'These terms govern your use of MineBotPanel. Please read them carefully before using our service.'
      }
      updatedAt="27 November 2026"
    >
      {sections.map((section) => (
        <section key={section.title.en} className="space-y-4">
          <h2 className="text-lg font-semibold text-white sm:text-xl">{pick(section.title, language)}</h2>
          {section.paragraphs?.map((paragraph) => (
            <p key={paragraph.en} className="text-slate-400">
              {pick(paragraph, language)}
            </p>
          ))}
          {section.bullets ? (
            <ul className="space-y-2 pl-1">
              {section.bullets.map((bullet) => (
                <li key={bullet.en} className="flex gap-3 text-slate-400">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-mint-400" />
                  <span>{pick(bullet, language)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}
    </LegalShell>
  );
}
