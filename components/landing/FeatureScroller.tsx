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

/**
 * Scroll-driven feature list. Desktop: features on the left, a sticky browser
 * frame on the right that crossfades to whichever feature is in the middle of
 * the viewport. Mobile: each feature stacks with its own frame inline.
 */
export function FeatureScroller({ features }: { features: LandingFeature[] }) {
  const [active, setActive] = useState(0);
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const items = itemRefs.current.filter((el): el is HTMLLIElement => el !== null);
    // A thin band across the middle of the viewport decides the active item.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.index);
          if (!Number.isNaN(index)) setActive(index);
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    items.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const activeMedia = LANDING_MEDIA[features[active]?.slot ?? features[0]!.slot];

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
      <ol className="space-y-16 lg:space-y-0">
        {features.map((feature, index) => {
          const media = LANDING_MEDIA[feature.slot];
          const isActive = index === active;
          return (
            <li
              key={feature.slot}
              ref={(el) => {
                itemRefs.current[index] = el;
              }}
              data-index={index}
              className="lg:flex lg:min-h-[min(70vh,560px)] lg:items-center"
            >
              <div
                className={cn(
                  "border-l-2 pl-5 lg:transition-colors lg:duration-300 motion-reduce:transition-none",
                  isActive ? "border-blue-700" : "border-slate-200 lg:border-transparent",
                )}
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                  <span className="mr-2 font-mono text-slate-400">{String(index + 1).padStart(2, "0")}</span>
                  {feature.eyebrow}
                </p>
                <h3
                  className={cn(
                    "mt-3 text-2xl font-semibold tracking-tight sm:text-3xl lg:transition-colors lg:duration-300 motion-reduce:transition-none",
                    isActive ? "text-slate-900" : "text-slate-900 lg:text-slate-500",
                  )}
                >
                  {feature.title}
                </h3>
                <p
                  className={cn(
                    "mt-3 max-w-md text-base leading-relaxed lg:transition-colors lg:duration-300 motion-reduce:transition-none",
                    isActive ? "text-slate-600" : "text-slate-600 lg:text-slate-500",
                  )}
                >
                  {feature.body}
                </p>
              </div>

              {/* Mobile / tablet: the visual sits right under its copy. */}
              <BrowserFrame path={media.path} className="mt-6 lg:hidden">
                <FeatureMedia {...media} sizes="(min-width: 640px) 90vw, 100vw" />
              </BrowserFrame>
            </li>
          );
        })}
      </ol>

      {/* Desktop: one sticky frame, every feature's media stacked inside it. */}
      <div className="hidden lg:block">
        <div className="sticky top-[max(6rem,calc(50vh-15rem))]">
          <BrowserFrame path={activeMedia.path}>
            {features.map((feature, index) => {
              const isActive = index === active;
              return (
                <div
                  key={feature.slot}
                  aria-hidden={!isActive}
                  className={cn(
                    "absolute inset-0 transition-opacity duration-500 ease-out motion-reduce:transition-none",
                    isActive ? "opacity-100" : "pointer-events-none opacity-0",
                  )}
                >
                  <FeatureMedia {...LANDING_MEDIA[feature.slot]} active={isActive} sizes="(min-width: 1280px) 700px, 58vw" />
                </div>
              );
            })}
          </BrowserFrame>
        </div>
      </div>
    </div>
  );
}
