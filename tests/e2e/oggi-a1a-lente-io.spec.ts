import { createEvent } from "../fixtures/calendario";
import {
  chooseLens,
  dayInfo,
  daySection,
  expect,
  isMobileProject,
  openMonth,
  row,
  test,
  TUE,
} from "../fixtures/mese";

// A1a (#820, for #534 CA-7): `isInvolved` also counts who picks up. Mese is
// one of its readers: from 900 px the lens «Io» of the profile rules there
// (on the phone Mese shows the whole Nest, A4 #537). The week (Settimana)
// always reads the whole Nest and filters with its own «Chi vedi» rule
// (`involves`, already counting the pickup), so it does not read `isInvolved`.
// Giulia is the person who signs in; Paolo writes the events.

test.use({ locale: "it-IT", timezoneId: "Europe/Rome" });

/** The event of Giulia as the only one who picks up: Leo, taken by Anna. */
const swimming = {
  title: "Nuoto Leo",
  day: TUE,
  from: "17:00",
  to: "18:00",
  participants: ["Leo"],
  escort: "Anna",
  pickup: "Giulia",
};

/** Same shape, but the pickup is somebody else: Giulia is not in it. */
const piano = {
  title: "Pianoforte Leo",
  day: TUE,
  from: "18:00",
  to: "19:00",
  participants: ["Leo"],
  escort: "Paolo",
  pickup: "Anna",
};

test.describe("Mese con la lente Io e chi riprende", () => {
  test("CA-7 (#534): con la lente Io compare l'impegno in cui sono solo chi riprende", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    test.skip(
      isMobileProject(),
      "Sul telefono Mese mostra sempre tutto il Nest (A4, #537): la lente «Io» vale da 900 px",
    );
    await createEvent(bianchi, "Paolo", swimming);
    await openMonth(page, baseURL, bianchi, { lens: "io" });
    await expect(row(page, "Nuoto Leo")).toHaveCount(1);
    await expect(dayInfo(page)).toHaveText("oggi · 1 impegno");
    await expect(daySection(page).getByText(/degli altri nascost/)).toHaveCount(
      0,
    );
  });

  test("CA-7 (#534): con la lente Io resta nascosto l'impegno in cui riprende un altro", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    test.skip(
      isMobileProject(),
      "Sul telefono Mese mostra sempre tutto il Nest (A4, #537): la lente «Io» vale da 900 px",
    );
    await createEvent(bianchi, "Paolo", swimming);
    await createEvent(bianchi, "Paolo", piano);
    await openMonth(page, baseURL, bianchi, { lens: "io" });
    await expect(row(page, "Nuoto Leo")).toHaveCount(1);
    await expect(row(page, "Pianoforte Leo")).toHaveCount(0);
    await expect(dayInfo(page)).toHaveText("oggi · 1 impegno");
    await expect(
      daySection(page).getByText("1 impegno degli altri nascosto"),
    ).toBeVisible();

    await chooseLens(page, "Nest");
    await expect(row(page, "Nuoto Leo")).toHaveCount(1);
    await expect(row(page, "Pianoforte Leo")).toHaveCount(1);
    await expect(daySection(page).getByText(/degli altri nascost/)).toHaveCount(
      0,
    );
  });

  test("CA-7 (#534): sul telefono Mese mostra tutto il Nest, chi riprende compreso", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    test.skip(!isMobileProject(), "Solo telefono: da 900 px vale la lente");
    await createEvent(bianchi, "Paolo", swimming);
    await createEvent(bianchi, "Paolo", piano);
    await openMonth(page, baseURL, bianchi, { lens: "io" });
    await expect(row(page, "Nuoto Leo")).toHaveCount(1);
    await expect(row(page, "Pianoforte Leo")).toHaveCount(1);
    await expect(daySection(page).getByText(/degli altri nascost/)).toHaveCount(
      0,
    );
  });

  test("stato vuoto: senza impegni, con la lente Io, nessun nascosto e nessuna riga", async ({
    page,
    baseURL,
    bianchi,
  }) => {
    await openMonth(page, baseURL, bianchi, { lens: "io" });
    await expect(row(page, "Nuoto Leo")).toHaveCount(0);
    await expect(daySection(page).getByText(/degli altri nascost/)).toHaveCount(
      0,
    );
  });

  test("isolamento: l'impegno di Casa Bianchi non compare a Casa D'Angelo", async ({
    page,
    baseURL,
    bianchi,
    casa,
  }) => {
    await createEvent(bianchi, "Paolo", swimming);
    await openMonth(page, baseURL, casa, { who: "Marco", lens: "nest" });
    await expect(row(page, "Nuoto Leo")).toHaveCount(0);
    await expect(page.getByText("Nuoto Leo")).toHaveCount(0);
  });
});
