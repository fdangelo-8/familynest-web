import type { ReactNode } from "react";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { WishlistError } from "@/components/lista-desideri/WishlistError";
import { WishlistLoading } from "@/components/lista-desideri/WishlistLoading";
import { WishlistPage } from "@/components/lista-desideri/WishlistPage";
import { requireNest, type NestFrameData } from "@/lib/nest-frame";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Checked = { status: "error" } | { status: "missing" } | { status: "ok" };

/**
 * Only checks that `id` is a child of the reader's Nest (RLS: another Nest, an
 * adult, a pet and a member that does not exist give the same answer).
 * Everything else is read in the browser, so the HTML carries nothing of the
 * child or of the list. The session is read, so the response is not cached.
 */
async function check(frame: NestFrameData, id: string): Promise<Checked> {
  if (frame.failed) return { status: "error" };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("household_members")
    .select("kind")
    .eq("id", id)
    .maybeSingle();
  if (error) return { status: "error" };
  if (!data || data.kind !== "child") return { status: "missing" };
  return { status: "ok" };
}

async function Guarded({
  params,
  children,
}: {
  params: Promise<{ id: string }>;
  children: ReactNode;
}) {
  // Session and Nest check before anything else (the layout is not a guard).
  const frame = await requireNest();
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const checked = await check(frame, id).catch((): Checked => ({
    status: "error",
  }));
  if (checked.status === "error") return <WishlistError />;
  if (checked.status === "missing") notFound();

  // The list and the idea are one client page: opening an idea only changes the
  // address, so the list stays where it is (the panel of a computer opens over
  // it, and on the phone the idea takes its place). The pages below are empty.
  return (
    <>
      <WishlistPage childId={id.toLowerCase()} />
      {children}
    </>
  );
}

export default function Layout({
  params,
  children,
}: {
  params: Promise<{ id: string }>;
  children: ReactNode;
}) {
  return (
    <Suspense fallback={<WishlistLoading />}>
      <Guarded params={params}>{children}</Guarded>
    </Suspense>
  );
}
