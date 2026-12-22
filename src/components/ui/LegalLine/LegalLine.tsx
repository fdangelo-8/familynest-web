import Link from "next/link";
import { it } from "@/lib/i18n/messages/it";
import { cx } from "../cx";

/**
 * Neutral legal line of the access pages (A20 #888, legal N1): it tells where
 * the rules and the privacy notice are, and does not say that continuing means
 * accepting. The real acceptance is the tick of the consents. The two links go
 * to `/termini` and `/privacy` in the same window, in 600 and underlined (the
 * «in line» exception for the touch area). Centred on the phone, on the left
 * on the computer (`align`).
 */
export function LegalLine({
  align = "center",
  className,
  "data-testid": testId,
}: {
  align?: "center" | "start";
  className?: string;
  "data-testid"?: string;
}) {
  const t = it.accesso;
  return (
    <p
      className={cx(
        "riga-legale",
        align === "start" && "riga-legale--inizio",
        className,
      )}
      data-testid={testId}
    >
      {t.legalRules}
      <Link className="riga-legale__link" href="/termini">
        {t.legalTerms}
      </Link>
      . {t.legalData}
      <Link className="riga-legale__link" href="/privacy">
        {t.legalPrivacy}
      </Link>
      .
    </p>
  );
}
