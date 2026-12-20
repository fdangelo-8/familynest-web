import { expect, test, type Locator, type Page } from "@playwright/test";

// B3 shared pieces (#812, for #562): TodayNotice (`.riquadro-cima`), the list
// of who joins (`.lista-ingresso`) and the empty day of an empty home. They
// live in the gallery section #riquadri-benvenuto, shown with
// ?riquadri-benvenuto=1. The notice has no Esc key: the specification does not
// give one, so Esc must do nothing.

test.use({ locale: "it-IT", reducedMotion: "reduce" });

const URL = "/design-system?riquadri-benvenuto=1";

/** Waits until React has taken over the element: before that a click does nothing. */
async function waitHydrated(target: Locator) {
  await expect
    .poll(() =>
      target.evaluate((node) =>
        Object.keys(node).some((key) => key.startsWith("__reactFiber$")),
      ),
    )
    .toBe(true);
}

async function open(page: Page) {
  await page.goto(URL);
  await expect(page.locator("#riquadri-benvenuto")).toBeVisible();
  await waitHydrated(
    page
      .getByTestId("ds-notice-sei-in")
      .getByRole("button", { name: "Chiudi", exact: true }),
  );
}

test("#812: la X chiude il riquadro, quello che sta sotto sale e il fuoco va sul titolo", async ({
  page,
}) => {
  await open(page);
  const notice = page.getByTestId("ds-notice-sei-in");
  const below = page.getByTestId("ds-notice-sotto");
  const topBefore = (await below.boundingBox())?.y ?? 0;
  await notice.getByRole("button", { name: "Chiudi", exact: true }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByTestId("ds-notice-n")).toHaveText("Chiusi: 1");
  await expect(page.getByTestId("ds-notice-fuoco")).toBeFocused();
  await expect
    .poll(async () => (await below.boundingBox())?.y ?? 0)
    .toBeLessThan(topBefore);
});

test("#812: la X ha il nome «Chiudi» e descrive il titolo del suo riquadro", async ({
  page,
}) => {
  await open(page);
  const notice = page.getByTestId("ds-notice-in-casa");
  const close = notice.getByRole("button", { name: "Chiudi", exact: true });
  await expect(close).toBeEnabled();
  await expect(close).toHaveAccessibleDescription(
    "Laura è entrata in Casa Bianchi",
  );
  await expect(
    page.getByRole("region", { name: "Laura è entrata in Casa Bianchi" }),
  ).toBeVisible();
});

test("#812: chiusura non salvata, il riquadro torna al suo posto e il fuoco resta sul titolo", async ({
  page,
}) => {
  await open(page);
  const notice = page.getByTestId("ds-notice-in-casa");
  const close = notice.getByRole("button", { name: "Chiudi", exact: true });
  await close.click();
  await expect(
    page.getByTestId("ds-notice-errore").getByRole("alert"),
  ).toContainText(
    "Non riusciamo a salvare. Controlla la connessione e riprova.",
  );
  await expect(notice).toBeVisible();
  await expect(notice).not.toHaveClass(/riquadro-cima--uscita/);
  await expect(page.getByTestId("ds-notice-errore-fuoco")).toBeFocused();
  await expect(close).not.toBeFocused();
  await expect(close).toBeEnabled();
});

test("#812: con il salvataggio lento il riquadro è già fuori dal flusso e il fuoco sul titolo", async ({
  page,
}) => {
  await open(page);
  const notice = page.getByTestId("ds-notice-lento-riquadro");
  await notice.getByRole("button", { name: "Chiudi", exact: true }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByTestId("ds-notice-lento-fuoco")).toBeFocused();
  // Saving is still running
  await expect(page.getByTestId("ds-notice-salvati")).toHaveText("Salvati: 0");
  await expect(page.getByTestId("ds-notice-salvati")).toHaveText("Salvati: 1");
  await expect(notice).toHaveCount(0);
});

