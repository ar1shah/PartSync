"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { BrowserFrame } from "./BrowserFrame";
import { FeatureMedia } from "./FeatureMedia";
import { LANDING_MEDIA, type MediaSlot } from "./media";

export interface LandingFeature {
  slot: MediaSlot;
  eyebrow: string;
  title: string;
  body: string;
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/** Alternating feature rows: copy on one side, its own clip on the other. */
export function FeatureRows({ features }: { features: LandingFeature[] }) {
  return (
    <ol>
      {features.map((feature, index) => (
        <FeatureRow key={feature.slot} feature={feature} index={index} />
      ))}
    </ol>
  );
}

function FeatureRow({ feature, index }: { feature: LandingFeature; index: number }) {
  const media = LANDING_MEDIA[feature.slot];
  const flipped = index % 2 === 1;
  const rowRef = useRef<HTMLLIElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  // "armed" applies the pre-reveal hidden state. It is only set after mount,
  // for rows still below the fold, so content is never hidden without JS.
  const [armed, setArmed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [inView, setInView] = useState(false);

  // Entrance: reveal once, the first time the row enters the viewport.
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    let first = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (first) {
          first = false;
          const viewportHeight = entry.rootBounds?.height ?? window.innerHeight;
          const belowFold = entry.boundingClientRect.top >= viewportHeight;
          if (belowFold && !window.matchMedia(REDUCED_MOTION).matches) {
            setArmed(true);
            return;
          }
        }
        if (entry.isIntersecting) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: [0, 0.15] },
    );
    observer.observe(row);
    return () => observer.disconnect();
  }, []);

  // Playback: the clip plays while its frame is at least half in view.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(Boolean(entry && entry.intersectionRatio >= 0.5)),
      { threshold: 0.5 },
    );
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const hidden = armed && !revealed;

  return (
    <li
      ref={rowRef}
      className={cn(
        "grid items-center gap-8 py-12 sm:py-16 lg:gap-16 lg:py-20",
        flipped
          ? "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
          : "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]",
      )}
    >
      <div
        className={cn(
          flipped && "lg:order-2",
          armed && "transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none",
          hidden ? "translate-y-3 opacity-0" : "translate-y-0 opacity-100",
          "motion-reduce:translate-y-0 motion-reduce:opacity-100",
        )}
      >
        <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
          <span className="mr-2 font-mono text-slate-400">{String(index + 1).padStart(2, "0")}</span>
          {feature.eyebrow}
        </p>
        <h3 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          {feature.title}
        </h3>
        <p className="mt-3 max-w-md text-base leading-relaxed text-slate-600">{feature.body}</p>
      </div>

      <div
        ref={frameRef}
        className={cn(
          flipped && "lg:order-1",
          armed && "transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none",
          hidden ? "scale-[0.96] opacity-0" : "scale-100 opacity-100",
          "motion-reduce:scale-100 motion-reduce:opacity-100",
        )}
      >
        <BrowserFrame path={media.path}>
          <FeatureMedia {...media} play={inView} sizes="(min-width: 1024px) 640px, (min-width: 640px) 90vw, 100vw" />
        </BrowserFrame>
      </div>
    </li>
  );
}
