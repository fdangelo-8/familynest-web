import { useLens } from "@/components/ui/Lens/Lens";
import { useShellLayout } from "@/lib/breakpoints";
import type { Lens } from "@/lib/lens";

/**
 * The lens Giorno and Mese follow (A4, #537, decision of 30/11). On the phone
 * (shape of the phone: under 900 px or lower than 600 px) the header of the
 * calendar has no lens, and until A5 and A6 bring their own control there is
 * nothing to change it: the two pages show the whole Nest, whatever lens is
 * kept. From 900 px nothing changes: the lens of the sidebar rules, and the
 * value saved in the profile is never touched. The first render, on the
 * server, is the phone one.
 */
export function useCalendarLens(): Lens {
  const [lens] = useLens();
  const layout = useShellLayout();
  return layout === "telefono" ? "nest" : lens;
}