test.describe("secondo tentativo dopo una chiusura non salvata", () => {
  test.use({ reducedMotion: "no-preference" });

  test("#812: l'uscita dura di nuovo 200 ms", async ({ page }) => {
    await open(page);
    const notice = page.getByTestId("ds-notice-in-casa");
    const close = notice.getByRole("button", { name: "Chiudi", exact: true });
    // Time from the click to the moment the notice leaves the page
    const timeToLeave = () =>
      page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const element = document.querySelector(
              '[data-testid="ds-notice-in-casa"]',
            );
            const start = performance.now();
            const observer = new MutationObserver(() => {
              if (element && !element.isConnected) {
                observer.disconnect();
                resolve(performance.now() - start);
              }
            });
            observer.observe(document.body, { childList: true, subtree: true });
          }),
      );
    const first = timeToLeave();
    await close.click();
    expect(await first).toBeGreaterThanOrEqual(180);
    // The notice comes back (fade, no transition) and is closed again
    await expect(notice).toBeVisible();
    await expect(notice).toHaveClass(/riquadro-cima--ritorno/);
    const second = timeToLeave();
    await notice.getByRole("button", { name: "Chiudi", exact: true }).click();
    expect(await second).toBeGreaterThanOrEqual(180);
  });
});

test("#812: stato disattivato, X spenta e spiegata dall'avviso, il clic non fa niente", async ({
  page,
}) => {
  await open(page);
  const notice = page.getByTestId("ds-notice-disattivato");
  const close = notice.getByRole("button", { name: "Chiudi", exact: true });
  await expect(close).toBeDisabled();
  await expect(close).toHaveAccessibleDescription(
    /È ancora tutto da riempire.*Serve la connessione per chiudere il riquadro\./,
  );
  await expect
    .poll(() => close.evaluate((node) => getComputedStyle(node).opacity))
    .toBe("0.4");
  await close.click({ force: true });
  await expect(notice).toBeVisible();
});

test("#812: da tastiera la X prende il fuoco con l'anello e Invio chiude; Esc non fa niente", async ({
  page,
}) => {
  await open(page);
  const notice = page.getByTestId("ds-notice-sei-in");
  const close = notice.getByRole("button", { name: "Chiudi", exact: true });
  await close.focus();
  await page.keyboard.press("Escape");
  await expect(notice).toBeVisible();
  await expect(close).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(notice).toHaveCount(0);
  await expect(page.getByTestId("ds-notice-fuoco")).toBeFocused();
});

test("#812: «Guarda chi c'è» è un link, prima della X nell'ordine del fuoco", async ({
  page,
}) => {
  await open(page);
  const notice = page.getByTestId("ds-notice-in-casa");
  const link = notice.getByRole("link", {
    name: "Guarda chi c'è",
    exact: true,
  });
  await link.focus();
  await page.keyboard.press("Tab");
  const close = notice.getByRole("button", { name: "Chiudi", exact: true });
  await expect(close).toBeFocused();
  // Reached from the keyboard: the focus ring is drawn
  await expect(close).toHaveCSS("outline-style", "solid");
  await expect(close).toHaveCSS("outline-width", "2px");
});

test("#812: il riquadro è una regione con il titolo come nome e il fondo del riquadro", async ({
  page,
}) => {
  await open(page);
  const notice = page.getByTestId("ds-notice-sei-in");
  await expect(notice).toHaveAttribute("aria-labelledby", /.+/);
  const [background, radius, shadow, border] = await notice.evaluate((node) => {
    const style = getComputedStyle(node);
    return [
      style.backgroundColor,
      style.borderRadius,
      style.boxShadow,
      style.borderTopWidth,
    ];
  });
  expect(background).not.toBe("rgba(0, 0, 0, 0)");
  expect(radius).toBe("16px");
  expect(shadow).toBe("none");
  expect(border).toBe("0px");
});

test.describe("durata dell'uscita", () => {
  test.use({ reducedMotion: "no-preference" });

  test("#812: l'uscita dura 200 ms con il movimento normale", async ({
    page,
  }) => {
    await open(page);
    const notice = page.getByTestId("ds-notice-sei-in");
    await expect(notice).toHaveCSS("transition-duration", "0.2s, 0.2s");
  });
});

