"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * The scene at the top of a page of the installed app on the phone (A1c,
 * #1007): it fills the width and goes up at half the speed of the content
 * (WAAPI: the animation is held and moved by the scroll, `translateY(100%)`
 * over twice its height). With reduced motion it scrolls like the content.
 * Decorative: the picture has no text and nothing that takes the focus.
 */
export function SceneTop({ children }: { children: ReactNode }) {
  const picture = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const element = picture.current;
    if (!element) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let animation: Animation | null = null;
    const update = () => {
      const distance = element.offsetHeight * 2;
      const scrolled = Math.min(Math.max(window.scrollY, 0), distance);
      // At the top there is no animation at all.
      if (reduced.matches || scrolled === 0) {
        animation?.cancel();
        animation = null;
        return;
      }
      if (!animation) {
        animation = element.animate(
          [{ transform: "translateY(0)" }, { transform: "translateY(100%)" }],
          { duration: distance, fill: "both" },
        );
        animation.pause();
      }
      animation.currentTime = scrolled;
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
