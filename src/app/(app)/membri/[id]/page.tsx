import type { Metadata } from "next";
import { brandText, pageTitle } from "@/lib/brand";
import { notFound, redirect } from "next/navigation";
import { AdultView, type AdultViewProps } from "@/components/membri/AdultView";
import { MemberError } from "@/components/membri/MemberError";
import {
  MemberView,
  type MemberViewProps,
} from "@/components/membri/MemberView";
import { it } from "@/components/membri/messages/it";
import { MEMBER_COLORS } from "@/components/ui/Avatar/Avatar";
import type { ChoosableColor } from "@/components/ui/ColorChoice/ColorChoice";
import { SettingsMenu } from "@/components/ui/AppFrame/SettingsMenu";
import { formatMonthYear } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { providerName } from "@/lib/linked-calendars";
import { memberInitials } from "@/lib/member-initials";
import { requireNest, type NestFrameData } from "@/lib/nest-frame";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  // The name is not in the title: the title ends up in the history.
  title: pageTitle(brandText(it.browserTitle)),
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Not imported from ColorChoice ("use client"): on the server that would be a
// client reference, not an array.
const isChoosable = (color: string): boolean =>
  color !== "insieme" &&
  (MEMBER_COLORS as ReadonlyArray<string>).includes(color);

type Loaded =
  | { status: "error" }
  | { status: "missing" }
  | { status: "self" }
  | { status: "child" }
  | { status: "invited" }
  | { status: "adult"; props: AdultViewProps }
  | { status: "pet"; props: MemberViewProps };

/**
 * Reads the member and what the page shows of them. Another Nest, a missing
 * id and an invalid one answer the same. Only the columns the page uses are
 * read: never a mail, an account or a date of birth (the one of an animal
 * only for who organizes, to edit it).
 */
async function load(frame: NestFrameData, id: string): Promise<Loaded> {
  const supabase = await createClient();
  const { data: householdId, error: householdError } = await supabase.rpc(
    "current_household_id",
  );
  if (householdError || !householdId || !frame.me) return { status: "error" };
  const myColor = frame.me.color;

  const members = await supabase
    .from("household_members")
    .select(
      "id, kind, name, color, birth_date, user_id, is_admin, joined_at, created_at",
    )
    .eq("household_id", householdId);
  if (members.error) return { status: "error" };

  // Not found, or of another Nest (RLS): the same answer.
  const member = members.data.find((m) => m.id === id);
  if (!member) return { status: "missing" };
  if (member.color === myColor) return { status: "self" };
  if (member.kind === "child") return { status: "child" };

  const viewerIsAdmin = members.data.some(
    (m) => m.color === myColor && m.is_admin,
  );

  if (member.kind === "pet") {
    const taken: MemberViewProps["taken"] = viewerIsAdmin
      ? members.data
          .filter((m) => m.id !== id && isChoosable(m.color))
          .map((m) => ({ color: m.color as ChoosableColor, by: m.name }))
      : [];
    return {
      status: "pet",
      props: {
        id: member.id,
        name: member.name,
        color: member.color,
        canManage: viewerIsAdmin,
        birthDate: viewerIsAdmin ? member.birth_date : null,
        taken,
      },
    };
  }

  // An adult who has not entered yet has no page: the invitation is on «Il tuo Nest».
  if (member.user_id === null) return { status: "invited" };

  const calendars = await supabase.rpc("household_member_calendars");
  if (calendars.error) return { status: "error" };

  const initials = memberInitials(
    members.data.map((m) => ({
      id: m.id,
      householdId,
      name: m.name,
      createdAt: m.created_at,
    })),
  );
  const couple =
    members.data.length === 2 &&
    members.data.every((m) => m.kind === "adult" && m.user_id !== null);

  return {
    status: "adult",
    props: {
      id: member.id,
      name: member.name,
      color: member.color,
      initials: initials.get(member.id) ?? "",
      isAdmin: member.is_admin,
      viewerIsAdmin,
      couple,
      since: member.joined_at
        ? formatMonthYear(member.joined_at, { capitalized: false })
        : null,
      calendars: calendars.data
        .filter((c) => c.member_id === id)
        .map((c) =>
          t(c.visibility === "busy" ? it.calendarBusy : it.calendarTitle, {
            provider: providerName(c.provider) ?? "",
            name: c.calendar_name,
          }),
        ),
    },
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // Session and Nest check before anything else (the layout is not a guard).
  const frame = await requireNest();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  if (frame.failed) return <MemberError />;

  const loaded = await load(frame, id).catch((): Loaded => ({
    status: "error",
  }));
  if (loaded.status === "error") return <MemberError />;
  if (loaded.status === "missing") notFound();
  if (loaded.status === "self") redirect("/profilo");
  if (loaded.status === "invited") redirect("/nest");
  if (loaded.status === "child") redirect(`/figli/${id}`);
  if (loaded.status === "adult") return <AdultView {...loaded.props} />;

  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
      <div className="colonne colonne--menu">
        <SettingsMenu />
        <div className="colonna">
          <MemberView {...loaded.props} />
        </div>
      </div>
    </main>
  );
}
