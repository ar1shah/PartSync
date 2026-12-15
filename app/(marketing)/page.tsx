import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowRight, ClipboardList, FileSpreadsheet, LayoutDashboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrowserFrame } from "@/components/landing/BrowserFrame";
import { FeatureMedia } from "@/components/landing/FeatureMedia";
import { FeatureScroller, type LandingFeature } from "@/components/landing/FeatureScroller";
import { CONTACT_HREF } from "@/components/landing/contact";
import { LANDING_MEDIA } from "@/components/landing/media";

export const metadata: Metadata = {
  title: { absolute: "PartSync · Spare-parts inventory for maintenance teams" },
  description:
    "PartSync keeps a maintenance team's spare-parts catalog, floor usage forms, repairs and reorder signals in one place.",
  openGraph: {
    type: "website",
    siteName: "PartSync",
    title: "PartSync · Spare-parts inventory for maintenance teams",
    description:
      "Spare-parts catalog, floor usage forms, repairs and reorder signals for maintenance teams, in one place.",
    url: "/",
  },
  twitter: {
    card: "summary",
    title: "PartSync · Spare-parts inventory for maintenance teams",
    description:
      "Spare-parts catalog, floor usage forms, repairs and reorder signals for maintenance teams, in one place.",
  },
};

// Fully static: no session or database reads on the marketing page.
export const dynamic = "force-static";

const FEATURES: LandingFeature[] = [
  {
    slot: "scan",
    eyebrow: "Scan",
    title: "Scan a label, find the part.",
    body: "Point a phone camera at a part's QR label, or enter a QR or RFID tag value, and PartSync pulls up the part with its stock, locations and specs.",
  },
  {
    slot: "catalog",
    eyebrow: "Catalog",
    title: "Every part, with a photo and a place.",
    body: "Search thousands of parts by number or name, filter by category or stock, and open any part for its photo, specifications and warehouse, zone and location.",
  },
  {
    slot: "forms",
    eyebrow: "Floor forms",
    title: "Usage and requests sync in on their own.",
    body: "Technicians log parts used and request parts from the Google Forms they already know. Each submission lands in PartSync automatically, and part numbers it can't match are flagged for review.",
  },
  {
    slot: "import",
    eyebrow: "Excel import",
    title: "Import a spreadsheet, check it first.",
    body: "Upload your inventory export and review every new part, new location and quantity change before it's applied. Nothing changes until you confirm.",
  },
  {
    slot: "dashboard",
    eyebrow: "Dashboard",
    title: "See what the floor is actually using.",
    body: "Out-of-stock parts, today's consumption, usage by line, top consumers over 30 days and a weekly overview, on a dashboard each person can arrange.",
  },
  {
    slot: "repair",
    eyebrow: "Repairs",
    title: "Know which parts are out for repair.",
    body: "Log parts sent out for repair with an expected return date. Anything past due is flagged as overdue on the repair list and the dashboard.",
  },
  {
    slot: "roles",
    eyebrow: "Team",
    title: "Roles, an activity log and notifications.",
    body: "Admins and staff get different permissions, changes are recorded in an activity log, and new requests, urgent requests and unrecognized part numbers raise notifications.",
  },
];

const STEPS = [
  {
    icon: ClipboardList,
    title: "Log usage on the floor",
    body: "Technicians submit parts-used and parts-request forms from their phones. Every submission syncs into PartSync and is matched to a part.",
  },
  {
    icon: FileSpreadsheet,
    title: "Keep stock current",
    body: "Import your inventory spreadsheet, review the changes it would make, and apply them. Quantities and locations update in one step.",
  },
  {
    icon: LayoutDashboard,
    title: "See what to reorder",
    body: "The dashboard shows what's out of stock, what's being used fastest and which requests are urgent, so planners know what to buy next.",
  },
];

export default function LandingPage() {
  const hero = LANDING_MEDIA.hero;

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-100 bg-gradient-to-b from-slate-50 to-white">
        <div className="mx-auto grid max-w-6xl gap-14 px-4 pb-20 pt-16 sm:px-6 sm:pt-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-12 lg:pb-28">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-blue-700">
              Spare-parts inventory for maintenance teams
            </p>
            <h1 className="mt-4 text-4xl font-semibold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl">
              Know what&rsquo;s on the shelf before the line goes down.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600">
              PartSync puts your parts catalog, floor usage forms, repairs and reorder signals in
              one place, so technicians find parts fast and planners see what to buy.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button size="lg" asChild>
                <a href={CONTACT_HREF}>
                  Get in touch
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <a href="#features">
                  See how it works
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </a>
              </Button>
            </div>
            <p className="mt-8 max-w-md border-l-2 border-slate-200 pl-4 text-sm leading-relaxed text-slate-500">
              Built for, and running daily on, a real textile plant&rsquo;s maintenance floor.
            </p>
          </div>

          <BrowserFrame path={hero.path} className="lg:-mr-10 xl:-mr-20">
            <FeatureMedia {...hero} priority sizes="(min-width: 1024px) 720px, 100vw" />
          </BrowserFrame>
        </div>
      </section>

      {/* Features */}
      <section id="features" aria-labelledby="features-heading" className="scroll-mt-16">
        <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 lg:py-28">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-wider text-blue-700">Features</p>
            <h2
              id="features-heading"
              className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl"
            >
              From the shelf to the reorder list.
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-slate-600">
              Everything a maintenance crew touches in a day, in one app that works on the phone in
              their pocket and the desk in the office.
            </p>
          </div>
          <div className="mt-16 lg:mt-8">
            <FeatureScroller features={FEATURES} />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section
        id="how-it-works"
        aria-labelledby="how-heading"
        className="scroll-mt-16 border-y border-slate-100 bg-slate-50"
      >
        <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-wider text-blue-700">
              How it works
            </p>
            <h2
              id="how-heading"
              className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl"
            >
              Three steps, every day.
            </h2>
          </div>
          <ol className="mt-12 grid gap-6 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                    <step.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-sm text-slate-400">
                    Step {index + 1}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-semibold text-slate-900">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Closing CTA */}
      <section aria-labelledby="cta-heading">
        <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
          <div className="relative overflow-hidden rounded-2xl bg-slate-900 px-6 py-14 text-center sm:px-12 sm:py-16">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,rgba(29,78,216,0.45),transparent)]"
            />
            <div className="relative">
              <h2
                id="cta-heading"
                className="text-3xl font-semibold tracking-tight text-white sm:text-4xl"
              >
                Run your parts room on PartSync.
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-slate-300">
                Tell us how your team tracks spare parts today and we&rsquo;ll show you what it
                looks like in PartSync.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Button size="lg" asChild className="bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200">
                  <a href={CONTACT_HREF}>
                    Get in touch
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  asChild
                  className="border-slate-600 bg-transparent text-white hover:border-slate-400 hover:bg-white/5"
                >
                  <Link href="/login">Sign in</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
