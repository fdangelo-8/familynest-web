import type { Metadata } from "next";
import { ForgotScreen } from "@/components/accesso/ForgotScreen";
import { redirectIfSignedIn } from "@/lib/auth/destination";
import { pageTitle } from "@/lib/brand";
import { it } from "@/lib/i18n/messages/it";

export const metadata: Metadata = {
  title: pageTitle(it.accessoA20.titleForgot),
};

export default async function PasswordDimenticataPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { motivo } = await searchParams;
  // Someone who is already signed in never sees the sign-in pages, except to
  // finish the step after a confirmation.
  await redirectIfSignedIn({ stayWithOpenStep: true });
  return <ForgotScreen linkNeeded={motivo === "link"} />;
}
