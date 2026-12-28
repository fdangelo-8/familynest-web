import { buildWeekNest } from "../fixtures/calendario-computer";

// «Scuola» band of the Day on the computer (#1104): the week of §8 with the
// school timetable of the two children, Monday–Friday 8:30–16:30. A Nest of
// its own: the shared `week` stays without school for the other references.

export async function buildSchoolNest() {
  const built = await buildWeekNest();
  const { nest } = built;
  const { admin } = nest.users.Marco!;
  const rows = ["Sofia", "Tommaso"].map((name) => ({
    household_id: nest.householdId,
    member_id: nest.members[name]!,
    school_starts_at: "08:30",
    school_ends_at: "16:30",
    school_days: [1, 2, 3, 4, 5],
  }));
  const { error } = await admin.from("child_profiles").insert(rows);
  if (error) {
    await built.cleanup();
    throw new Error("Orario di scuola di prova non scritto");
  }
  return built;
}