test("#812: con il movimento ridotto l'uscita è una dissolvenza di 150 ms", async ({
  page,
}) => {
  await open(page);
  const notice = page.getByTestId("ds-notice-sei-in");
  await expect(notice).toHaveCSS("transition-duration", "0.15s");
  await expect(notice).toHaveCSS("transition-property", "opacity");
});

test("#812: «Per cominciare», righe non fatte come link e riga fatta senza link", async ({
  page,
}) => {
  await open(page);
  const list = page.getByTestId("ds-lista-ingresso");
  await expect(
    list.getByRole("heading", { name: "Per cominciare", exact: true }),
  ).toBeVisible();
  await expect(list.getByRole("link")).toHaveCount(2);
  await expect(
    list.getByRole("link", { name: "Scegli quando avvisarti", exact: true }),
  ).toHaveAccessibleDescription("Decidi quando ricevere i promemoria");
  // The done row is not a link and says «fatto» to a screen reader
  await expect(list.getByRole("listitem").first()).toContainText(
    "Porta qui il tuo calendario, fatto",
  );
  await expect(list.locator(".lista-ingresso__passo--fatto a")).toHaveCount(0);
  // The circle is decoration, not a control
  await expect(
    list.locator(".lista-ingresso__tondo[aria-hidden='true']"),
  ).toHaveCount(3);
  await expect(list.locator(".lista-ingresso__tondo button")).toHaveCount(0);
  // Done: filled circle; not done: ring only
  const fatto = list.locator(
    ".lista-ingresso__passo--fatto .lista-ingresso__tondo",
  );
  const nonFatto = list
    .locator("a.lista-ingresso__passo .lista-ingresso__tondo")
    .first();
  const fill = await fatto.evaluate(
    (node) => getComputedStyle(node).backgroundColor,
  );
  const ring = await nonFatto.evaluate(
    (node) => getComputedStyle(node).backgroundColor,
  );
  expect(fill).not.toBe(ring);
});

