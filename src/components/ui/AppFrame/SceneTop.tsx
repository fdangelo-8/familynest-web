"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useAnnounceScene } from "./scene-presence";

/**
 * The scene at the top of a page of the installed app on the phone (A1c,
 * #1007): it fills the width and goes up at half the speed of the content
 * (WAAPI: an animation with no duration holds the shift, and each scroll
 * writes its frames; it is always finished, so nothing waits for it). With
 * reduced motion it scrolls like the content.
 * Decorative: the picture has no text and nothing that takes the focus.
 */
export function SceneTop({ children }: { children: ReactNode }) {
  const picture = useRef<HTMLDivElement | null>(null);
  useAnnounceScene();

  useEffect(() => {
    const element = picture.current;
    if (!element) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let animation: Animation | null = null;
    const update = () => {
      // Once twice its height has gone by, the picture is out of sight.
      const scrolled = Math.min(
        Math.max(window.scrollY, 0),
        element.offsetHeight * 2,
      );
      // At the top there is no animation at all.
      if (reduced.matches || scrolled === 0) {
        animation?.cancel();
        animation = null;
        return;
      }
      const shift = `translateY(${scrolled / 2}px)`;
      const frames = [{ transform: shift }, { transform: shift }];
      if (animation?.effect instanceof KeyframeEffect) {
        animation.effect.setKeyframes(frames);
      } else {
        animation = element.animate(frames, { duration: 0, fill: "both" });
      }
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    reduced.addEventListener("change", update);
    return () => {
      window.removeEventListener("scroll", update);
      reduced.removeEventListener("change", update);
      animation?.cancel();
    };
  }, []);

  return (
    <div className="cima-scena" aria-hidden="true">
      <div className="cima-scena__quadro" ref={picture}>
        {children}
      </div>
    </div>
  );
}
