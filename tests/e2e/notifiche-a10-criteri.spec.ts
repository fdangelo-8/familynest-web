import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  addDays,
  capitalise,
  dayNumber,
  monthName,
  romeDay,
  weekdayName,
} from "../fixtures/casa";
import { describeFindings, scanSource } from "../fixtures/i18n-scan";
import { createEvent, instant, type EventSpec } from "../fixtures/impegni";
import { runBirthdays, saveOccasion } from "../fixtures/notifiche-compleanni";
import {
  alertWith,
  assign,
  at,
  day,
  expect,
  failRequests,
  insertAvviso,
  isMobileProject,
  markAllButton,
  memberId,
  newRows,
  open,
  reload,
  retime,
  rowOf,
  rows,
  runJob,
  section,
  settle,
  stamp,
  subOf,
  summary,
  summaryRows,
  test,
  textOf,
  toast,
  userOf,
  type CasaNest,
} from "../fixtures/notifiche";

// Notifiche (A10, #543): the criteria not covered by the other specs. D is
// today in Rome (the things done today, the shopping list, the things of every
// day and the birthdays follow the real clock of the database); T is the most
// recent Tuesday of the other scenes. The clock of the browser is always fixed
// at 12:00 of one of the two.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

const D = romeDay();
const atD = (time: string): Date => instant(D, time);

/** Paolo moves an event with `member`; the notification is put at `when`. */
async function moved(
  nest: CasaNest,
  title: string,
  when: Date,
  options: Partial<EventSpec> = {},
): Promise<string> {
  const spec: EventSpec = {
    title,
    day: day(2),
    from: "17:00",
    to: "18:00",
    members: ["Giulia"],
    ...options,
  };
  const id = await createEvent(nest, "Paolo", spec);
  await retime(nest, "Paolo", id, spec, { from: "18:00", to: "19:00" });
  await stamp(nest, { event_id: id }, { createdAt: when });
  return id;
}

async function monthlyDeadline(
  nest: CasaNest,
  title: string,
  due: string,
): Promise<string> {
  const { data, error } = await userOf(nest, "Paolo")
    .client.from("deadlines")
    .insert({ title, due_date: due, recurrence: "monthly" })
    .select("id")
    .single();
  expect(error).toBeNull();
  return (data as { id: string }).id;
}

async function dueDateOf(nest: CasaNest, id: string): Promise<string> {
  const { data } = await userOf(nest, "Paolo")
    .client.from("deadlines")
    .select("due_date")
    .eq("id", id)
    .single();
  return (data as { due_date: string }).due_date;
}

/**
 * A thing of every day, «chi è libero», with today's alert. Its time is 00:00:
 * the job of the database refuses an instant in the future, so a later time
 * could not have its alert when the tests run before that hour.
 */
async function freeTurn(nest: CasaNest, title: string): Promise<string> {
  const saved = await userOf(nest, "Paolo").client.rpc("save_recurring_todo", {
    p_todo_id: null as unknown as string,
    p_title: title,
    p_for_member_id: null as unknown as string,
    p_repeat: "daily",
    p_weekdays: null as unknown as number[],
    p_time_slot: "at",
    p_at_time: "00:00",
    p_rotation: "anyone",
    p_member_ids: null as unknown as string[],
    p_notify: true,
    p_client_request_id: crypto.randomUUID(),
  });
  expect(saved.error).toBeNull();
  const job = await userOf(nest, "Paolo").admin.rpc("run_recurring_todos_job", {
    p_household_id: nest.householdId,
    p_at: atD("00:01").toISOString(),
  });
  expect(job.error).toBeNull();
  return saved.data as string;
}

async function checksOf(nest: CasaNest, todoId: string) {
  const { data, error } = await userOf(nest, "Paolo")
    .admin.from("recurring_todo_checks")
    .select("done_on, done_by_member_id")
    .eq("todo_id", todoId);
  expect(error).toBeNull();
  return data ?? [];
}

