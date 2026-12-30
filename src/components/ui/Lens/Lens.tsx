"use client";

import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { cx } from "../cx";
import { Avatar } from "../Avatar/Avatar";
import { useNest } from "../AppFrame/NestProvider";
import {
  getLensSnapshot,
  getServerLensSnapshot,
  setLens,
  subscribeLens,
  type Lens as LensValue,
} from "@/lib/lens";

type LensState = [LensValue, (lens: LensValue) => void];

const LensControl = createContext<LensState | null>(null);

/**
 * Controlled mode (#1008): every switch inside takes the lens from here and
 * gives the choice back here. Nothing is kept: the app's lens does not change.
 * For the view drawn from the copy of the phone.
 */
export function ControlledLens({
  value,
  onChange,
  children,
}: {
  value: LensValue;
  onChange: (lens: LensValue) => void;
  children: ReactNode;
}) {
  return (
    <LensControl.Provider value={[value, onChange]}>
      {children}
    </LensControl.Provider>
  );
}

/**
 * Current lens, shared by the whole app. Until the person touches it in this
 * browser session it is the one chosen in the profile (also on the server).
 */
export function useLens(): [LensValue, (lens: LensValue) => void] {
  const control = useContext(LensControl);
  const { startLens } = useNest();
  const getSnapshot = useCallback(
    () => getLensSnapshot(startLens),
    [startLens],
  );
  const getServerSnapshot = useCallback(
    () => getServerLensSnapshot(startLens),
    [startLens],
  );
  const lens = useSyncExternalStore(
    subscribeLens,
    getSnapshot,
    getServerSnapshot,
  );
  return control ?? [lens, setLens];
}

/**
 * "Io / Nest" point-of-view switch (`.selettore.lente`).
 *
 * `variant="barra"` (`.lente--barra`) is the one of the shell (header of the
 * phone, collapsed bar, sidebar): only the words «Io | Nest», no dots of the
 * people and no outline. The pages keep the default one until A1 and A4 take
 * it out.
 */
export function Lens({
  className,
  variant,
}: {
  className?: string;
  variant?: "barra";
}) {
  const { members, me } = useNest();
  const [lens, changeLens] = useLens();
  const bar = variant === "barra";
  const firstThree = bar ? [] : members.slice(0, 3);

  return (
    <div
      className={cx("selettore", "lente", bar && "lente--barra", className)}
      role="group"
      aria-label="Punto di vista: solo tu o tutto il Nest"
    >
      <button
        type="button"
        className="selettore__voce"
        aria-pressed={lens === "io"}
        onClick={() => changeLens("io")}
      >
        {me && !bar ? (
          <span className="avatar-gruppo" role="img" aria-label={me.name}>
            <Avatar name={me.name} color={me.color} size="xs" nameShown />
          </span>
        ) : null}
        Io
      </button>
      <button
        type="button"
        className="selettore__voce"
        aria-pressed={lens === "nest"}
        onClick={() => changeLens("nest")}
      >
        {firstThree.length > 0 ? (
          <span
            className="avatar-gruppo"
            role="img"
            aria-label={firstThree
              .map((member) => member.name ?? "")
              .join(", ")}
          >
            {firstThree.map((member, index) => (
              <Avatar
                key={index}
                name={member.name ?? ""}
                color={member.color}
                size="xs"
                nameShown
              />
            ))}
          </span>
        ) : null}
        Nest
      </button>
    </div>
  );
}
