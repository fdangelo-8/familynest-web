import { buildNest } from "../fixtures/casa";
import {
  createEvent,
  day,
  MEMBERS,
  type CasaNest,
} from "../fixtures/calendario-computer";

// Conflicts on the computer (#1190): Thursday 10 June 2021 with the data of the
// designer's criteria (CA-1 … CA-4): two visible events of Marco, a short one
// that only touches, three «Occupato» of Laura and one visible event of hers.
// A Nest of its own: the shared `week` of the other references stays as it is.

async function seed(nest: CasaNest) {
  const add = (
    title: string,
    from: string,
    to: string,
    participants: string[],
    who = "Marco",
    visibility?: "busy",
  ) =>
    createEvent(nest, who, {
      title,
      day: day(10),
      from,
      to,
      participants,
      ...(visibility ? { visibility } : {}),
    });
  const busy = (title: string, from: string, to: string) =>
    add(title, from, to, ["Laura"], "Laura", "busy");

  await add("Telefonata", "16:50", "17:00", ["Marco"]);
  await add("Commercialista", "17:00", "18:30", ["Marco"]);
  await add("Porti Tommaso a calcio", "17:40", "19:00", ["Tommaso", "Marco"]);
  await busy("Privato uno", "15:00", "16:00");
  await busy("Privato due", "15:30", "16:30");
  await add("Porta Biscotto alla toelettatura", "17:30", "18:30", ["Laura"]);
  await busy("Privato tre", "18:00", "19:00");
}

export async function buildConflictNest() {
  const { nest, cleanup } = await buildNest("Casa Bianchi", MEMBERS);
  try {
    await seed(nest);
  } catch (error) {
    await cleanup();
    throw error;
  }
  return { nest, cleanup };
}
