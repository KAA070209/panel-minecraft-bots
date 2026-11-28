import type { Metadata } from 'next';
import { LandingPage } from '@/components/landing/LandingPage';

export const metadata: Metadata = {
  title: 'MineBotPanel — Otomatisasi Server Minecraft Tanpa Batas / Automate Minecraft Servers',
  description:
    'Panel bot Minecraft dengan auto-farming, Auto Grinding Skill, semua skill, konsol live, anti-raid, dan integrasi Discord. / Minecraft bot panel with auto-farming, Auto Grinding Skill, all skills, live console, anti-raid, and Discord integration.'
};

export default function Page() {
  return (
    <>
      <noscript>
        <style>{`.reveal{opacity:1 !important;transform:none !important}`}</style>
      </noscript>
      <LandingPage />
    </>
  );
}
