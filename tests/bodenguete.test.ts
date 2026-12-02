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

const boerse = (ackerzahl?: string, extra: Record<string, unknown> = {}) => ({
  code: "LF-1234",
  typ: "Ackerland",
  groesseHa: 9,
  lage: "Raum Borgholzhausen",
  text: "",
  details: ackerzahl === undefined ? undefined : { ackerzahl },
  einwilligung: { am: "2026-09-25", quelle: "im Kundenbereich", von: "kunde" },
  online: true,
  ...extra,
});

const angebot = (typ: string, ackerzahl?: string, extra: Record<string, unknown> = {}) =>
  leadView(lead("LL-ANGEBOT1", "Verpachten", typ, "9 ha", "Borgholzhausen"), { rolle: "angebot", art: "pacht", boerse: boerse(ackerzahl, extra) } as never);
const gesuch = leadView(lead("LL-GESUCH01", "Fläche gesucht", "Ackerland", "2 ha", "Lage"), { rolle: "gesuch", art: "pacht" } as never);

test("Bodengüte: Zahl oder Spanne des Eigentümers wird aus den Ziffern neu gebaut", () => {
  assert.equal(bodengueteText(angebot("Ackerland", "Ackerzahl ca. 45")), "Ackerzahl ca. 45");
  assert.equal(bodengueteText(angebot("Ackerland", "45")), "Ackerzahl ca. 45");
  assert.equal(bodengueteText(angebot("Ackerland", "Bodenpunkte: 35 - 45")), "Ackerzahl ca. 35–45");
  assert.equal(bodengueteText(angebot("Ackerland", "52 Bodenpunkte")), "Ackerzahl ca. 52");
  assert.equal(bodengueteText(angebot("Wiese / Grünland", "Grünlandzahl 38")), "Grünlandzahl ca. 38");
});

test("Bodengüte: Freitext, Namen, Links und unmögliche Werte gelangen nie in eine Mail", () => {
  for (const roh of ["Fläche Müller, Hauptstraße 3", "45 siehe https://example.com", "www.example.com 45", "Ackerzahl ca. 45 (Familie Muster)", "0", "150", "45-30", "45-45", "-5"]) {
    assert.equal(bodengueteText(angebot("Ackerland", roh)), "Bodenpunkte noch nicht bekannt", roh);
  }
});

test("Bodengüte: ohne gültige Einwilligung (nie erteilt oder widerrufen) zählt die Angabe nicht", () => {
  assert.equal(bodengueteText(angebot("Ackerland", "45", { einwilligung: null })), "Bodenpunkte noch nicht bekannt");
  assert.equal(bodengueteText(angebot("Ackerland", "45", { widerrufenAm: "2026-11-01T10:00:00.000Z" })), "Bodenpunkte noch nicht bekannt");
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
