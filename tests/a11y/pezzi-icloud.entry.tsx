import { createRoot } from "react-dom/client";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { ConnectList, ConnectRow } from "@/components/ui/ConnectRow/ConnectRow";
import { TextField } from "@/components/ui/Field/Field";
import type { IconName } from "@/components/ui/Icon/Icon";
import { List, ListRow } from "@/components/ui/List/List";
import { PasswordField } from "@/components/ui/PasswordField/PasswordField";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { brandText, messages } from "@/lib/brand";

// Harness of the shared pieces of iCloud (#1228), composed as in the graphic
// specification of #36 (§1 and §2), before any page uses them. It runs in the
// browser only: see ./pezzi-icloud.spec.ts.

const texts = messages.calendariCollegati.icloud;
const app = (text: string) => brandText(text);
const noop = () => {};

type Rows = ReadonlyArray<[IconName, string, string]>;

const before: Rows = [
  ["eye", texts.beforeReadTitle, texts.beforeReadText],
  ["eye-off", texts.beforeNotReadTitle, texts.beforeNotReadText],
  ["lock", texts.beforePasswordTitle, texts.beforePasswordText],
  ["link", texts.beforeUnlinkTitle, texts.beforeUnlinkText],
];
const steps: Rows = [
  ["external-link", texts.stepOpenTitle, texts.stepOpenText],
  ["key-round", texts.stepCreateTitle, app(texts.stepCreateText)],
  ["copy", texts.stepCopyTitle, texts.stepCopyText],
];

function Explained({
  id,
  label,
  rows,
  ordered,
}: {
  id: string;
  label: string;
  rows: Rows;
  ordered?: boolean;
}) {
  return (
    <>
      <p className="titoletto-gruppo collegati__titoletto" id={id}>
        {label}
      </p>
      <List flush lines={false} ordered={ordered} aria-labelledby={id}>
        {rows.map(([icon, title, text]) => (
          <ListRow key={icon} icon={icon} title={title} text={text} />
        ))}
      </List>
    </>
  );
}

function SheetScenario({ error }: { error: boolean }) {
  return (
    <Sheet
      open
      tall
      titleSize="pagina"
      layout="finestra-media"
      title={texts.connect}
      onClose={noop}
      footer={
        <div className="collegati__piede">
          <Button type="submit" form="icloud-prova" full>
            {texts.connect}
          </Button>
        </div>
      }
    >
      <p className="collegati__frase">{app(texts.sheetText)}</p>
      <Explained id="icloud-prima" label={texts.beforeLabel} rows={before} />
      <Explained
        id="icloud-passi"
        label={texts.stepsLabel}
        rows={steps}
        ordered
      />
      <form
        id="icloud-prova"
        method="post"
        onSubmit={(e) => e.preventDefault()}
      >
        <TextField
          label={texts.emailLabel}
          help={texts.emailHelp}
          type="email"
          autoComplete="email"
          data-autofocus
        />
        <PasswordField
          label={texts.passwordLabel}
          value=""
          onChange={noop}
          autoComplete="off"
          aria-describedby="icloud-aiuto-password"
          error={error ? texts.passwordInvalid : undefined}
        />
        {error ? null : (
          <p className="campo__aiuto" id="icloud-aiuto-password">
            {texts.passwordHelp}
          </p>
        )}
        {error ? (
          <Alert variant="errore" icon="triangle-alert">
            {texts.refused}
          </Alert>
        ) : null}
      </form>
    </Sheet>
  );
}

function RowScenario() {
  return (
    <ConnectList>
      <ConnectRow
        service={texts.service}
        icon="icloud"
        line={texts.line}
        status="idle"
        onConnect={noop}
      />
    </ConnectList>
  );
}

declare global {
  interface Window {
    __icloud: (scenario: "foglio" | "errore" | "riga") => void;
  }
}

window.__icloud = (scenario) => {
  const host = document.createElement("div");
  // At the top: the row must be in the viewport however long the page is.
  document.body.prepend(host);
  createRoot(host).render(
    scenario === "riga" ? (
      <RowScenario />
    ) : (
      <SheetScenario error={scenario === "errore"} />
    ),
  );
};
