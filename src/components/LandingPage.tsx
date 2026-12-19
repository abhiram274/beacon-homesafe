import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cloud,
  ExternalLink,
  HardHat,
  HeartHandshake,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Users,
  Wind,
  WifiOff,
} from 'lucide-react';
import {
  assess_shift_conditions,
  retrieve_winter_playbook,
  type MoistureLevel,
  type PerceivedCold,
  type Playbook,
  type VisibilityLevel,
  type WorkCategory,
} from '../agent/index.js';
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

type PersonaKey = 'elder' | 'worker' | 'commuter';
type ConditionKey = 'cold_wave' | 'fog_smog' | 'wet_rain';

const PERSONA_MAP: Record<
  PersonaKey,
  { label: string; category: WorkCategory; hours: number; desc: string }
> = {
  elder: {
    label: 'Elderly Parent / Home Care',
    category: 'security',
    hours: 6,
    desc: 'Morning/night cold-wave checks, safe indoor heating ventilation, and calm family alerts.',
  },
  worker: {
    label: 'Outdoor / Delivery Worker',
    category: 'delivery',
    hours: 8,
    desc: 'Gear-gap checks, wet-clothing alerts, and offline-first check-ins on flaky networks.',
  },
  commuter: {
    label: 'Night Commuter / Guard',
    category: 'other_outdoor',
    hours: 5,
    desc: 'Dense-fog visibility prep, shelter routing, and staged buddy check-ins.',
  },
};

const CONDITION_MAP: Record<
  ConditionKey,
  {
    label: string;
    cold: PerceivedCold;
    moisture: MoistureLevel;
    visibility: VisibilityLevel;
    topics: string[];
  }
> = {
  cold_wave: {
    label: 'Severe Cold Wave',
    cold: 'extreme_cold',
    moisture: 'dry',
    visibility: 'hazy',
    topics: ['clothing', 'shelter', 'symptoms'],
  },
  fog_smog: {
    label: 'Dense Fog & Winter Smog',
    cold: 'very_cold',
    moisture: 'fog_damp',
    visibility: 'dense_fog',
    topics: ['visibility', 'ventilation', 'clothing'],
  },
  wet_rain: {
    label: 'Wet / Rainy Chill',
    cold: 'very_cold',
    moisture: 'rain_wet',
    visibility: 'hazy',
    topics: ['wet_clothing', 'shelter', 'symptoms'],
  },
};

