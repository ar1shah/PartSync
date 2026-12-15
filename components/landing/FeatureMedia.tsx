"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useReducedMotion } from "./useReducedMotion";

export interface FeatureMediaProps {
  webm?: string;
  mp4?: string;
  poster: string;
  alt: string;
  /** Above-the-fold media: eager poster, video preload="metadata". */
  priority?: boolean;
  /**
   * When false the clip is paused and not loaded yet (e.g. a stacked frame
   * that isn't the active feature). Defaults to true.
   */
  active?: boolean;
  /** next/image sizes hint for the poster. */
  sizes?: string;
  className?: string;
}

/**
 * A product visual that fills its (fixed aspect-ratio) parent. Renders the
 * poster image always; when video sources exist and motion is allowed, a
 * looping muted clip is layered on top, loaded and played only once the frame
 * is near the viewport.
 */
export function FeatureMedia({
  webm,
  mp4,
  poster,
  alt,
  priority = false,
  active = true,
  sizes = "(min-width: 1024px) 720px, 100vw",
  className,
}: FeatureMediaProps) {
  const reducedMotion = useReducedMotion();
  const hasVideo = Boolean(webm || mp4);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [inViewport, setInViewport] = useState(false);
  const [mountVideo, setMountVideo] = useState(false);

  const wantsVideo = hasVideo && !reducedMotion;

  // Track whether the frame is near (load) and in (play) the viewport.
  useEffect(() => {
    if (!wantsVideo) return;
    const el = wrapperRef.current;
    if (!el) return;
    const near = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setNearViewport(true);
      },
      { rootMargin: "300px 0px" },
    );
    const visible = new IntersectionObserver(([entry]) => setInViewport(Boolean(entry?.isIntersecting)), {
      threshold: 0.15,
    });
    near.observe(el);
    visible.observe(el);
    return () => {
      near.disconnect();
      visible.disconnect();
    };
  }, [wantsVideo]);

  // Once a clip has been asked for, keep it mounted so it doesn't reload
  // (state adjusted during render, not in an effect).
  if (!mountVideo && wantsVideo && active && (priority || nearViewport)) {
    setMountVideo(true);
  }

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (active && inViewport && !reducedMotion) {
      video.play().catch(() => {
        // Autoplay can be refused (e.g. data saver); the poster stays visible.
      });
    } else {
      video.pause();
    }
  }, [active, inViewport, reducedMotion, mountVideo]);

  return (
    <div ref={wrapperRef} className={cn("absolute inset-0 overflow-hidden bg-slate-50", className)}>
      <Image
        src={poster}
        alt={wantsVideo && mountVideo ? "" : alt}
        aria-hidden={wantsVideo && mountVideo ? true : undefined}
        fill
        sizes={sizes}
        priority={priority}
        className="object-cover object-left-top"
      />
      {wantsVideo && mountVideo && (
        <video
          ref={videoRef}
          className="absolute inset-0 h-full w-full object-cover object-left-top"
          autoPlay
          muted
          loop
          playsInline
          preload={priority ? "metadata" : "none"}
          poster={poster}
          aria-label={alt}
        >
          {webm && <source src={webm} type="video/webm" />}
          {mp4 && <source src={mp4} type="video/mp4" />}
        </video>
      )}
    </div>
  );
}