test.describe("riepilogo, criteri", () => {
  test("CA-4 e CA-5: le cose aggiunte e fatte da chi legge non si contano e non hanno una riga", async ({
    page,
    baseURL,
    nest,
  }) => {
    await nest.shopping("Paolo", ["Latte", "Pane", "Uova"]);
    await nest.shopping("Giulia", ["Sale", "Riso"]);
    for (const title of ["Stendere", "Buttare il vetro"]) {
      await nest.todo("Paolo", { title, doneAt: new Date() });
    }
    await nest.todo("Giulia", { title: "Innaffiare", doneAt: new Date() });
    await open(page, baseURL, nest, "Giulia", {
      time: atD("12:00"),
      pause: false,
    });

    await expect(summaryRows(page)).toHaveText([
      "3 cose in più nella spesa",
      "2 cose fatte da Paolo",
    ]);
    await expect(summary(page)).not.toContainText("Giulia");
  });

  test("CA-7 e CA-8: impegni, spesa, fatte, ricorrenze, altre in quest'ordine; sottotitolo col giorno e l'ora di Roma", async ({
    page,
    baseURL,
    nest,
  }) => {
    await insertAvviso(
      nest,
      { kind: "member_joined", recipient: "Giulia", actor: "Paolo" },
      atD("08:00"),
    );
    // The birthday of an adult, in 7 days.
    await saveOccasion(nest, "Giulia", {
      kind: "birthday",
      members: ["Paolo"],
      on: romeDay(new Date(atD("12:00").getTime() + 7 * 24 * 3600 * 1000)),
    });
    await runBirthdays(nest, atD("09:00"));
    await nest.todo("Paolo", { title: "Stendere", doneAt: new Date() });
    await nest.shopping("Paolo", ["Latte", "Pane"]);
    await moved(nest, "Nuoto", atD("09:30"));
    await open(page, baseURL, nest, "Giulia", {
      time: atD("12:00"),
      pause: false,
    });

    await expect(summaryRows(page)).toHaveText([
      "Un impegno spostato: Nuoto alle 18:00",
      "2 cose in più nella spesa",
      "1 cosa fatta da Paolo",
      "Tra 7 giorni: compleanno di Paolo",
      "Paolo ha accettato l'invito: ora avete lo stesso calendario e le stesse liste.",
    ]);
    await expect(summary(page)).toContainText(
      `${capitalise(weekdayName(D))} ${dayNumber(D)} ${monthName(D)}, aggiornato alle 12:00`,
    );
  });

  test("CA-32: l'impegno privato di Paolo spostato oggi non ha righe né conteggi", async ({
    page,
    baseURL,
    nest,
  }) => {
    await moved(nest, "Nuoto", at(0, "09:00"));
    const spec: EventSpec = {
      title: "Visita riservata",
      day: day(2),
      from: "10:00",
      to: "11:00",
      members: ["Paolo"],
      visibility: "private",
    };
    const secret = await createEvent(nest, "Paolo", spec);
    await retime(nest, "Paolo", secret, spec, { from: "12:00", to: "13:00" });
    await open(page, baseURL, nest, "Giulia");

    await expect(summaryRows(page)).toHaveText([
      "Un impegno spostato: Nuoto alle 18:00",
    ]);
    await expect(page.getByRole("main")).not.toContainText("Visita riservata");
  });
});

