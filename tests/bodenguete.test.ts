import { strict as assert } from "node:assert";
import { test } from "node:test";
import { testUmgebung } from "./hilfe";

testUmgebung();

const { leadView, leererZustand } = await import("@/lib/admin/model");
const { bodengueteText } = await import("@/lib/portal/texte");
const { vorgemerkteFlaechen } = await import("@/lib/portal/entwuerfe");
const { hinweisAnSuchenden } = await import("@/lib/admin/texte");

// Wunsch eines Pachtsuchenden (02.12.2026): in Mails zu einer Fläche Größe UND Bodenpunkte nennen — ehrlich „noch nicht bekannt“, wenn offen.

function lead(id: string, intent: string, flaechentyp: string, groesse: string, ort: string) {
  return {
    id,
    receivedAt: "2026-09-20T10:00:00.000Z",
    intent,
    flaechentyp,
    groesse,
    ort,
    flurstueck: "—",
    message: "",
    name: "Erika Muster",
    phone: "—",
    email: `${id.toLowerCase()}@example.com`,
    source: "Startseite",
    consent: "on",
    gclid: "—",
    boerse: "—",
  };
}

const boerse = (ackerzahl?: string) => ({
  code: "LF-1234",
  typ: "Ackerland",
  groesseHa: 9,
  lage: "Raum Borgholzhausen",
  text: "",
  details: ackerzahl === undefined ? undefined : { ackerzahl },
  online: true,
});

const angebot = (typ: string, ackerzahl?: string) => leadView(lead("LL-ANGEBOT1", "Verpachten", typ, "9 ha", "Borgholzhausen"), { rolle: "angebot", art: "pacht", boerse: boerse(ackerzahl) } as never);
const gesuch = leadView(lead("LL-GESUCH01", "Fläche gesucht", "Ackerland", "2 ha", "Lage"), { rolle: "gesuch", art: "pacht" } as never);

test("Bodengüte: Angabe des Eigentümers wird übernommen, nackte Zahl bekommt „Ackerzahl ca.“", () => {
  assert.equal(bodengueteText(angebot("Ackerland", "Ackerzahl ca. 45")), "Ackerzahl ca. 45");
  assert.equal(bodengueteText(angebot("Ackerland", "45")), "Ackerzahl ca. 45");
  assert.equal(bodengueteText(angebot("Wiese / Grünland", "Grünlandzahl 38")), "Grünlandzahl 38");
});

test("Bodengüte: ohne Angabe steht ehrlich „noch nicht bekannt“, nie eine Schätzung", () => {
  assert.equal(bodengueteText(angebot("Ackerland")), "Bodenpunkte noch nicht bekannt");
  assert.equal(bodengueteText(angebot("Ackerland", "  ")), "Bodenpunkte noch nicht bekannt");
});

test("Bodengüte: bei Wald, Sonstigem und Gesuchen kein Satz dazu", () => {
  assert.equal(bodengueteText(angebot("Wald / Forst", "45")), "");
  assert.equal(bodengueteText(angebot("Sonstiges")), "");
  assert.equal(bodengueteText(gesuch), "");
});

test("Einladung des Suchenden: vorgemerkte Fläche nennt gerundete Größe und Bodengüte", () => {
  const zustand = leererZustand();
  zustand.paare["LL-ANGEBOT1~LL-GESUCH01"] = { status: "vorgemerkt" } as never;
  const mit = vorgemerkteFlaechen("LL-GESUCH01", zustand, [angebot("Ackerland", "Ackerzahl ca. 45")]);
  assert.equal(mit.length, 1);
  assert.match(mit[0], /ca\. 9 ha/);
  assert.match(mit[0], /zur Verpachtung, Ackerzahl ca\. 45/);
  const ohne = vorgemerkteFlaechen("LL-GESUCH01", zustand, [angebot("Ackerland")]);
  assert.match(ohne[0], /zur Verpachtung, Bodenpunkte noch nicht bekannt/);
});

test("Hinweis-Mail an den Suchenden: Größe und Bodengüte stehen im selben Satz, keine Namen der Gegenseite", () => {
  const text = hinweisAnSuchenden(angebot("Ackerland", "Ackerzahl ca. 45"), gesuch, "Borgholzhausen", null);
  assert.match(text, /Ackerland, ca\. 9 ha, im Raum Borgholzhausen, zur Verpachtung, Ackerzahl ca\. 45\./);
  assert.doesNotMatch(text, /LL-ANGEBOT1|ll-angebot1@example\.com/);
});
