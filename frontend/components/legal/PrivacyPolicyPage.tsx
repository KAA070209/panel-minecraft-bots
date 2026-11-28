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
    title: { id: '1. Pendahuluan', en: '1. Introduction' },
    paragraphs: [
      {
        id: 'Kebijakan Privasi ini menjelaskan bagaimana MineBotPanel ("kami") mengumpulkan, menggunakan, menyimpan, dan melindungi informasi Anda saat menggunakan situs web, dashboard, dan layanan terkait MineBotPanel ("Layanan"). Dengan menggunakan Layanan, Anda menyetujui praktik yang dijelaskan dalam kebijakan ini.',
        en: 'This Privacy Policy explains how MineBotPanel ("we", "us") collects, uses, stores, and protects your information when you use the MineBotPanel website, dashboard, and related services ("Service"). By using the Service, you agree to the practices described in this policy.'
      }
    ]
  },
  {
    title: { id: '2. Informasi yang Kami Kumpulkan', en: '2. Information We Collect' },
    paragraphs: [
      {
        id: 'Kami dapat mengumpulkan informasi yang Anda berikan secara langsung dan informasi yang dihasilkan saat Anda menggunakan Layanan, termasuk:',
        en: 'We may collect information you provide directly and information generated when you use the Service, including:'
      }
    ],
    bullets: [
      {
        id: 'Informasi akun: nama, alamat email, kata sandi terenkripsi, dan preferensi akun.',
        en: 'Account information: name, email address, encrypted password, and account preferences.'
      },
      {
        id: 'Data konfigurasi bot: nama bot, pengaturan server tujuan, parameter otomatisasi, dan preferensi fitur yang Anda simpan di panel.',
        en: 'Bot configuration data: bot names, target server settings, automation parameters, and feature preferences you save in the panel.'
      },
      {
        id: 'Data operasional: log aktivitas bot, status koneksi, metrik penggunaan, dan informasi diagnostik untuk menjaga keandalan layanan.',
        en: 'Operational data: bot activity logs, connection status, usage metrics, and diagnostic information to maintain service reliability.'
      },
      {
        id: 'Data pembayaran: jika Anda membeli paket berbayar, pembayaran diproses oleh penyedia pembayaran pihak ketiga. Kami tidak menyimpan nomor kartu pembayaran lengkap di server kami.',
        en: 'Payment data: if you purchase a paid plan, payments are processed by third-party payment providers. We do not store full payment card numbers on our servers.'
      },
      {
        id: 'Data teknis: alamat IP, jenis browser, perangkat, bahasa, dan cookie atau penyimpanan lokal yang diperlukan untuk fungsi situs.',
        en: 'Technical data: IP address, browser type, device, language, and cookies or local storage required for site functionality.'
      }
    ]
  },
  {
    title: { id: '3. Cara Kami Menggunakan Informasi', en: '3. How We Use Information' },
    paragraphs: [
      {
        id: 'Kami menggunakan informasi Anda untuk tujuan berikut:',
        en: 'We use your information for the following purposes:'
      }
    ],
    bullets: [
      {
        id: 'Menyediakan, mengoperasikan, dan memelihara Layanan MineBotPanel.',
        en: 'Provide, operate, and maintain the MineBotPanel Service.'
      },
      {
        id: 'Mengautentikasi pengguna, mengelola akun, dan memproses langganan atau permintaan dukungan.',
        en: 'Authenticate users, manage accounts, and process subscriptions or support requests.'
      },
      {
        id: 'Memantau performa, mencegah penyalahgunaan, mendeteksi masalah keamanan, dan meningkatkan stabilitas sistem.',
        en: 'Monitor performance, prevent abuse, detect security issues, and improve system stability.'
      },
      {
        id: 'Mengirim pemberitahuan penting terkait layanan, perubahan kebijakan, atau pembaruan keamanan.',
        en: 'Send important service notices, policy changes, or security updates.'
      }
    ]
  },
  {
    title: { id: '4. Penyimpanan dan Keamanan Data', en: '4. Data Storage and Security' },
    paragraphs: [
      {
        id: 'Kami menerapkan langkah-langkah teknis dan organisasi yang wajar untuk melindungi data Anda, termasuk kontrol akses, enkripsi kredensial sensitif yang disimpan, dan pemisahan proses layanan. Namun, tidak ada metode transmisi atau penyimpanan elektronik yang sepenuhnya aman, sehingga kami tidak dapat menjamin keamanan absolut.',
        en: 'We implement reasonable technical and organizational measures to protect your data, including access controls, encryption of stored sensitive credentials, and service process isolation. However, no method of electronic transmission or storage is completely secure, so we cannot guarantee absolute security.'
      }
    ]
  },
  {
    title: { id: '5. Berbagi Informasi dengan Pihak Ketiga', en: '5. Sharing Information with Third Parties' },
    paragraphs: [
      {
        id: 'Kami tidak menjual data pribadi Anda. Kami dapat membagikan informasi terbatas dengan pihak ketiga hanya jika diperlukan untuk mengoperasikan Layanan, seperti penyedia infrastruktur, pemroses pembayaran, atau layanan analitik/monitoring, dan hanya sejauh yang diperlukan untuk tujuan tersebut. Kami juga dapat mengungkapkan informasi jika diwajibkan oleh hukum atau untuk melindungi hak, keamanan, dan integritas Layanan.',
        en: 'We do not sell your personal data. We may share limited information with third parties only when necessary to operate the Service, such as infrastructure providers, payment processors, or analytics/monitoring services, and only to the extent required for those purposes. We may also disclose information when required by law or to protect the rights, safety, and integrity of the Service.'
      }
    ]
  },
  {
    title: { id: '6. Cookie dan Penyimpanan Lokal', en: '6. Cookies and Local Storage' },
    paragraphs: [
      {
        id: 'MineBotPanel dapat menggunakan cookie atau penyimpanan lokal browser untuk menyimpan preferensi seperti bahasa, sesi autentikasi, dan pengaturan antarmuka. Anda dapat mengatur browser untuk menolak cookie atau menghapus data lokal, tetapi beberapa fitur Layanan mungkin tidak berfungsi dengan benar.',
        en: 'MineBotPanel may use cookies or browser local storage to store preferences such as language, authentication sessions, and interface settings. You can configure your browser to refuse cookies or clear local data, but some Service features may not function properly.'
      }
    ]
  },
  {
    title: { id: '7. Hak dan Pilihan Anda', en: '7. Your Rights and Choices' },
    paragraphs: [
      {
        id: 'Tergantung pada hukum yang berlaku, Anda dapat memiliki hak untuk mengakses, memperbarui, atau meminta penghapusan data pribadi tertentu. Anda juga dapat memperbarui sebagian informasi akun langsung dari dashboard. Untuk permintaan terkait privasi, hubungi kami melalui saluran dukungan resmi.',
        en: 'Depending on applicable law, you may have rights to access, update, or request deletion of certain personal data. You may also update some account information directly from the dashboard. For privacy-related requests, contact us through official support channels.'
      }
    ]
  },
  {
    title: { id: '8. Perubahan Kebijakan', en: '8. Changes to This Policy' },
    paragraphs: [
      {
        id: 'Kami dapat memperbarui Kebijakan Privasi ini dari waktu ke waktu. Perubahan material akan ditandai dengan tanggal pembaruan terbaru di halaman ini. Penggunaan Layanan secara berkelanjutan setelah perubahan berlaku berarti Anda menerima kebijakan yang diperbarui.',
        en: 'We may update this Privacy Policy from time to time. Material changes will be indicated by the latest update date on this page. Continued use of the Service after changes take effect means you accept the updated policy.'
      }
    ]
  },
  {
    title: { id: '9. Kontak', en: '9. Contact' },
    paragraphs: [
      {
        id: 'Jika Anda memiliki pertanyaan tentang Kebijakan Privasi ini atau cara kami menangani data, silakan hubungi tim MineBotPanel melalui halaman dukungan atau kanal komunitas resmi kami.',
        en: 'If you have questions about this Privacy Policy or how we handle data, please contact the MineBotPanel team through our support page or official community channels.'
      }
    ]
  }
];

function pick(value: Localized, language: LandingLanguage) {
  return language === 'id' ? value.id : value.en;
}

export function PrivacyPolicyPage() {
  const { language, setLanguage } = useLanguage();

  return (
    <LegalShell
      language={language}
      onLanguageChange={setLanguage}
      kicker={language === 'id' ? 'Legal' : 'Legal'}
      title={language === 'id' ? 'Kebijakan Privasi' : 'Privacy Policy'}
      description={
        language === 'id'
          ? 'Kami menghargai privasi Anda. Halaman ini menjelaskan data apa yang dikumpulkan, bagaimana digunakan, dan pilihan yang Anda miliki saat menggunakan MineBotPanel.'
          : 'We value your privacy. This page explains what data is collected, how it is used, and the choices you have when using MineBotPanel.'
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
