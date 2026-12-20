"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { it } from "@/lib/i18n/messages/it";
import { Icon, type IconName } from "../Icon/Icon";
import { Button } from "../Button/Button";
import { IconButton } from "../IconButton/IconButton";
import { BarIconLink } from "./IconLinks";

/**
 * The icon button on the right of the mobile top bar of a detail page
 * («Modifica» in Dettaglio impegno, #19). The bar lives in the layout, the
 * page owns the action: the page renders `<BarAction />`, the bar shows it.
 */
type BarActionSpec = {
  icon: IconName;
  label: string;
  /** Visible and announced as inactive, does nothing (e.g. while loading) */
  inactive: boolean;
  /** Two-state button (e.g. a pin): `aria-pressed`. Undefined = plain button */
  pressed?: boolean;
  /** The button opens a dialog (`aria-haspopup`) */
  haspopup?: "dialog" | "menu" | true;
  /** With an address the action is a link, not a button (no `onClick`) */
  href?: string;
  /** `primary`: the button with text of the computer bar (#797), never in the phone header */
  variant: BarActionVariant;
  /** Visible text of the phone header action (C1, #862); the icon stays beside it */
  text?: string;
  /** `primary` only: the button answers to the key «N» (R3, #862) */
  shortcut: boolean;
};

/** `icon`: icon button of the detail bar. `primary`: small primary button with text, computer bar only. */
export type BarActionVariant = "icon" | "primary";

type BarActionContextValue = {
  action: BarActionSpec | null;
  setAction: (action: BarActionSpec | null) => void;
  /** Always calls the latest `onClick` of the page */
  press: () => void;
  setOnPress: (handler: (() => void) | null) => void;
  /** Line after the title of the computer bar (`BarSubtitle`) */
  subtitle: string | null;
  setSubtitle: (text: string | null) => void;
};

const BarActionContext = createContext<BarActionContextValue | null>(null);

export function BarActionProvider({ children }: { children: ReactNode }) {
  const [action, setAction] = useState<BarActionSpec | null>(null);
  const [subtitle, setSubtitle] = useState<string | null>(null);
  const handler = useRef<(() => void) | null>(null);
  const setOnPress = useCallback((next: (() => void) | null) => {
    handler.current = next;
  }, []);
  const press = useCallback(() => handler.current?.(), []);
  const value = useMemo(
    () => ({
      action,
      setAction,
      press,
      setOnPress,
      subtitle,
      setSubtitle,
    }),
    [action, press, setOnPress, subtitle],
  );
  return (
    <BarActionContext.Provider value={value}>
      {children}
    </BarActionContext.Provider>
  );
}

/**
 * Puts an icon button, or an icon link, on the right of the mobile top bar
 * while the component is mounted. Renders nothing itself. Only detail bars
 * show it.
 */
type BarActionProps = {
  icon: IconName;
  /** Accessible name, written as the action */
  label: string;
  /** The action opens a dialog: `aria-haspopup` */
  "aria-haspopup"?: "dialog" | "menu" | true;
  /**
   * `primary` (#797): a small primary button with the icon and the label as
   * text («Invita una persona»), in the actions of the computer bar. The phone
   * header never shows it: the page registers it only with the computer shape.
   * Default `icon`: the icon button of the phone detail header, as before.
   */
  variant?: BarActionVariant;
  /**
   * Visible text next to the icon in the phone header («Modifica», C1 #862):
   * icon 20 and underlined text instead of the icon button. `label` stays the
   * accessible name and must start with this text. Where the route asks for
   * `desktopAction`, the computer bar shows the same action as a small
   * secondary button with this text (R2, #862).
   */
  text?: string;
  /**
   * `variant="primary"`: the button takes the place of «Nuovo impegno» and
   * answers to the key «N» (R3, #862), with the letter drawn beside the text.
   */
  shortcut?: boolean;
} & (
  | {
      href?: undefined;
      inactive?: boolean;
      /** Two-state button: `aria-pressed`. The label changes with the state. */
      pressed?: boolean;
      onClick: () => void;
    }
  | {
      /** A link to another page: no `onClick`, never inactive or pressed */
      href: string;
      inactive?: undefined;
      pressed?: undefined;
      onClick?: undefined;
    }
);

export function BarAction({
  icon,
  label,
  inactive = false,
  pressed,
  href,
  onClick,
  variant = "icon",
  text,
  shortcut = false,
  "aria-haspopup": haspopup,
}: BarActionProps) {
  const context = useContext(BarActionContext);
  const setAction = context?.setAction;
  const setOnPress = context?.setOnPress;

  useEffect(() => {
    setOnPress?.(onClick ?? null);
  });

  useEffect(() => {
    setAction?.({
      icon,
      label,
      inactive,
      pressed,
      haspopup,
      href,
      variant,
      text,
      shortcut,
    });
    return () => setAction?.(null);
  }, [
    setAction,
    icon,
    label,
    inactive,
    pressed,
    haspopup,
    href,
    variant,
    text,
    shortcut,
  ]);

  useEffect(() => () => setOnPress?.(null), [setOnPress]);

  return null;
}