export const LandingPage: React.FC<LandingPageProps> = ({
  playbooks,
  isOnline,
  onStart,
  onOpenRole,
}) => {
  const awsConnected = isAwsBackendConfigured();
  const [persona, setPersona] = useState<PersonaKey>('worker');
  const [condition, setCondition] = useState<ConditionKey>('fog_smog');

  const livePreview = useMemo(() => {
    const p = PERSONA_MAP[persona];
    const c = CONDITION_MAP[condition];
    const assessment = assess_shift_conditions({
      workCategory: p.category,
      startTime: '21:00',
      endTime: '03:00',
      outdoorHours: p.hours,
      perceivedCold: c.cold,
      windLevel: 'strong',
      moisture: c.moisture,
      visibility: c.visibility,
      shelterAccess: 'intermittent',
      hasBuddy: true,
    });
    const matchedPlaybooks = retrieve_winter_playbook({
      topics: c.topics,
      playbooks,
    });
    return { assessment, matchedPlaybooks, personaInfo: p, conditionInfo: c };
  }, [persona, condition, playbooks]);

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A]">
      {/* Simple Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#D8DFE8] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#132B4C] whitespace-nowrap shrink-0"
          >
            ShiftShield <span className="text-xs font-medium text-[#475569]">· Winter Guardian</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]" aria-label="Primary">
            <a href="#simulator" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Try Risk Check
            </a>
            <a href="#workflow" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Who it protects
            </a>
            <a href="#playbooks" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Playbooks
            </a>
            <a href="#architecture" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              AWS Architecture
            </a>
          </nav>

          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center justify-center rounded-lg bg-[#132B4C] px-4 py-2 text-sm font-medium text-white hover:bg-[#0E203A] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            Open App
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="relative overflow-hidden bg-[#132B4C]">
          <div className="absolute inset-0">
            <img
              src={HERO_IMG}
              alt="Outdoor winter delivery rider beside a scooter on a foggy northern Indian morning"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#0B1B31]/95 via-[#0B1B31]/85 to-[#0B1B31]/40"
              aria-hidden="true"
            />
          </div>

          <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-[#E2E8F0]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Winter Hacks · Cold-Wave, Smog &amp; Night-Shift Guardian
              </p>
              <h1
                className="mt-4 font-display font-bold tracking-tight text-white"
                style={{ fontSize: 'clamp(2.1rem, 4.2vw, 3.25rem)', lineHeight: 1.08, textWrap: 'balance' }}
              >
                Protect elders, outdoor workers, and night commuters from winter cold &amp; smog.
              </h1>
              <p className="mt-4 text-base leading-relaxed text-[#E2E8F0] sm:text-lg">
                Combining <strong>cold-exposure risk checks</strong>, <strong>dense-fog &amp; smog guidance</strong>, <strong>1-tap offline check-ins</strong>, and <strong>calm family/buddy escalation</strong> — powered by AWS Serverless without any GPS tracking.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenRole('worker')}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#132B4C] hover:bg-[#EDF0F5] transition-colors min-h-[48px] whitespace-nowrap"
                >
                  <HardHat className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Start Protected Shift
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenRole('buddy')}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/40 bg-white/10 px-5 py-3 text-sm font-semibold text-white hover:bg-white/20 transition-colors min-h-[48px] whitespace-nowrap"
                >
                  <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Family / Buddy Monitor
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive 10-Second Winter Risk & Care Simulator */}
        <section id="simulator" className="border-b border-[#D8DFE8] bg-white">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#132B4C]">
                  Interactive Live Preview · Zero Setup Required
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                  See your winter safety plan in 5 seconds
                </h2>
              </div>
              <p className="text-xs text-[#475569]">
                Powered by our deterministic offline safety engine + NDMA/MoHFW playbooks
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Controls */}
              <div className="lg:col-span-5 space-y-5 rounded-xl border border-[#D8DFE8] bg-[#F7F8FA] p-5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                    1. Who are you protecting?
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-2">
                    {(Object.keys(PERSONA_MAP) as PersonaKey[]).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setPersona(key)}
                        className={`rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors ${
                          persona === key
                            ? 'border-[#132B4C] bg-[#132B4C] text-white font-semibold'
                            : 'border-[#D8DFE8] bg-white text-[#0F172A] hover:border-[#132B4C]'
                        }`}
                      >
                        {PERSONA_MAP[key].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                    2. Tonight&apos;s winter condition
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-2">
                    {(Object.keys(CONDITION_MAP) as ConditionKey[]).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setCondition(key)}
                        className={`rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors ${
                          condition === key
                            ? 'border-[#132B4C] bg-[#EDF0F5] text-[#132B4C] font-semibold'
                            : 'border-[#D8DFE8] bg-white text-[#0F172A] hover:border-[#132B4C]'
                        }`}
                      >
                        {CONDITION_MAP[key].label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Live Output */}
              <div className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-[#D8DFE8] bg-white p-6">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D8DFE8] pb-4">
                    <div>
                      <p className="text-xs font-medium text-[#475569]">
                        {livePreview.personaInfo.label} · {livePreview.conditionInfo.label}
                      </p>
                      <h3 className="mt-1 font-display text-xl font-bold text-[#0F172A]">
                        Exposure Level:{' '}
                        <span className="uppercase text-[#B45309]">
                          {livePreview.assessment.exposureLevel}
                        </span>
                      </h3>
                    </div>
                    <div className="rounded-lg bg-[#EDF0F5] px-3 py-2 text-right">
                      <p className="text-[11px] font-medium text-[#475569]">Check-in cadence</p>
                      <p className="font-mono text-sm font-bold text-[#132B4C]">
                        Every {livePreview.assessment.recommendedCheckInIntervalMin} min
                      </p>
                    </div>
                  </div>

                  <p className="mt-4 text-sm text-[#475569]">{livePreview.personaInfo.desc}</p>

                  <div className="mt-5 space-y-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                      Recommended Immediate Actions ({livePreview.matchedPlaybooks.length} Playbooks Matched)
                    </p>
                    {livePreview.matchedPlaybooks.slice(0, 3).map((pb) => (
                      <div
                        key={pb.playbookId}
                        className="rounded-lg border border-[#D8DFE8] bg-[#F7F8FA] p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-[#0F172A]">{pb.topic}</span>
                          <span className="font-mono text-[11px] text-[#132B4C]">{pb.playbookId}</span>
                        </div>
                        <p className="mt-1 text-xs text-[#475569]">{pb.applicableSituation}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#D8DFE8] pt-4">
                  <button
                    type="button"
                    onClick={() => onOpenRole('worker')}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#132B4C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0E203A] min-h-[44px]"
                  >
                    Launch Full Shift &amp; 1-Tap Check-In
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenRole('buddy')}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-[#132B4C] hover:underline underline-offset-4 min-h-[44px]"
                  >
                    Preview Buddy / Family View →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Four Pillars inspired by Bharat Builds Tour */}
        <section className="border-b border-[#D8DFE8] bg-[#F7F8FA]">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#D8DFE8] bg-white p-5">
                <HeartHandshake className="h-5 w-5 text-[#132B4C]" aria-hidden="true" />
                <h3 className="mt-3 font-display text-base font-semibold text-[#0F172A]">Elder &amp; Family Care</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  Morning &amp; night cold-wave check-ins plus safe indoor heating ventilation reminders.
                </p>
              </div>
              <div className="rounded-xl border border-[#D8DFE8] bg-white p-5">
                <HardHat className="h-5 w-5 text-[#132B4C]" aria-hidden="true" />
                <h3 className="mt-3 font-display text-base font-semibold text-[#0F172A]">Cold &amp; Wetness Alerts</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  Instant gear-gap warnings and wet-clothing plan updates for outdoor shift workers.
                </p>
              </div>
              <div className="rounded-xl border border-[#D8DFE8] bg-white p-5">
                <Wind className="h-5 w-5 text-[#132B4C]" aria-hidden="true" />
                <h3 className="mt-3 font-display text-base font-semibold text-[#0F172A]">Fog &amp; Smog Playbooks</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  Bundled NDMA &amp; IMD visibility and cold-wave guidance accessible with zero internet.
                </p>
              </div>
              <div className="rounded-xl border border-[#D8DFE8] bg-white p-5">
                <Users className="h-5 w-5 text-[#132B4C]" aria-hidden="true" />
                <h3 className="mt-3 font-display text-base font-semibold text-[#0F172A]">Calm Buddy Escalation</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  Staged 1 → 2 → 3 follow-ups if a check-in is missed, strictly respecting 4 consent flags.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Two-sided workflow section */}
        <section id="workflow" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl" style={{ textWrap: 'balance' }}>
              Two simple views — pick yours
            </h2>
            <p className="mt-3 text-base text-[#475569]">
              Preloaded with realistic sample data so you can test both sides in seconds.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2 lg:items-stretch">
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
                <p className="text-xs font-medium text-[#475569]">01 · Worker &amp; Care Mode</p>
                <h3 className="mt-2 font-display text-xl font-semibold text-[#0F172A]">
                  Prepare, check in with 1 tap, and stay warm
                </h3>
                <ul className="mt-4 space-y-2 text-sm text-[#475569]">
                  <li>Spot missing gloves, dry spare layers, or warm shelter before stepping out.</li>
                  <li>Send 1-tap check-ins offline; wet clothing or numbness adapts your plan immediately.</li>
                  <li>Control 4 privacy flags so nothing is shared without your permission.</li>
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
                <p className="text-xs font-medium text-[#475569]">02 · Family, Buddy &amp; Supervisor Mode</p>
                <h3 className="mt-2 font-display text-xl font-semibold text-[#0F172A]">
                  Check on loved ones or teammates without spying
                </h3>
                <ul className="mt-4 space-y-2 text-sm text-[#475569]">
                  <li>See only people who opted in to share their shift or check-in status.</li>
                  <li>Follow calm Stage 1–3 steps (wait, call/text, escalate) when a check-in is late.</li>
                  <li>Log actions taken without exposing private personal notes.</li>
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
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#132B4C]">
                  <WifiOff className="h-4 w-4" aria-hidden="true" />
                  Works offline · Non-diagnostic · India 112 Ready
                </div>
                <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                  Built for dead zones, fog, and winter nights
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                  Check-ins save safely on your device and sync to AWS API Gateway + DynamoDB with idempotency protection when your signal returns.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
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
          </div>
        </section>

        {/* Bundled Playbooks list */}
        <section id="playbooks" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                Official winter safety playbooks (available offline)
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Grounded in NDMA, MoHFW, and IMD guidance — stored in S3 and bundled locally.
              </p>
            </div>
            <p className="font-mono text-xs text-[#475569] tabular-nums">
              {playbooks.length} playbooks · v1.0.0
            </p>
          </div>

          <div className="mt-6 divide-y divide-[#D8DFE8] border-t border-b border-[#D8DFE8] bg-white">
            {playbooks.map((pb) => (
              <div key={pb.playbookId} className="grid grid-cols-1 gap-3 px-5 py-3.5 md:grid-cols-12 md:items-center">
                <div className="md:col-span-2 font-mono text-xs font-medium text-[#132B4C] tabular-nums">
                  {pb.playbookId}
                </div>
                <div className="md:col-span-6">
                  <p className="font-medium text-sm text-[#0F172A]">{pb.topic}</p>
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
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                Powered by AWS Serverless
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                Every AWS service solves a real reliability or privacy problem — offline sync idempotency, server-side consent filtering, and versioned safety playbooks.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { name: 'Amazon S3 (Web)', role: 'Fast PWA static hosting' },
                { name: 'API Gateway', role: 'REST sync + idempotency' },
                { name: 'AWS Lambda', role: 'Consent & plan adaptation' },
                { name: 'DynamoDB', role: '5 tables + GSIs (on-demand)' },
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
            <span className="font-display font-semibold text-[#132B4C]">ShiftShield · Winter Guardian</span>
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
