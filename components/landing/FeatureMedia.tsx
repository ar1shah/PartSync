"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { releasePlayback, requestPlayback, type Player } from "./playback";
import { useReducedMotion } from "./useReducedMotion";

export interface FeatureMediaProps {
  webm?: string;
  mp4?: string;
  poster: string;
  alt: string;
  /** Above-the-fold media: eager poster, video mounted at once with preload="metadata". */
  priority?: boolean;
  /**
   * Whether the clip should be playing now (its frame is in view). Playback
   * still goes through the page-wide coordinator, so only one clip plays.
   */
  play?: boolean;
  /** Loop the clip. Defaults to true. */
  loop?: boolean;
  /** Fired when a non-looping clip reaches its end. */
  onEnded?: () => void;
  /** Receives the <video> element (or null) as it mounts and unmounts. */
  onVideoElement?: (video: HTMLVideoElement | null) => void;
  /** next/image sizes hint for the poster. */
  sizes?: string;
  className?: string;
}

/**
 * A product visual that fills its (fixed aspect-ratio) parent. Renders the
 * poster image always; when video sources exist and motion is allowed, a muted
 * clip is layered on top. The clip is mounted once the frame nears the
 * viewport (preload="none", so nothing downloads until it plays) and is only
 * played while `play` is true and the coordinator gives it the turn.
 */
export function FeatureMedia({
  webm,
  mp4,
  poster,
  alt,
  priority = false,
  play = false,
  loop = true,
  onEnded,
  onVideoElement,
  sizes = "(min-width: 1024px) 720px, 100vw",
  className,
}: FeatureMediaProps) {
  const reducedMotion = useReducedMotion();
  const hasVideo = Boolean(webm || mp4);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [mountVideo, setMountVideo] = useState(false);

  const wantsVideo = hasVideo && !reducedMotion;

  // Mount the clip once the frame is near the viewport.
  useEffect(() => {
    if (!wantsVideo || priority) return;
    const el = wrapperRef.current;
    if (!el) return;
    const near = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setNearViewport(true);
          near.disconnect();
        }
      },
      { rootMargin: "300px 0px" },
    );
    near.observe(el);
    return () => near.disconnect();
  }, [wantsVideo, priority]);

  // Once a clip has been asked for, keep it mounted so it doesn't reload
  // (state adjusted during render, not in an effect).
  if (!mountVideo && wantsVideo && (priority || nearViewport || play)) {
    setMountVideo(true);
  }

  const setVideo = useCallback(
    (el: HTMLVideoElement | null) => {
      videoRef.current = el;
      onVideoElement?.(el);
    },
    [onVideoElement],
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!play || reducedMotion) {
      video.pause();
      return;
    }
    const player: Player = {
      play: () => {
        video.play().catch(() => {
          // Autoplay can be refused (e.g. data saver); the poster stays visible.
        });
      },
      pause: () => video.pause(),
    };
    requestPlayback(player);
    return () => releasePlayback(player);
  }, [play, reducedMotion, mountVideo]);

  const showVideo = wantsVideo && mountVideo;

  return (
    <div ref={wrapperRef} className={cn("absolute inset-0 overflow-hidden bg-slate-50", className)}>
      <Image
        src={poster}
        alt={showVideo ? "" : alt}
        aria-hidden={showVideo ? true : undefined}
        fill
        sizes={sizes}
        priority={priority}
        className="object-cover object-left-top"
      />
      {showVideo && (
        <video
          ref={setVideo}
          className="absolute inset-0 h-full w-full object-cover object-left-top"
          muted
          loop={loop}
          playsInline
          preload={priority ? "metadata" : "none"}
          poster={poster}
          aria-label={alt}
          onEnded={onEnded}
        >
          {webm && <source src={webm} type="video/webm" />}
          {mp4 && <source src={mp4} type="video/mp4" />}
        </video>
      )}
    </div>
  );
}
