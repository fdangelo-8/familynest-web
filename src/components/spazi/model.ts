import type { IconName } from "@/components/ui/Icon/icon-paths";
import { plural } from "@/lib/i18n";
import { joinNames } from "@/lib/spaces";
import { it } from "./messages/it";

/** The nine spaces of the catalogue, in the fixed order of the design. */
export type SpaceId = keyof typeof it.names;

type CatalogEntry = {
  id: SpaceId;
  /**
   * Address of the page of the space. The space is seen only when this
   * address is a route that exists (`hasAppRoute`): the issue that builds
   * the page adds the route and the space appears by itself.
   */
  href: string;
  icon: IconName;
  /** Seen only if the Nest has at least one member of this kind */
  needs?: "pet" | "child";
};

/*
 * Icons of Ricette, Liste da riusare, Compleanni and Documenti are stand-ins:
 * the design wants chef-hat, clipboard-check, cake and folder, which are not
 * in the sprite yet (shared request on #549). No space is seen until its page
 * exists, so no stand-in reaches a person.
 */
export const SPACE_CATALOG: readonly CatalogEntry[] = [
  { id: "pets", href: "/animali", icon: "paw-print", needs: "pet" },
  { id: "recipes", href: "/ricette", icon: "book-open" },
  { id: "meals", href: "/pasti", icon: "utensils" },
  { id: "lists", href: "/liste-da-riusare", icon: "square-check" },
  { id: "birthdays", href: "/compleanni", icon: "calendar" },
  {
    id: "wishlists",
    href: "/liste-dei-desideri",
    icon: "gift",
    needs: "child",
  },
  { id: "documents", href: "/documenti", icon: "file-clock" },
  { id: "contacts", href: "/contatti", icon: "phone" },
  { id: "places", href: "/luoghi", icon: "map-pin" },
];

/** How many spaces are tiles; the others are rows. */
export const TILE_COUNT = 4;

export type ChildIdeas = { name: string; ideas: number };

/** What the page read. `ok: false`: any of the reads failed (never a part). */
export type SpacesRead =
  | { ok: true; pets: readonly string[]; children: readonly ChildIdeas[] }
  | { ok: false };

export type SpacesInput = {
  /** Addresses of the spaces whose page exists */
  routes: readonly string[];
  read: SpacesRead;
};

export type SpaceItem = {
  id: SpaceId;
  href: string;
  icon: IconName;
  name: string;
  /** The line under the name; `null`: none */
  line: string | null;
};

export type SpacesView = {
  /** `none`: no space is seen; `error`: the read failed */
  state: "ready" | "none" | "error";
  tiles: SpaceItem[];
  rows: SpaceItem[];
  /** The sentence at the top: only with at least one space */
  intro: boolean;
  /** The sentence under the rows (no children, no pets); `null`: none */
  note: string | null;
  /** The warning «Non riusciamo ad aggiornare gli Spazi.» with «Riprova» */
  failed: boolean;
};

/** «Sofia: 5 idee · Tommaso: 3 idee»; children without ideas are left out. */
function ideasLine(children: readonly ChildIdeas[]): string | null {
  const parts = children
    .filter((child) => child.ideas > 0)
    .map((child) => plural(it.ideas, child.ideas, { name: child.name }));
  return parts.length > 0 ? parts.join(it.ideasSeparator) : null;
}

function lineOf(id: SpaceId, read: SpacesRead): string | null {
  if (!read.ok) return null;
  if (id === "pets") {
    return read.pets.length > 0 ? joinNames(read.pets) : null;
  }
  if (id === "wishlists") return ideasLine(read.children);
  // The other spaces get their line from the issue that builds them.
  return null;
}

/**
 * Pure function: what Spazi shows. The visible spaces are those whose page
 * exists and, for Animali and Liste dei desideri, that the Nest needs. The
 * first four are tiles, the rest rows. With a failed read every space with a
 * route is a row without a line, whatever the Nest holds.
 */
export function buildSpacesView({ routes, read }: SpacesInput): SpacesView {
  const withRoute = SPACE_CATALOG.filter((entry) =>
    routes.includes(entry.href),
  );
  const item = (entry: CatalogEntry, line: string | null): SpaceItem => ({
    id: entry.id,
    href: entry.href,
    icon: entry.icon,
    name: it.names[entry.id],
    line,
  });

  if (!read.ok) {
    return {
      state: withRoute.length > 0 ? "error" : "none",
      tiles: [],
      rows: withRoute.map((entry) => item(entry, null)),
      intro: false,
      note: null,
      failed: true,
    };
  }

  const visible = withRoute.filter((entry) => {
    if (entry.needs === "pet") return read.pets.length > 0;
    if (entry.needs === "child") return read.children.length > 0;
    return true;
  });
  const items = visible.map((entry) => item(entry, lineOf(entry.id, read)));

  const notes: string[] = [];
  if (
    read.children.length === 0 &&
    withRoute.some((entry) => entry.needs === "child")
  ) {
    notes.push(it.noChildren);
  }
  if (
    read.pets.length === 0 &&
    withRoute.some((entry) => entry.needs === "pet")
  ) {
    notes.push(it.noPets);
  }

  return {
    state: items.length > 0 ? "ready" : "none",
    tiles: items.slice(0, TILE_COUNT),
    rows: items.slice(TILE_COUNT),
    intro: items.length > 0,
    note: items.length > 0 && notes.length > 0 ? notes.join(" ") : null,
    failed: false,
  };
}
