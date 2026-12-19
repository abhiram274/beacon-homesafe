import React from 'react';
import { ArrowRight, CheckCircle2, Cloud, ExternalLink, HardHat, PhoneCall, ShieldCheck, Users, WifiOff } from 'lucide-react';
import type { Playbook } from '../agent/index.js';
import { isAwsBackendConfigured } from '../services/syncClient';
import { PWAInstallButton } from './PWAInstallButton';

interface LandingPageProps {
  playbooks: Playbook[];
  isOnline: boolean;
  onStart: () => void;
  onOpenRole: (role: 'worker' | 'buddy') => void;
}

const HERO_IMG = '/src/assets/images/hero_winter_shift_1797678739515.jpg';
const GEAR_IMG = '/src/assets/images/winter_gear_kit_1797678739689.jpg';
const BUDDY_IMG = '/src/assets/images/buddy_coordination_1797678738701.jpg';

export const LandingPage: React.FC<LandingPageProps> = ({
  playbooks,
  isOnline,
  onStart,
  onOpenRole,
}) => {
  const awsConnected = isAwsBackendConfigured();

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A]">
      {/* Simple Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#D8DFE8] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#132B4C] whitespace-nowrap shrink-0"
          >
            ShiftShield
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]" aria-label="Primary">
            <a href="#why-use" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              How it helps
            </a>
            <a href="#workflow" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Who it&apos;s for
            </a>
            <a href="#playbooks" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Winter tips
            </a>
            <a href="#architecture" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              AWS &amp; Privacy
            </a>
          </nav>

          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center justify-center rounded-lg bg-[#132B4C] px-4 py-2 text-sm font-medium text-white hover:bg-[#0E203A] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            Get started
          </button>
        </div>
      </header>

      <main id="top">
        {/* Clear, human-friendly Hero */}
        <section className="relative overflow-hidden bg-[#132B4C]">
          <div className="absolute inset-0">
            <img
              src={HERO_IMG}
              alt="Outdoor winter delivery rider beside a scooter on a foggy northern Indian morning"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#0B1B31]/95 via-[#0B1B31]/85 to-[#0B1B31]/35"
              aria-hidden="true"
            />
          </div>

          <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6 md:py-24">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-[#E2E8F0]">
                Winter Hacks · Free Safety Companion for Outdoor Workers
              </p>
              <h1
                className="mt-4 font-display font-bold tracking-tight text-white"
                style={{ fontSize: 'clamp(2.1rem, 4.2vw, 3.35rem)', lineHeight: 1.08, textWrap: 'balance' }}
              >
                Stay safe on cold winter shifts — even without internet.
              </h1>
              <p className="mt-5 text-base leading-relaxed text-[#E2E8F0] sm:text-lg">
                Built for <strong>delivery riders, night guards, construction workers, and sanitation crews</strong>. Check your winter gear in 60 seconds, send quick offline check-ins, and let a trusted friend know if you miss one — without any GPS tracking.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenRole('worker')}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#132B4C] hover:bg-[#EDF0F5] transition-colors min-h-[48px] whitespace-nowrap"
                >
                  <HardHat className="h-4 w-4 shrink-0" aria-hidden="true" />
                  I&apos;m a Worker — Start Shift
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenRole('buddy')}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/40 bg-white/10 px-5 py-3 text-sm font-semibold text-white hover:bg-white/20 transition-colors min-h-[48px] whitespace-nowrap"
                >
                  <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                  I&apos;m a Buddy / Supervisor
                </button>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#CBD5E1]">
                <span>Works offline on any phone</span>
                <span aria-hidden="true">·</span>
                <span>Syncs to AWS when online</span>
                <span aria-hidden="true">·</span>
                <span>Zero GPS or camera tracking</span>
              </div>
            </div>
          </div>
        </section>

        {/* Crystal-clear 3-step explanation: Why & How to use */}
        <section id="why-use" className="border-b border-[#D8DFE8] bg-white">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#132B4C]">Why &amp; where to use ShiftShield</p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                3 simple steps for every cold night or early-morning shift
              </h2>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              <div className="rounded-xl border border-[#D8DFE8] bg-[#F7F8FA] p-6">
                <p className="font-mono text-xs font-semibold text-[#132B4C]">STEP 1 · BEFORE YOUR SHIFT</p>
                <h3 className="mt-2 font-display text-lg font-semibold text-[#0F172A]">60-second gear &amp; cold check</h3>
                <p className="mt-2 text-sm text-[#475569]">
                  Pick your job, shift hours, and weather. ShiftShield tells you what gear is missing (like gloves or dry spare layers) and gives practical cold-safety steps.
                </p>
              </div>

              <div className="rounded-xl border border-[#D8DFE8] bg-[#F7F8FA] p-6">
                <p className="font-mono text-xs font-semibold text-[#132B4C]">STEP 2 · DURING YOUR SHIFT</p>
                <h3 className="mt-2 font-display text-lg font-semibold text-[#0F172A]">1-tap offline check-ins</h3>
                <p className="mt-2 text-sm text-[#475569]">
                  Log if you&apos;re warm, damp, or need shelter — even with zero mobile signal. If your clothes get wet or you feel numb, your safety plan updates immediately.
                </p>
              </div>

              <div className="rounded-xl border border-[#D8DFE8] bg-[#F7F8FA] p-6">
                <p className="font-mono text-xs font-semibold text-[#132B4C]">STEP 3 · IF YOU MISS A CHECK-IN</p>
                <h3 className="mt-2 font-display text-lg font-semibold text-[#0F172A]">Calm buddy follow-up</h3>
                <p className="mt-2 text-sm text-[#475569]">
                  Only the buddy you choose sees your shared status. If a check-in is overdue, they get calm steps to call or text you — never false panic or invasive tracking.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Two-sided workflow section */}
        <section id="workflow" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl" style={{ textWrap: 'balance' }}>
              Two simple views — pick yours
            </h2>
            <p className="mt-3 text-base text-[#475569]">
              You control what is shared at all times. Sample demo data is preloaded so you can try either view immediately.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2 lg:items-stretch">
            {/* Worker card */}
            <article className="flex flex-col overflow-hidden rounded-xl border border-[#D8DFE8] bg-white">
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#EDF0F5]">
                <img
                  src={GEAR_IMG}
                  alt="Essential winter shift gear arranged neatly: insulated gloves, thermal cap, reflective band, thermos, and wool socks"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-1 flex-col p-6">
                <p className="text-xs font-medium text-[#475569]">01 · For Outdoor Workers</p>
                <h3 className="mt-2 font-display text-xl font-semibold text-[#0F172A]">
                  Prepare, check in, and stay warm
                </h3>
                <ul className="mt-4 space-y-2 text-sm text-[#475569]">
                  <li>Spot missing gloves, dry spare layers, or warm shelter before stepping out.</li>
                  <li>Send check-ins offline; wet clothing or cold symptoms update your plan right away.</li>
                  <li>Turn sharing on or off anytime for shift status, check-in details, and notes.</li>
                </ul>
                <div className="mt-auto pt-6">
                  <button
                    type="button"
                    onClick={() => onOpenRole('worker')}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#132B4C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0E203A] min-h-[44px]"
                  >
                    Open Worker View
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>

            {/* Buddy card */}
            <article className="flex flex-col overflow-hidden rounded-xl border border-[#D8DFE8] bg-white">
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#EDF0F5]">
                <img
                  src={BUDDY_IMG}
                  alt="Night-shift supervisor speaking with an outdoor worker outside a warm lit guard shelter"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-1 flex-col p-6">
                <p className="text-xs font-medium text-[#475569]">02 · For Buddies &amp; Supervisors</p>
                <h3 className="mt-2 font-display text-xl font-semibold text-[#0F172A]">
                  Check on teammates without spying
                </h3>
                <ul className="mt-4 space-y-2 text-sm text-[#475569]">
                  <li>See only teammates who opted in to share their shift status with you.</li>
                  <li>Get clear Stage 1–3 steps (wait, call/text, escalate) when a check-in is late.</li>
                  <li>Log the action you took so everyone stays coordinated.</li>
                </ul>
                <div className="mt-auto pt-6">
                  <button
                    type="button"
                    onClick={() => onOpenRole('buddy')}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#132B4C] px-4 py-2.5 text-sm font-semibold text-[#132B4C] hover:bg-[#EDF0F5] min-h-[44px]"
                  >
                    Open Buddy Dashboard
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* Offline & safety rules band */}
        <section id="offline" className="border-y border-[#D8DFE8] bg-white">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#132B4C]">
                  <WifiOff className="h-4 w-4" aria-hidden="true" />
                  Works with no signal
                </div>
                <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                  Built for dead zones and night shifts
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#475569]">
                  Your gear checklist, winter playbooks, and check-ins are saved directly on your phone. When mobile data comes back, queued check-ins sync safely to AWS without duplicates.
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <PWAInstallButton variant="solid" />
                  <a
                    href="tel:112"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-2.5 text-sm font-medium text-[#B91C1C] hover:bg-[#FEE2E2] min-h-[44px]"
                  >
                    <PhoneCall className="h-4 w-4" aria-hidden="true" />
                    Emergency 112
                  </a>
                </div>
              </div>

              <div className="lg:col-span-7 divide-y divide-[#D8DFE8] border-t border-b border-[#D8DFE8]">
                <div className="py-4">
                  <h3 className="font-display text-base font-semibold text-[#0F172A]">Clear safety guidance, never a medical diagnosis</h3>
                  <p className="mt-1 text-sm text-[#475569]">
                    If you report numbness or persistent shivering, ShiftShield gives immediate warm-shelter steps and shows India&apos;s 112 emergency button — it never pretends to be a doctor.
                  </p>
                </div>
                <div className="py-4">
                  <h3 className="font-display text-base font-semibold text-[#0F172A]">Honest sync status</h3>
                  <p className="mt-1 text-sm text-[#475569]">
                    Offline check-ins clearly show &ldquo;Awaiting sync&rdquo; until AWS confirms they are saved.
                  </p>
                </div>
                <div className="py-4">
                  <h3 className="font-display text-base font-semibold text-[#0F172A]">Worker-controlled privacy</h3>
                  <p className="mt-1 text-sm text-[#475569]">
                    You decide separately whether to share shift status, check-in details, personal notes, or overdue alerts.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bundled Playbooks list */}
        <section id="playbooks" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                Official winter safety playbooks (available offline)
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Practical cold-wave guidance from NDMA, MoHFW, and IMD stored right inside the app.
              </p>
            </div>
            <p className="font-mono text-xs text-[#475569] tabular-nums">
              {playbooks.length} playbooks · v1.0.0
            </p>
          </div>

          <div className="mt-8 divide-y divide-[#D8DFE8] border-t border-b border-[#D8DFE8] bg-white">
            {playbooks.map((pb) => (
              <div key={pb.playbookId} className="grid grid-cols-1 gap-3 px-5 py-4 md:grid-cols-12 md:items-center">
                <div className="md:col-span-2 font-mono text-xs font-medium text-[#132B4C] tabular-nums">
                  {pb.playbookId}
                </div>
                <div className="md:col-span-6">
                  <p className="font-medium text-[#0F172A]">{pb.topic}</p>
                  <p className="mt-0.5 text-xs text-[#475569]">{pb.applicableSituation}</p>
                </div>
                <div className="md:col-span-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#475569] md:justify-end">
                  <a
                    href={pb.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-[#132B4C] underline underline-offset-2"
                  >
                    Official source
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">Reviewed {pb.lastReviewedDate}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* AWS Architecture & live connection status */}
        <section id="architecture" className="border-t border-[#D8DFE8] bg-[#EDF0F5]/60">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                Powered by AWS Serverless
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                Every AWS service in ShiftShield has one clear job: keeping offline check-ins reliable, preventing duplicate writes, and enforcing worker consent on the server.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { name: 'Amazon S3 (Web)', role: 'Fast PWA static hosting' },
                { name: 'API Gateway', role: 'REST sync + idempotency' },
                { name: 'AWS Lambda', role: 'Consent & plan adaptation' },
                { name: 'DynamoDB', role: 'Workers, shifts, check-ins' },
                { name: 'Amazon S3 (Data)', role: 'Versioned JSON playbooks' },
              ].map((svc) => (
                <div key={svc.name} className="rounded-lg border border-[#D8DFE8] bg-white p-4">
                  <p className="font-display text-sm font-semibold text-[#0F172A]">{svc.name}</p>
                  <p className="mt-1 text-xs text-[#475569]">{svc.role}</p>
                </div>
              ))}
            </div>

            <p className="mt-6 flex items-center gap-2 text-xs text-[#475569]">
              {awsConnected ? (
                <>
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>
                    <strong>Live AWS Backend Connected</strong> ({isOnline ? 'browser online' : 'offline — queuing locally'}) · Deployed via AWS SAM (<span className="font-mono">ap-south-1</span>).
                  </span>
                </>
              ) : (
                <>
                  <Cloud className="h-4 w-4 shrink-0 text-[#132B4C]" aria-hidden="true" />
                  <span>
                    Running in local-first offline mode ({isOnline ? 'browser online' : 'offline'}) · Deploy <span className="font-mono">/aws/template.yaml</span> to enable cloud sync.
                  </span>
                </>
              )}
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#D8DFE8] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-xs text-[#475569] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#132B4C]" aria-hidden="true" />
            <span className="font-display font-semibold text-[#132B4C]">ShiftShield</span>
            <span aria-hidden="true">·</span>
            <span>Winter Hacks (WeMakeDevs × AWS)</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <span>Demo entries clearly labeled as sample data</span>
            <span aria-hidden="true">·</span>
            <span>Emergency India: 112</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