test.describe("«Tocca a te», criteri", () => {
  test("CA-12: «La faccio io» segna fatta oggi da chi tocca e il numero scende di 1", async ({
    page,
    baseURL,
    nest,
  }) => {
    const todoId = await freeTurn(nest, "Buttare la carta");
    await assign(nest, "Firmare la gita", { when: atD("09:30") });
    await open(page, baseURL, nest, "Giulia", {
      time: atD("12:00"),
      pause: false,
    });
    await expect(
      page.getByRole("heading", { level: 2, name: "Tocca a te, 2 cose" }),
    ).toBeVisible();

    const row = rowOf(page, "Buttare la carta");
    await expect(subOf(row)).toHaveText("Alle 00:00, chi è libero");
    await row.getByRole("button", { name: "La faccio io" }).click();

    await expect(row).toHaveCount(0);
    await expect(
      page.getByRole("heading", { level: 2, name: "Tocca a te, 1 cosa" }),
    ).toBeVisible();
    await expect(
      toast(page).getByRole("button", { name: "Annulla" }),
    ).toBeVisible();
    await expect
      .poll(() => checksOf(nest, todoId))
      .toEqual([{ done_on: D, done_by_member_id: memberId(nest, "Giulia") }]);
  });

  test("CA-14: la scadenza che si ripete, passata da 8 giorni, ha «Scaduta», «Fatta» e «Sposta la data»", async ({
    page,
    baseURL,
    nest,
  }) => {
    const id = await monthlyDeadline(nest, "Retta asilo", day(-8));
    await runJob(nest, "deadline_reminders", at(-15, "09:00"));
    await open(page, baseURL, nest, "Giulia");

    const row = rowOf(page, "Retta asilo");
    await expect(subOf(row)).toHaveText("Scaduto da 8 giorni");
    await expect(row.getByText("Scaduta", { exact: true })).toBeVisible();
    await expect(row.getByRole("button", { name: "Fatta" })).toBeVisible();
    await expect(
      row.getByRole("link", { name: "Sposta la data" }),
    ).toHaveAttribute("href", `/aggiungi?tipo=scadenza&modifica=${id}`);
  });

  test("CA-16: «riprendi» di oggi alle 18:30 dice ora e luogo e «Vedi l'impegno» apre quel giorno", async ({
    page,
    baseURL,
    nest,
  }) => {
    const eventId = await createEvent(nest, "Paolo", {
      title: "Nuoto Leo",
      day: day(0),
      from: "17:30",
      to: "18:30",
      members: ["Leo"],
      escort: "Giulia",
      place: "Piscina comunale",
    });
    await insertAvviso(
      nest,
      {
        kind: "ride_reminder",
        recipient: "Giulia",
        eventId,
        occurrence: day(0),
        leg: "pickup",
      },
      at(0, "08:00"),
    );
    await open(page, baseURL, nest, "Giulia");

    const row = rows(page);
    await expect(textOf(row)).toHaveText("Riprendere: Nuoto Leo");
    await expect(subOf(row)).toHaveText("Oggi alle 18:30, Piscina comunale");
    await expect(
      row.getByRole("link", { name: "Vedi l'impegno" }),
    ).toHaveAttribute("href", `/impegni/${eventId}?giorno=${day(0)}`);
  });

  test("CA-17: la scadenza completata dopo l'avviso non è più in «Tocca a te»", async ({
    page,
    baseURL,
    nest,
  }) => {
    const id = await monthlyDeadline(nest, "Retta asilo", day(7));
    await runJob(nest, "deadline_reminders", at(0, "09:00"));
    const done = await userOf(nest, "Paolo").client.rpc("complete_deadline", {
      p_deadline_id: id,
    });
    expect(done.error).toBeNull();
    await assign(nest, "Firmare la gita", { when: at(0, "09:30") });
    await open(page, baseURL, nest, "Giulia");

    await expect(textOf(rows(page))).toHaveText(["Firmare la gita"]);
  });

  test("CA-18: con 3 righe accanto a «Tocca a te» c'è «3»", async ({
    page,
    baseURL,
    nest,
  }) => {
    for (const title of ["Uno", "Due", "Tre"]) {
      await assign(nest, title, { when: at(0, "09:00") });
    }
    await open(page, baseURL, nest, "Giulia");

    await expect(section(page, "tocca").getByTestId("notifica")).toHaveCount(3);
    await expect(
      section(page, "tocca").locator(".titolo-gruppo__conto"),
    ).toHaveText("3");
  });

  test("CA-21 (errore): se «Fatta» non arriva al server la riga resta, col fuoco, e c'è l'avviso di rete", async ({
    page,
    baseURL,
    nest,
  }) => {
    const id = await monthlyDeadline(nest, "Retta asilo", day(7));
    await runJob(nest, "deadline_reminders", at(0, "09:00"));
    await open(page, baseURL, nest, "Giulia");
    await failRequests(
      page,
      /\/rest\/v1\/rpc\/complete_deadline(\?|$)/,
      "POST",
      "network",
    );

    const button = rowOf(page, "Retta asilo").getByRole("button", {
      name: "Fatta",
    });
    await button.click();

    await expect(section(page, "tocca").getByRole("alert")).toHaveText(
      "Non siamo riusciti a segnare come fatta «Retta asilo». Controlla la connessione e riprova.",
    );
    await expect(button).toBeFocused();
    expect(await dueDateOf(nest, id)).toBe(day(7));
  });

  test("CA-23 (offline): «La faccio io» e «Fatta» sono inattivi e non salvano nulla", async ({
    page,
    baseURL,
    nest,
  }) => {
    const todoId = await freeTurn(nest, "Buttare la carta");
    // Due tomorrow: the default reminders are 30, 7 and 1 days before.
    const tomorrow = addDays(D, 1);
    const id = await monthlyDeadline(nest, "Retta asilo", tomorrow);
    await runJob(nest, "deadline_reminders", atD("09:00"));
    await open(page, baseURL, nest, "Giulia", {
      time: atD("12:00"),
      pause: false,
    });
    const buttons = [
      rowOf(page, "Buttare la carta").getByRole("button", {
        name: "La faccio io",
      }),
      rowOf(page, "Retta asilo").getByRole("button", { name: "Fatta" }),
    ];
    for (const button of buttons) await expect(button).toBeVisible();
    const writes: string[] = [];
    page.on("request", (request) => {
      if (/set_recurring_todo_done|complete_deadline/.test(request.url())) {
        writes.push(request.url());
      }
    });

    await page.context().setOffline(true);
    await expect(page.getByTestId("avviso-offline")).toBeVisible();
    for (const button of buttons) {
      await expect(button).toHaveAttribute("aria-disabled", "true");
      await button.click({ force: true });
    }
    await settle(page);

    expect(writes).toEqual([]);
    expect(await checksOf(nest, todoId)).toEqual([]);
    expect(await dueDateOf(nest, id)).toBe(tomorrow);
    await expect(rows(page)).toHaveCount(2);
    await expect(alertWith(page, "Non siamo riusciti")).toHaveCount(0);
  });
});