test("#812: ogni riga non fatta di «Per cominciare» è alta almeno 44 px", async ({
  page,
}) => {
  await open(page);
  const rows = page
    .getByTestId("ds-lista-ingresso")
    .locator("a.lista-ingresso__passo");
  for (const row of await rows.all()) {
    expect((await row.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});

test("#812: con tre passi su tre la frase finale sta fuori dal riquadro", async ({
  page,
}) => {
  await open(page);
  const done = page.getByTestId("ds-lista-ingresso-fine");
  await expect(done.getByText("3 su 3", { exact: true })).toBeVisible();
  const fine = done.locator(".lista-ingresso__fine");
  await expect(fine).toHaveText(
    "Tutto pronto. Questo riquadro sparisce da solo domani.",
  );
  await expect(
    done.locator(".lista-ingresso .lista-ingresso__fine"),
  ).toHaveCount(0);
});

test("#853: il passo in attesa ha il cerchio tratteggiato e l'etichetta «Invito inviato» a destra", async ({
  page,
}) => {
  await open(page);
  const list = page.getByTestId("ds-lista-ingresso-attesa");
  const row = list.locator(".lista-ingresso__passo--attesa");
  const circle = row.locator(".lista-ingresso__tondo");
  const title = row.locator(".lista-ingresso__titolo");
  const label = row.locator(".lista-ingresso__etichetta");

  // Not a link, circle is decoration, label is plain text
  await expect(list.getByRole("link")).toHaveCount(0);
  await expect(circle).toHaveAttribute("aria-hidden", "true");
  await expect(label).toHaveText("Invito inviato");
  await expect(list.getByRole("listitem")).toContainText(
    "Porta qui il tuo calendario",
  );

  // Dashed hairline circle, same size as the other circles
  await expect(circle).toHaveCSS("border-top-style", "dashed");
  await expect(circle).toHaveCSS("border-top-width", "1px");
  const dashedColor = await circle.evaluate(
    (node) => getComputedStyle(node).borderTopColor,
  );
  const fieldLine = await circle.evaluate((node) => {
    const probe = document.createElement("span");
    probe.style.color = "var(--color-filo-campo)";
    node.appendChild(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  });
  expect(dashedColor).toBe(fieldLine);
  const box = await circle.boundingBox();
  expect(box?.width).toBe(24);
  expect(box?.height).toBe(24);

  // Title in normal weight and ink colour
  await expect(title).toHaveCSS("font-weight", "400");
  const ink = await title.evaluate((node) => {
    const probe = document.createElement("span");
    probe.style.color = "var(--color-inchiostro)";
    node.appendChild(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  });
  await expect(title).toHaveCSS("color", ink);

  // Three columns, the label is the last one and sits to the right of the title
  const columns = await row.evaluate(
    (node) => getComputedStyle(node).gridTemplateColumns.split(" ").length,
  );
  expect(columns).toBe(3);
  const titleBox = await title.boundingBox();
  const labelBox = await label.boundingBox();
  expect(labelBox?.x ?? 0).toBeGreaterThan(
    (titleBox?.x ?? 0) + (titleBox?.width ?? 0) - 1,
  );
  expect((await row.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
});

test("#853: l'etichetta è nel colore secondario, le altre righe restano a due colonne e piene", async ({
  page,
}) => {
  await open(page);
  const waiting = page.getByTestId("ds-lista-ingresso-attesa");
  const label = waiting.locator(".lista-ingresso__etichetta");
  await expect(label).toBeVisible();
  // The label is the Tag component (#853, decision after the visual test):
  // its look is the one of `.etichetta`, weight 600
  await expect(label).toHaveClass(/(^|\s)etichetta(\s|$)/);
  await expect(label).toHaveCSS("font-weight", "600");
  const secondary = await label.evaluate((node) => {
    const probe = document.createElement("span");
    probe.style.color = "var(--color-inchiostro-2)";
    node.appendChild(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  });
  await expect(label).toHaveCSS("color", secondary);

  // The label is plain text of the row: the row names it for a screen reader
  await expect(waiting.getByRole("listitem")).toContainText("Invito inviato");

  // The other rows of the starter list keep two columns and a solid ring
  const other = page
    .getByTestId("ds-lista-ingresso")
    .locator("a.lista-ingresso__passo")
    .first();
  const otherColumns = await other.evaluate(
    (node) => getComputedStyle(node).gridTemplateColumns.split(" ").length,
  );
  expect(otherColumns).toBe(2);
  await expect(other.locator(".lista-ingresso__tondo")).not.toHaveCSS(
    "border-top-style",
    "dashed",
  );
  await expect(
    page.getByTestId("ds-lista-ingresso").locator(".lista-ingresso__etichetta"),
  ).toHaveCount(0);
});

test("#853: in uno spazio stretto l'etichetta non fa uscire la riga dal riquadro", async ({
  page,
}) => {
  await open(page);
  const waiting = page.getByTestId("ds-lista-ingresso-attesa");
  const row = waiting.locator(".lista-ingresso__passo--attesa");
  const label = row.locator(".lista-ingresso__etichetta");
  await expect(label).toBeVisible();
  await waiting.evaluate((node) => {
    node.style.width = "240px";
  });
  await expect
    .poll(async () => {
      const rowBox = await row.boundingBox();
      const labelBox = await label.boundingBox();
      if (!rowBox || !labelBox) return false;
      return labelBox.x + labelBox.width <= rowBox.x + rowBox.width + 1;
    })
    .toBe(true);
  await expect(label).toHaveText("Invito inviato");
  expect(
    await row.evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true);
});

test("#812: la casa vuota, icona, titolo, frase e pulsante largo quanto il testo", async ({
  page,
}) => {
  await open(page);
  const box = page.getByTestId("ds-giornata-vuota-casa");
  await expect(
    box.getByRole("heading", {
      name: "Oggi niente in calendario",
      exact: true,
    }),
  ).toBeVisible();
  const button = box.getByRole("link", {
    name: "Aggiungi un impegno",
    exact: true,
  });
  const boxWidth = (await box.boundingBox())?.width ?? 0;
  const buttonBox = await button.boundingBox();
  expect(buttonBox?.height ?? 0).toBeGreaterThanOrEqual(52);
  expect(buttonBox?.width ?? 0).toBeLessThan(boxWidth);
});
