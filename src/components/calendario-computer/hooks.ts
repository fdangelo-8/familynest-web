"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { useEventPanelAddress } from "@/components/impegni/useEventPanelAddress";
import { isTypingTarget } from "@/components/ui/AppFrame/Shortcuts";
import {
  getShortcutsEnabled,
  getServerShortcutsEnabled,
  subscribeShortcutsEnabled,
} from "@/lib/shortcuts-enabled";
import type { CalItem, Openable } from "./model";

export type PanelAddress = ReturnType<typeof useEventPanelAddress>;

/** Width transitions around the content, such as the sidebar turning to icons. */
function widthTransitionsAround(content: Element): Animation[] {
  return document.getAnimations().filter((animation) => {
    if (!(animation instanceof CSSTransition)) return false;
    const target = (animation.effect as KeyframeEffect | null)?.target;
    return (
      animation.transitionProperty === "width" &&
      !!target &&
      !content.contains(target)
    );
  });
}

/**
 * Width of the content, in rem: it shrinks with the panel and when the text is
 * bigger. Null until measured. `ref` goes on `main`. While the sidebar is still
 * changing width the last value stays: halfway through, the content is narrower
 * than it will be and the list of the phone would show for a moment.
 */
export function useContentRem() {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [rem, setRem] = useState<number | null>(null);
  useEffect(() => {
    if (!node) return;
    let live = true;
    const measure = () => {
      if (!live) return;
      const moving = widthTransitionsAround(node);
      if (moving.length > 0) {
        // A cancelled transition rejects: measure again in both cases.
        void Promise.allSettled(moving.map((one) => one.finished)).then(
          measure,
        );
        return;
      }
      const style = getComputedStyle(node);
      const width =
        node.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight);
      const root = parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      );
      setRem(width / root);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      live = false;
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [node]);
  return [setNode, rem] as const;
}

export type BlockProps = {
  href: string;
  onClick: (event: MouseEvent<HTMLElement>) => void;
  "aria-current": "true" | undefined;
  "data-blocco": string;
};

/**
 * The blocks and the panel: which block has the ring, what a click does and
 * where the focus goes back to. `ordered` are the openable items in the order
 * of the content (Tab).
 */
export function useBlocks(address: PanelAddress, ordered: readonly CalItem[]) {
  const [clicked, setClicked] = useState<string | null>(null);
  const target = address.target;
  const matches = (item: CalItem) =>
    target !== null &&
    item.open !== null &&
    item.open.id === target.id &&
    item.open.day === target.day;
  const ring =
    ordered.find((item) => item.key === clicked && matches(item))?.key ??
    ordered.find(matches)?.key ??
    null;

  // Read when the panel closes, after the ring is gone.
  const ringRef = useRef<string | null>(null);
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    if (ring !== null) ringRef.current = ring;
  }, [ring]);

  const returnFocus = useCallback((): HTMLElement | null => {
    const selector = focusNext.current;
    focusNext.current = null;
    if (selector) return document.querySelector<HTMLElement>(selector);
    const block = ringRef.current
      ? document.querySelector<HTMLElement>(
          `[data-blocco="${CSS.escape(ringRef.current)}"]`,
        )
      : null;
    return block ?? document.getElementById("contenuto");
  }, []);

  const props = (item: CalItem & { open: Openable }): BlockProps => ({
    href: address.href(item.open.id, item.open.day),
    onClick: (event) => {
      if (
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      event.preventDefault();
      setClicked(item.key);
      ringRef.current = item.key;
      address.open(item.open.id, item.open.day);
    },
    "aria-current": ring === item.key ? "true" : undefined,
    "data-blocco": item.key,
  });

  /** The next closing of the panel gives the focus to this element instead. */
  const focusAfterClose = useCallback((selector: string) => {
    focusNext.current = selector;
  }, []);

  return { props, returnFocus, focusAfterClose };
}

export type BlockPropsOf = ReturnType<typeof useBlocks>["props"];

/** True while «Scorciatoie a una lettera» is on. */
export function useLetterShortcuts(): boolean {
  const [enabled, setEnabled] = useState(getServerShortcutsEnabled);
  useEffect(() => {
    const update = () => setEnabled(getShortcutsEnabled());
    update();
    return subscribeShortcutsEnabled(update);
  }, []);
  return enabled;
}

export type ViewKeys = {
  previous: () => void;
  next: () => void;
  today: () => void;
  day: () => void;
  week: () => void;
  month: () => void;
};

/**
 * ← → change period; T, 1, 2, 3 (off with the letter shortcuts) today and the
 * three views. Never from a field, a menu, the view selector or a window.
 */
export function useViewKeys(keys: ViewKeys, letterToday: string) {
  const letters = useLetterShortcuts();
  const ref = useRef(keys);
  useEffect(() => {
    ref.current = keys;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return;
      }
      if (isTypingTarget(event.target)) return;
      if (
        event.target instanceof Element &&
        event.target.closest('[role="menu"],.selettore--vista')
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"],[role="alertdialog"]')) {
        return;
      }
      const key = event.key;
      let run: (() => void) | null = null;
      if (key === "ArrowLeft") run = ref.current.previous;
      else if (key === "ArrowRight") run = ref.current.next;
      else if (letters && key.toUpperCase() === letterToday) {
        run = ref.current.today;
      } else if (letters && key === "1") run = ref.current.day;
      else if (letters && key === "2") run = ref.current.week;
      else if (letters && key === "3") run = ref.current.month;
      if (!run) return;
      event.preventDefault();
      run();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [letters, letterToday]);
  return letters;
}
