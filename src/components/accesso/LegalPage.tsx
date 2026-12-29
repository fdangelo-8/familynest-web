import type { ReactNode } from "react";
import Link from "next/link";
import { it as texts } from "@/components/legale/messages/it";
import { Alert } from "@/components/ui/Alert/Alert";
import { Icon } from "@/components/ui/Icon/Icon";
import { APPEARANCE_COOKIE } from "@/lib/appearance";
import { RECOVERY_COOKIE_NAME } from "@/lib/auth/recovery-cookie";
import { BRAND, brandRich, brandText } from "@/lib/brand";
import type { RichTags } from "@/lib/i18n";
import { INVITE_COOKIE_NAME } from "@/lib/invitations";
import styles from "./LegalPage.module.css";

type ListItem = string | { text: string; items: ListItems };
type ListItems = { readonly [key: string]: ListItem };
type Section = {
  readonly title: string;
  readonly [key: string]: string | ListItems;
};

/** Anchors of the privacy notice; `chi-regala` is linked by `/desideri`. */
const ANCHORS: Readonly<Record<string, string>> = {
  holder: "chi-titolare",
  gift: "chi-regala",
};

const PARAMS = {
  inviteCookie: INVITE_COOKIE_NAME,
  recoveryCookie: RECOVERY_COOKIE_NAME,
  appearanceCookie: APPEARANCE_COOKIE,
};

/** Every link opens in the same tab. */
function linkTo(href: string) {
  return function renderLink(children: ReactNode) {
    return href.startsWith("/") ? (
      <Link className="legale__link" href={href}>
        {children}
      </Link>
    ) : (
      <a className="legale__link" href={href}>
        {children}
      </a>
    );
  };
}

const TAGS: RichTags = {
  b: (children) => <strong>{children}</strong>,
  code: (children) => <code>{children}</code>,
  terms: linkTo("/termini"),
  privacy: linkTo("/privacy"),
  holder: linkTo("#chi-titolare"),
  garante: linkTo("https://www.garanteprivacy.it"),
  google: linkTo(
    "https://developers.google.com/terms/api-services-user-data-policy",
  ),
  apple: linkTo("https://account.apple.com"),
};

function text(message: string) {
  return brandRich(message, TAGS, PARAMS);
}

function List({ items }: { items: ListItems }) {
  return (
    <ul className={styles.list}>
      {Object.entries(items).map(([key, item]) => (
        <li key={key}>
          {typeof item === "string" ? (
            text(item)
          ) : (
            <>
              {text(item.text)}
              <List items={item.items} />
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/** One block of a section: the key says which element it is. */
function Block({ name, value }: { name: string; value: string | ListItems }) {
  if (typeof value !== "string") return <List items={value} />;
  if (name.startsWith("sub"))
    return <h3 className="t-corpo-forte">{text(value)}</h3>;
  return <p className="t-corpo">{text(value)}</p>;
}

/**
 * Text-only legal page (terms, privacy), without the app frame: all of it is
 * in the first HTML and needs no script.
 */
export function LegalPage({ kind }: { kind: "privacy" | "terms" }) {
  const page = texts[kind];
  const sections: ReadonlyArray<[string, Section]> = Object.entries(
    page.sections,
  );
  return (
    <main className="pagina pagina-desktop pagina-desktop--centrata">
      <div>
        <Link href="/accesso" className="btn-link btn-link--secondario">
          <Icon name="arrow-left" />
          <span className="btn__testo">{texts.backToAccess}</span>
        </Link>
      </div>
      <div className="intestazione">
        <p className="intestazione__sopra">{BRAND.full}</p>
        <h1 className="intestazione__titolo t-titolo-pagina">{page.title}</h1>
      </div>
      <div className={styles.document}>
        <p className="t-corpo t-secondario">{texts.updated}</p>
        <Alert variant="info" role="note" className={styles.notice}>
          {text(page.notice)}
        </Alert>
        <p className="t-corpo">{text(page.intro)}</p>
        {sections.map(([key, { title, ...blocks }]) => (
          <section key={key} className={styles.section}>
            <h2 id={ANCHORS[key]} className={styles.heading}>
              {brandText(title)}
            </h2>
            {Object.entries(blocks).map(([name, value]) => (
              <Block key={name} name={name} value={value} />
            ))}
          </section>
        ))}
      </div>
    </main>
  );
}
