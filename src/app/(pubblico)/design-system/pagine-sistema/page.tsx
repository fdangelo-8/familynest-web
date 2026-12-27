import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { SYSTEM_PAGE_EXAMPLES } from "./examples";

export const metadata: Metadata = {
  title: `Design system · Pagine di sistema · ${BRAND.full}`,
  robots: "noindex",
};

/**
 * Index of the system pages of the design system (SystemPage, #868): 404,
 * error, maintenance and expired link, each on its own address because a page
 * is a whole `main`. Not found in production, reads no data.
 */
export default function SystemPagesIndexPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="pagina">
      <h1 className="t-titolo-pagina">Pagine di sistema</h1>
      <ul>
        {SYSTEM_PAGE_EXAMPLES.map((example) => (
          <li key={example}>
            <Link
              className="btn-link"
              href={`/design-system/pagine-sistema/${example}`}
            >
              {example}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