/**
 * Puts a line after the title of the computer bar while the component is
 * mounted (`p.barra-alto__sotto`, «Casa Bianchi · 4 persone, 2 animali»).
 * Renders nothing itself. The phone and the tablet in portrait never show
 * it. The page decides the text because it depends on the data; the bar
 * gives it the fixed `id` `BAR_SUBTITLE_ID`, so the hidden h1 of the page can
 * point to it with `aria-describedby`.
 */
export function BarSubtitle({ children }: { children: string }) {
  const setSubtitle = useContext(BarActionContext)?.setSubtitle;
  useEffect(() => {
    setSubtitle?.(children);
    return () => setSubtitle?.(null);
  }, [setSubtitle, children]);
  return null;
}

/** `id` of the line written by `BarSubtitle`. */
export const BAR_SUBTITLE_ID = "barra-alto-sotto";

/** The line registered by `BarSubtitle`, or `null`. Read by the computer bar. */
export function useBarSubtitle(): string | null {
  return useContext(BarActionContext)?.subtitle ?? null;
}

/**
 * The small primary button with text of the action registered with
 * `variant="primary"` (#797), written by the computer bar after «Cerca» and
 * the bell. Nothing for the other variants.
 */
export function BarPrimaryAction() {
  const context = useContext(BarActionContext);
  const action = context?.action ?? null;
  if (!context || !action || action.variant !== "primary") return null;
  if (action.shortcut) {
    // R3 (#862): in the place of «Nuovo impegno», with the key «N». Same
    // markup as that button; `data-azione-barra` carries the name that the
    // list of the shortcuts shows.
    const content = (
      <>
        <Icon name={action.icon} size="s" />
        {action.label}
        <kbd className="tasto tasto--accanto" aria-hidden="true">
          {it.shell.keyNew}
        </kbd>
      </>
    );
    const common = {
      className: "btn-primary btn--piccolo pulsante-barra",
      "aria-keyshortcuts": it.shell.keyNew,
      "aria-haspopup": action.haspopup,
      "aria-disabled": action.inactive || undefined,
      "data-azione-barra": action.label,
    };
    if (action.href !== undefined) {
      return (
        <Link
          href={action.href}
          {...common}
          onClick={
            action.inactive ? (event) => event.preventDefault() : undefined
          }
        >
          {content}
        </Link>
      );
    }
    return (
      <button
        type="button"
        {...common}
        onClick={action.inactive ? undefined : context.press}
      >
        {content}
      </button>
    );
  }
  return (
    <Button
      small
      icon={action.icon}
      className="pulsante-barra"
      aria-haspopup={action.haspopup}
      inactive={action.inactive}
      href={action.href}
      onClick={context.press}
    >
      {action.label}
    </Button>
  );
}

/**
 * The small secondary button of the action of the page (R2, #862), written by
 * the computer bar before «Cerca» from 1024 px, on the routes with
 * `desktopAction`: icon 16 and the text (`text`, or the label). The phone
 * header and the bar between 900 and 1023 px show the same action in
 * `BarActionSlot`. Nothing for the `primary` variant.
 */
export function BarSecondaryAction() {
  const context = useContext(BarActionContext);
  const action = context?.action ?? null;
  if (!context || !action || action.variant === "primary") return null;
  const visible = action.text ?? action.label;
  return (
    <Button
      variant="secondary"
      small
      icon={action.icon}
      className="pulsante-barra"
      aria-label={visible === action.label ? undefined : action.label}
      aria-haspopup={action.haspopup}
      pressed={action.pressed}
      inactive={action.inactive}
      href={action.href}
      onClick={context.press}
    >
      {visible}
    </Button>
  );
}

/** The button of the registered action, or the empty slot that keeps the bar centered. */
export function BarActionSlot() {
  const context = useContext(BarActionContext);
  const action = context?.action ?? null;
  // The primary button belongs to the computer bar (`BarPrimaryAction`): the
  // phone header keeps its empty slot.
  if (!context || !action || action.variant === "primary") {
    return <span className="barra__vuoto" aria-hidden="true" />;
  }
  if (action.text !== undefined) {
    // C1 (#862): icon and visible text, underlined, instead of the icon button
    const inner = (
      <>
        <Icon name={action.icon} />
        {action.text}
      </>
    );
    if (action.href !== undefined) {
      return (
        <Link
          href={action.href}
          className="testata__azione-scritta"
          aria-label={action.label}
        >
          {inner}
        </Link>
      );
    }
    return (
      <button
        type="button"
        className="testata__azione-scritta"
        aria-label={action.label}
        aria-disabled={action.inactive || undefined}
        aria-pressed={action.pressed}
        aria-haspopup={action.haspopup}
        onClick={action.inactive ? undefined : context.press}
      >
        {inner}
      </button>
    );
  }
  if (action.href !== undefined) {
    return (
      <BarIconLink href={action.href} icon={action.icon} label={action.label} />
    );
  }
  return (
    <IconButton
      icon={action.icon}
      aria-label={action.label}
      aria-disabled={action.inactive}
      pressed={action.pressed}
      aria-haspopup={action.haspopup}
      onClick={action.inactive ? undefined : context.press}
    />
  );
}
