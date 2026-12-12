"use client";

import Link from "next/link";
import { useRef, type KeyboardEvent } from "react";
import { Icon, type IconName } from "@/components/ui/Icon/Icon";
import { Tag } from "@/components/ui/Tag/Tag";
import { useNewsState } from "@/components/ui/AppFrame/NewsState";
import { useFramePathname } from "@/components/ui/AppFrame/useFramePathname";
import { plural } from "@/lib/i18n";
import { it as texts } from "@/lib/i18n/messages/it";
import { it } from "./messages/it";

export type SettingsNavItem = {
  href: string;
  icon: IconName;
  title: string;
  /** The line under the title; none while it loads */
  line?: string;
  /** Alert label on the right of the text («2 nuove», B5 #564) */
  tag?: string;
  /** The entry of the news: its line and label come from the state of the news in the frame */
  news?: boolean;
};

/**
 * The list of the pages on a computer (`.elenco-impostazioni`): one stop of
 * Tab (the chosen entry, or the first), arrows up and down move the focus
 * without opening, Home and End go to the ends, Enter opens (`regole.md` §10).
 * The entry of the page is `aria-current="page"`; the pages below it
 * (`…/ricezione`) keep it with `"true"`.
 */
export function SettingsNav({
  items: given,
}: {
  items: readonly SettingsNavItem[];
}) {
  const news = useNewsState();
  const items = given.map((item) =>
    item.news && news && news.newCount > 0
      ? {
          ...item,
          line: news.headline,
          tag: plural(texts.news.tag, news.newCount),
        }
      : item,
  );
  const pathname = useFramePathname().replace(/\/$/, "");
  const refs = useRef<Array<HTMLAnchorElement | null>>([]);

  const current = (href: string): "page" | "true" | undefined => {
    if (pathname === href) return "page";
    return pathname.startsWith(`${href}/`) ? "true" : undefined;
  };
  const chosen = items.findIndex((item) => current(item.href) !== undefined);
  const stop = chosen >= 0 ? chosen : 0;

  const onKeyDown = (
    event: KeyboardEvent<HTMLAnchorElement>,
    index: number,
  ) => {
    const last = items.length - 1;
    let next: number | null = null;
    if (event.key === "ArrowDown") next = index === last ? 0 : index + 1;
    else if (event.key === "ArrowUp") next = index === 0 ? last : index - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    if (next === null) return;
    event.preventDefault();
    refs.current[next]?.focus();
  };

  return (
    <nav aria-label={it.navLabel}>
      <ul className="elenco-impostazioni">
        {items.map((item, index) => (
          <li key={item.href}>
            <Link
              href={item.href}
              ref={(node) => {
                refs.current[index] = node;
              }}
              className="elenco-impostazioni__voce"
              aria-current={current(item.href)}
              tabIndex={index === stop ? 0 : -1}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              <span className="elenco-impostazioni__icona">
                <Icon name={item.icon} />
              </span>
              <span className="elenco-impostazioni__testo">
                <span className="elenco-impostazioni__titolo">
                  {item.title}
                </span>
                {item.line ? (
                  <span className="elenco-impostazioni__sotto">
                    {item.line}
                  </span>
                ) : null}
              </span>
              {item.tag ? (
                <span className="elenco-impostazioni__etichetta">
                  <Tag variant="allerta">{item.tag}</Tag>
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
