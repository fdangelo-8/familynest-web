"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cx } from "../cx";

type ShellContextValue = {
  /**
   * The element of the grid where the panel is drawn (a portal target). A
   * getter on a ref, not state: a state set by the ref callback while the
   * page hydrates is an update during hydration of the frame.
   */
  getPanelSlot: () => HTMLElement | null;
  /** A panel is open: the sidebar is narrow whatever the window */
  panelOpen: boolean;
  /** The panel tells the shell it is open: the sidebar goes to icons */
  setPanelOpen: (open: boolean) => void;
};

const ShellContext = createContext<ShellContextValue | null>(null);

/** Null outside the frame (the gallery draws its own). */
export function useShell(): ShellContextValue | null {
  return useContext(ShellContext);
}

/**
 * The grid of the frame (`.guscio`): sidebar, area with bars and content, and
 * the slot of the panel. On the phone it is only a column. With a panel open
 * the sidebar goes to icons, whatever the window.
 */
export function Shell({
  sidebar,
  children,
}: {
  sidebar: ReactNode;
  children: ReactNode;
}) {
  const panelSlot = useRef<HTMLDivElement | null>(null);
  const getPanelSlot = useCallback(() => panelSlot.current, []);
  const [panelOpen, setPanelOpen] = useState(false);
  const setOpen = useCallback((open: boolean) => setPanelOpen(open), []);
  const value = useMemo(
    () => ({ getPanelSlot, panelOpen, setPanelOpen: setOpen }),
    [getPanelSlot, panelOpen, setOpen],
  );

  return (
    <ShellContext.Provider value={value}>
      <div className={cx("guscio", panelOpen && "guscio--pannello")}>
        {sidebar}
        <div className="guscio__area">{children}</div>
        <div className="guscio__pannello" ref={panelSlot} />
      </div>
    </ShellContext.Provider>
  );
}