test.describe("«In casa», computer e isolamento", () => {
  test("CA-24 e CA-25: ieri e 3 giorni fa, le non lette in grassetto col punto; ricaricando non ce ne sono più", async ({
    page,
    baseURL,
    nest,
  }) => {
    await moved(nest, "Vecchio", at(-3, "10:00"));
    await moved(nest, "Recente", at(-1, "10:00"));
    await open(page, baseURL, nest, "Giulia", { pause: false });

    const home = section(page, "casa").getByTestId("notifica");
    await expect(home).toContainText(["Recente", "Vecchio"]);
    await expect(
      page.getByRole("heading", { level: 2, name: "In casa, 2 da leggere" }),
    ).toBeVisible();
    await expect(newRows(page)).toHaveCount(2);
    await expect(page.locator(".notifica__punto")).toHaveCount(2);
    for (const index of [0, 1]) {
      await expect(textOf(home.nth(index))).toHaveCSS("font-weight", "600");
    }

    await expect
      .poll(async () => {
        const { data } = await userOf(nest, "Giulia").client.rpc(
          "count_unread_notifications",
        );
        return Number(data);
      })
      .toBe(0);
    await reload(page);

    await expect(home).toHaveCount(2);
    await expect(
      page.getByRole("heading", { level: 2, name: "In casa", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".notifica__punto")).toHaveCount(0);
    for (const index of [0, 1]) {
      await expect(textOf(home.nth(index))).toHaveCSS("font-weight", "400");
    }
    // The bell is in the frame on the computer, on «Oggi» on the phone.
    if (isMobileProject()) await page.goto("/oggi");
    await expect(
      page.getByRole("link", { name: "Notifiche", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /^Notifiche, \d+ nuov/ }),
    ).toHaveCount(0);
  });

  test("CA-26 (vuoto): solo campanella, titolo e frase, senza bottoni", async ({
    page,
    baseURL,
    nest,
  }) => {
    await open(page, baseURL, nest, "Giulia");

    const empty = page.locator(".notifiche-vuoto");
    await expect(empty).toContainText("Niente di nuovo");
    await expect(empty.locator("use")).toHaveAttribute("href", "#i-bell");
    await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
    await expect(summary(page)).toHaveCount(0);
  });

  test("CA-30: a 1280 la colonna è centrata con la barra laterale e il piede; a 390 niente «Segna tutte»", async ({
    page,
    baseURL,
    nest,
  }) => {
    await assign(nest, "Firmare la gita", { when: at(0, "09:00") });
    await open(page, baseURL, nest, "Giulia");

    if (isMobileProject()) {
      await expect(markAllButton(page)).toHaveCount(0);
      return;
    }
    const navigation = page.getByRole("navigation").first();
    await expect(navigation).toBeVisible();
    const side = (await navigation.boundingBox())!;
    const main = (await page.getByRole("main").boundingBox())!;
    const column = (await page.locator(".notifiche").boundingBox())!;
    expect(side.x + side.width).toBeLessThanOrEqual(column.x);
    const left = column.x - main.x;
    const right = main.x + main.width - (column.x + column.width);
    expect(Math.abs(left - right)).toBeLessThanOrEqual(2);
    expect(column.width).toBeLessThan(main.width);
    await expect(
      page
        .getByRole("main")
        .getByRole("link", { name: "Impostazioni", exact: true }),
    ).toBeVisible();
    await expect(markAllButton(page)).toBeVisible();
  });

  test("CA-31 (isolamento): chi è di un altro Nest non riceve niente del primo, né in pagina né in rete", async ({
    page,
    baseURL,
    nest,
    dangelo,
  }) => {
    // Casa D'Angelo: things that would fill the three parts of its page.
    await dangelo.shopping("Marco", ["Zafferano in pistilli"]);
    await dangelo.todo("Marco", {
      title: "Portare il gatto",
      doneAt: new Date(),
    });
    const deadline = await dangelo.deadline("Marco", {
      title: "Bollo scooter",
      due: day(7),
    });
    const eventId = await createEvent(dangelo, "Marco", {
      title: "Saggio di danza",
      day: day(2),
      from: "17:00",
      to: "18:00",
      members: ["Sofia"],
    });
    // Casa Bianchi has its own page.
    await moved(nest, "Nuoto", atD("09:00"));
    await assign(nest, "Firmare la gita", { when: atD("09:30") });

    const bodies: Promise<string>[] = [];
    page.on("response", (response) => {
      const type = response.request().resourceType();
      if (["document", "fetch", "xhr"].includes(type)) {
        bodies.push(response.text().catch(() => ""));
      }
    });
    await open(page, baseURL, nest, "Giulia", {
      time: atD("12:00"),
      pause: false,
    });
    await expect(summaryRows(page)).toHaveText([
      "Un impegno spostato: Nuoto alle 18:00",
    ]);
    await expect(rows(page)).toHaveCount(1);

    const dom = await page.content();
    const network = (await Promise.all(bodies)).join("\n");
    // The check reads the real answers: the own data is there.
    expect(network).toContain("Firmare la gita");
    for (const foreign of [
      "Zafferano in pistilli",
      "Portare il gatto",
      "Bollo scooter",
      "Saggio di danza",
      "Biscotto",
      "Tommaso",
      dangelo.householdId,
      deadline,
      eventId,
      memberId(dangelo, "Marco"),
    ]) {
      expect(dom).not.toContain(foreign);
      expect(network).not.toContain(foreign);
    }
  });

  test("CA-33 (privacy): titoli e cose della spesa non finiscono negli indirizzi", async ({
    page,
    baseURL,
    nest,
  }) => {
    await nest.shopping("Paolo", ["Zafferano in pistilli"]);
    await moved(nest, "Saggio di danza", atD("09:00"));
    await assign(nest, "Firmare la gita", { when: atD("09:30") });
    const urls: string[] = [];
    page.on("request", (request) =>
      urls.push(decodeURIComponent(request.url()).replaceAll("+", " ")),
    );
    await open(page, baseURL, nest, "Giulia", {
      time: atD("12:00"),
      pause: false,
    });
    await expect(summaryRows(page)).toHaveCount(2);
    await expect(rows(page)).toHaveCount(1);

    expect(urls.some((url) => url.includes("shopping_items"))).toBe(true);
    for (const hidden of [
      "Zafferano",
      "Saggio",
      "Firmare",
      "Paolo",
      "Giulia",
    ]) {
      expect(urls.filter((url) => url.includes(hidden))).toEqual([]);
    }
  });
});

test.describe("testi", () => {
  test("CA-i18n: nessun testo di Notifiche è scritto nei componenti", () => {
    const folder = "src/components/notifiche";
    const files = readdirSync(join(process.cwd(), folder))
      .filter((name) => /\.tsx?$/.test(name))
      .map((name) => `${folder}/${name}`);
    expect(files.length).toBeGreaterThan(5);

    const sources = files.map((file) => ({
      file,
      source: readFileSync(join(process.cwd(), file), "utf8"),
    }));
    const found = sources.flatMap(({ file, source }) =>
      scanSource(source, {
        path: file,
        onlyRules: ["jsx-text", "jsx-attr", "literal", "metadata"],
      }),
    );
    expect(describeFindings(found)).toEqual([]);

    // Single words the general rules do not see: the days written by hand.
    const days = sources.flatMap(({ file, source }) =>
      source
        .split("\n")
        .flatMap((line, index) =>
          /(["'`])(oggi|domani|ieri)\1/i.test(line)
            ? [`${file}:${index + 1}: ${line.trim()}`]
            : [],
        ),
    );
    expect(days).toEqual([]);
  });
});
