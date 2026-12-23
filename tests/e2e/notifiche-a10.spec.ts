import { createEvent, instant, type EventSpec } from "../fixtures/impegni";
import { romeDay } from "../fixtures/casa";
import {
  alertWith,
  assign,
  at,
  day,
  expect,
  failRequests,
  insertAvviso,
  open,
  retime,
  REST_TODOS,
  rowOf,
  rows,
  runJob,
  section,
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

// Notifiche (A10, #543): the summary «Da stamattina, in casa», the rows of
// «Tocca a te» with their actions, the split between today and the days before.
// The clock of the browser is on T, the most recent Tuesday, at 12:00; the
// things done today and the things of every day follow the real clock of the
// database, so their tests use the real today.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

/** Moves an event of today with Giulia: she is notified, at 09:00 of T. */
async function movedToday(nest: CasaNest, title: string): Promise<string> {
  const spec: EventSpec = {
    title,
    day: day(2),
    from: "17:00",
    to: "18:00",
    members: ["Giulia"],
  };
  const id = await createEvent(nest, "Paolo", spec);
  await retime(nest, "Paolo", id, spec, { from: "18:00", to: "19:00" });
  await stamp(nest, { event_id: id }, { createdAt: at(0, "09:00") });
  return id;
}

async function recurringDeadline(
  nest: CasaNest,
  title: string,
  due: string,
): Promise<string> {
  const { error, data } = await userOf(nest, "Paolo")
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

test.describe("riepilogo «Da stamattina, in casa»", () => {
  test("CA-1: in ordine titolo, riepilogo, «Tocca a te», «In casa»; nessuna «Sintesi»", async ({
    page,
    baseURL,
    nest,
  }) => {
    await movedToday(nest, "Nuoto");
    await assign(nest, "Firmare la gita", { when: at(0, "09:30") });
    await insertAvviso(
      nest,
      { kind: "member_joined", recipient: "Giulia", actor: "Paolo" },
      at(-1, "23:59"),
    );
    await open(page, baseURL, nest, "Giulia");

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Notifiche",
    );
    await expect(page.getByRole("heading", { level: 2 })).toHaveText([
      "Da stamattina, in casa",
      /^Tocca a te/,
      /^In casa/,
    ]);
    await expect(summary(page)).toContainText("aggiornato alle 12:00");
    await expect(page.getByText(/Sintesi/)).toHaveCount(0);
    // CA-9: yesterday at 23:59 is «In casa», not the summary.
    const home = section(page, "casa").getByTestId("notifica");
    await expect(subOf(home)).toHaveText("Ieri, 23:59");
    await expect(summaryRows(page)).toHaveCount(1);
  });

  test("CA-2 e CA-3: un impegno spostato porta al suo dettaglio, due portano al calendario", async ({
    page,
    baseURL,
    nest,
  }) => {
    const id = await movedToday(nest, "Nuoto");
    await open(page, baseURL, nest, "Giulia", { pause: false });
    await expect(summaryRows(page)).toHaveText([
      "Un impegno spostato: Nuoto alle 18:00",
    ]);
    await expect(
      summary(page).getByRole("link", { name: /Nuoto/ }),
    ).toHaveAttribute("href", `/impegni/${id}?giorno=${day(2)}`);

    await movedToday(nest, "Calcio");
    await page.reload();
    await expect(summaryRows(page)).toHaveText(["2 impegni spostati"]);
    await expect(
      summary(page).getByRole("link", { name: "2 impegni spostati" }),
    ).toHaveAttribute("href", "/calendario");
  });

  test("CA-4, CA-5 e CA-6: quante cose in più nella spesa e fatte dagli altri, senza nomi di cose; quelle private non si contano", async ({
    page,
    baseURL,
    nest,
  }) => {
    const today = romeDay();
    await nest.shopping("Paolo", ["Latte", "Pane"]);
    for (const title of ["Stendere", "Buttare il vetro"]) {
      await nest.todo("Paolo", { title, doneAt: new Date() });
    }
    await nest.todo("Paolo", {
      title: "Segreto di Paolo",
      priv: true,
      doneAt: new Date(),
    });
    await open(page, baseURL, nest, "Giulia", {
      time: instant(today, "12:00"),
      pause: false,
    });

    await expect(summaryRows(page)).toHaveText([
      "2 cose in più nella spesa",
      "2 cose fatte da Paolo",
    ]);
    await expect(
      summary(page).getByRole("link", { name: "2 cose in più nella spesa" }),
    ).toHaveAttribute("href", "/casa/spesa");
    await expect(
      summary(page).getByRole("link", { name: "2 cose fatte da Paolo" }),
    ).toHaveAttribute("href", "/casa/da-fare");
    const text = await page.locator("main").innerText();
    for (const hidden of ["Latte", "Pane", "Segreto"]) {
      expect(text).not.toContain(hidden);
    }
  });

  test("CA-10: senza niente di oggi il riepilogo non c'è", async ({
    page,
    baseURL,
    nest,
  }) => {
    await insertAvviso(
      nest,
      { kind: "member_joined", recipient: "Giulia", actor: "Paolo" },
      at(-1, "10:00"),
    );
    await open(page, baseURL, nest, "Giulia");

    await expect(rows(page)).toHaveCount(1);
    await expect(summary(page)).toHaveCount(0);
  });

  test("CA-27 (errore): se il riepilogo non si legge c'è l'avviso con «Riprova», e «Tocca a te» resta", async ({
    page,
    baseURL,
    nest,
  }) => {
    await movedToday(nest, "Nuoto");
    await assign(nest, "Firmare la gita", { when: at(0, "09:30") });
    const restore = await failRequests(page, REST_TODOS, "GET", "server");
    await open(page, baseURL, nest, "Giulia", { pause: false });

    await expect(
      alertWith(page, "Non riusciamo a caricare il riepilogo di oggi."),
    ).toBeVisible();
    await expect(summary(page)).toHaveCount(0);
    await expect(rowOf(page, "Firmare la gita")).toBeVisible();

    await restore();
    await page.getByRole("button", { name: "Riprova" }).click();
    await expect(summaryRows(page)).toHaveCount(1);
    await expect(
      page.getByRole("heading", { name: "Da stamattina, in casa" }),
    ).toBeFocused();
  });
});

test.describe("«Tocca a te»", () => {
  test("CA-11, CA-12 e CA-13: la cosa di ogni giorno ha «La faccio io», e «Annulla» la rimette da fare", async ({
    page,
    baseURL,
    nest,
  }) => {
    const today = romeDay();
    const client = userOf(nest, "Paolo").client;
    const saved = await client.rpc("save_recurring_todo", {
      p_todo_id: null as unknown as string,
      p_title: "Buttare la carta",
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
    const todoId = saved.data as string;
    const admin = userOf(nest, "Paolo").admin;
    const job = await admin.rpc("run_recurring_todos_job", {
      p_household_id: nest.householdId,
      p_at: instant(today, "00:01").toISOString(),
    });
    expect(job.error).toBeNull();
    const checks = async () =>
      (
        await admin
          .from("recurring_todo_checks")
          .select("todo_id")
          .eq("todo_id", todoId)
      ).data?.length;

    await open(page, baseURL, nest, "Giulia", {
      time: instant(today, "12:00"),
      pause: false,
    });
    const row = rowOf(page, "Buttare la carta");
    await expect(subOf(row)).toHaveText("Alle 00:00, chi è libero");
    await row.getByRole("button", { name: "La faccio io" }).click();

    await expect(row).toHaveCount(0);
    await expect(toast(page)).toContainText("Fatta per oggi: Buttare la carta");
    await expect.poll(checks).toBe(1);
    await toast(page).getByRole("button", { name: "Annulla" }).click();
    await expect(
      row.getByRole("button", { name: "La faccio io" }),
    ).toBeFocused();
    await expect.poll(checks).toBe(0);
  });

  test("CA-14 e CA-15: la scadenza passata dice da quanto, ha «Scaduta» e «Sposta la data»; «Fatta» c'è solo se si ripete", async ({
    page,
    baseURL,
    nest,
  }) => {
    const once = await nest.deadline("Paolo", {
      title: "Revisione caldaia",
      due: day(-8),
    });
    const monthly = await recurringDeadline(nest, "Retta asilo", day(-8));
    expect(
      await runJob(nest, "deadline_reminders", at(-15, "09:00")),
    ).toBeGreaterThan(0);
    await open(page, baseURL, nest, "Giulia");

    const single = rowOf(page, "Revisione caldaia");
    await expect(subOf(single)).toHaveText("Scaduto da 8 giorni");
    await expect(single.getByText("Scaduta", { exact: true })).toBeVisible();
    await expect(single.getByRole("button", { name: "Fatta" })).toHaveCount(0);
    await expect(
      single.getByRole("link", { name: "Sposta la data" }),
    ).toHaveAttribute("href", `/aggiungi?tipo=scadenza&modifica=${once}`);

    const repeated = rowOf(page, "Retta asilo");
    await repeated.getByRole("button", { name: "Fatta" }).click();
    await expect(repeated).toHaveCount(0);
    await expect(toast(page)).toContainText("Fatta: Retta asilo");
    await expect.poll(() => dueDateOf(nest, monthly)).not.toBe(day(-8));
    await toast(page).getByRole("button", { name: "Annulla" }).click();
    await expect(repeated).toHaveCount(1);
    await expect.poll(() => dueDateOf(nest, monthly)).toBe(day(-8));
  });

  test("CA-22: la scadenza eliminata dopo l'apertura va via e l'avviso prende il fuoco", async ({
    page,
    baseURL,
    nest,
  }) => {
    const id = await recurringDeadline(nest, "Retta asilo", day(7));
    await runJob(nest, "deadline_reminders", at(0, "09:00"));
    await open(page, baseURL, nest, "Giulia");

    const removed = await userOf(nest, "Paolo")
      .client.from("deadlines")
      .delete()
      .eq("id", id);
    expect(removed.error).toBeNull();
    await rowOf(page, "Retta asilo")
      .getByRole("button", { name: "Fatta" })
      .click();

    const gone = alertWith(
      page,
      "Questa scadenza non c'è più. Forse l'ha eliminata chi l'aveva creata.",
    );
    await expect(gone).toBeFocused();
    await expect(rowOf(page, "Retta asilo")).toHaveCount(0);
  });

  test("CA-16 e CA-17: l'impegno di oggi dice ora e luogo; quello già finito non c'è", async ({
    page,
    baseURL,
    nest,
  }) => {
    for (const [title, from, to] of [
      ["Nuoto", "18:30", "19:30"],
      ["Colazione", "08:00", "09:00"],
    ] as const) {
      const eventId = await createEvent(nest, "Paolo", {
        title,
        day: day(0),
        from,
        to,
        members: ["Giulia"],
        place: "Piscina comunale",
      });
      await insertAvviso(
        nest,
        {
          kind: "event_reminder",
          recipient: "Giulia",
          eventId,
          occurrence: day(0),
        },
        at(0, "07:00"),
      );
    }
    await open(page, baseURL, nest, "Giulia");

    await expect(textOf(rows(page))).toHaveText(["Nuoto"]);
    await expect(subOf(rows(page))).toHaveText(
      "Oggi alle 18:30, Piscina comunale",
    );
  });

  test("CA-33: nessun nome di persona o di cosa finisce negli indirizzi chiamati dalla pagina", async ({
    page,
    baseURL,
    nest,
  }) => {
    await assign(nest, "Firmare la gita", { when: at(0, "09:30") });
    const urls: string[] = [];
    page.on("request", (request) =>
      urls.push(decodeURIComponent(request.url())),
    );
    await open(page, baseURL, nest, "Giulia", { pause: false });
    await expect(rows(page)).toHaveCount(1);

    for (const name of ["Paolo", "Giulia", "Firmare"]) {
      expect(urls.filter((url) => url.includes(name))).toEqual([]);
    }
  });
});
