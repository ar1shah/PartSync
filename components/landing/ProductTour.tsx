"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ClipboardList, PackagePlus, ScanLine, Search, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { BrowserFrame } from "./BrowserFrame";
import { FeatureMedia } from "./FeatureMedia";
import { LANDING_MEDIA, type MediaSlot } from "./media";
import { useReducedMotion } from "./useReducedMotion";

interface TourStep {
  slot: MediaSlot;
  label: string;
  hint: string;
  icon: LucideIcon;
}

const STEPS: TourStep[] = [
  { slot: "tour-find", label: "Find a part", hint: "Search the catalog", icon: Search },
  { slot: "tour-log", label: "Log usage", hint: "Forms sync in", icon: ClipboardList },
  { slot: "tour-scan", label: "Scan", hint: "QR label to part", icon: ScanLine },
  { slot: "tour-reorder", label: "Reorder", hint: "Requests and stock-outs", icon: PackagePlus },
];

/** Used when a clip's duration isn't known (metadata missing or failed). */
const FALLBACK_SECONDS = 8;

/**
 * Hero product tour: four tabs above a large browser frame. While
 * auto-advancing, each clip plays once with a progress bar on its tab, then
 * the next tab takes over (wrapping around). Choosing a tab stops the tour
 * for good and loops the chosen clip.
 */
export function ProductTour() {
  const baseId = useId();
  const reducedMotion = useReducedMotion();
  const [active, setActive] = useState(0);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [inView, setInView] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const progressRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const step = STEPS[active]!;
  const media = LANDING_MEDIA[step.slot];
  const panelId = `${baseId}-panel`;
  const tabId = (index: number) => `${baseId}-tab-${index}`;
  const running = autoAdvance && inView && !reducedMotion;

  // Pause the tour while it's scrolled out of view.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(Boolean(entry && entry.intersectionRatio >= 0.25)),
      { threshold: [0, 0.25] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const advance = useCallback(() => setActive((current) => (current + 1) % STEPS.length), []);

  const onVideoElement = useCallback((video: HTMLVideoElement | null) => {
    videoRef.current = video;
  }, []);

  const onEnded = useCallback(() => {
    if (autoAdvance) advance();
  }, [autoAdvance, advance]);

  // Drive the active tab's progress bar from the clip's own clock; fall back
  // to a fixed timer when the clip has no usable duration.
  useEffect(() => {
    const bar = progressRefs.current[active];
    if (!bar) return;
    bar.style.transform = "scaleX(0)";
    if (!running) return;
    let elapsed = 0;
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      const video = videoRef.current;
      const duration = video && Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
      if (video && duration) {
        // The clip's `ended` event advances the tour.
        bar.style.transform = `scaleX(${Math.min(video.currentTime / duration, 1)})`;
      } else {
        elapsed += dt;
        const progress = elapsed / (FALLBACK_SECONDS * 1000);
        bar.style.transform = `scaleX(${Math.min(progress, 1)})`;
        if (progress >= 1) {
          advance();
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, running, advance]);

  const select = (index: number, focus = false) => {
    setAutoAdvance(false);
    setActive(index);
    if (focus) tabRefs.current[index]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const last = STEPS.length - 1;
    let next: number | null = null;
    if (event.key === "ArrowRight") next = active === last ? 0 : active + 1;
    else if (event.key === "ArrowLeft") next = active === 0 ? last : active - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    if (next === null) return;
    event.preventDefault();
    select(next, true);
  };

  const showProgress = autoAdvance && !reducedMotion;

  return (
    <div ref={rootRef}>
      <div
        role="tablist"
        aria-label="Product tour"
        className="mx-auto grid max-w-4xl grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {STEPS.map((tourStep, index) => {
          const selected = index === active;
          const Icon = tourStep.icon;
          return (
            <button
              key={tourStep.slot}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              id={tabId(index)}
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(index)}
              onKeyDown={onKeyDown}
              className={cn(
                "relative flex items-center gap-3 overflow-hidden rounded-lg border px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 motion-reduce:transition-none",
                selected
                  ? "border-blue-200 bg-white shadow-sm"
                  : "border-transparent text-slate-500 hover:bg-white/70 hover:text-slate-900",
              )}
            >
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
                  selected ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-500",
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className={cn("block text-sm font-semibold", selected ? "text-slate-900" : undefined)}>
                  {tourStep.label}
                </span>
                <span className="hidden truncate text-xs text-slate-500 sm:block">{tourStep.hint}</span>
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "absolute inset-x-0 bottom-0 h-0.5 bg-slate-200",
                  !(selected && showProgress) && "invisible",
                )}
              >
                <span
                  ref={(el) => {
                    progressRefs.current[index] = el;
                  }}
                  className="block h-full origin-left bg-blue-700"
                  style={{ transform: "scaleX(0)" }}
                />
              </span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={panelId} aria-labelledby={tabId(active)} tabIndex={0} className="mt-6 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-4">
        <BrowserFrame path={media.path}>
          <FeatureMedia
            key={step.slot}
            {...media}
            priority={active === 0}
            play={inView}
            loop={!autoAdvance}
            onEnded={onEnded}
            onVideoElement={onVideoElement}
            sizes="(min-width: 1152px) 1100px, 100vw"
          />
        </BrowserFrame>
      </div>
    </div>
  );
}
