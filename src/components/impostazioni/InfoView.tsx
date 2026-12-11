import { List, ListRow } from "@/components/ui/List/List";
import { t } from "@/lib/i18n";
import { it } from "./messages/it";

/** `/impostazioni/informazioni`: the notice, the terms and the version (§8). */
export function InfoView({ version }: { version: string }) {
  return (
    <>
      <h1 className="impostazioni__titolo">{it.about}</h1>
      <List flush className="impostazioni__alto">
        <ListRow
          href="/privacy"
          icon="shield-check"
          title={it.privacyNotice}
          arrow
        />
        <ListRow href="/termini" icon="file-text" title={it.terms} arrow />
      </List>
      <p className="impostazioni__nota">{t(it.version, { version })}</p>
    </>
  );
}
