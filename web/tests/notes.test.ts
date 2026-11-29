import { describe, expect, it } from "vitest";
import { finalizeNotes, isDontKnow, isNoClaim, looksUnfinished, noteKey, stripFiller, tidyNote, wordCount } from "@/server/game/notes";

describe("tidyNote", () => {
  it("trims, capitalizes and adds a period", () => {
    expect(tidyNote("  rastlina je hlinu  ")).toBe("Rastlina je hlinu.");
  });
  it("capitalizes Slovak letters", () => {
    expect(tidyNote("čo rastlina potrebuje")).toBe("Čo rastlina potrebuje.");
  });
  it("keeps existing end punctuation", () => {
    expect(tidyNote("Rastlina je hlinu!")).toBe("Rastlina je hlinu!");
    expect(tidyNote("Je to tak?")).toBe("Je to tak?");
  });
  it("cuts a long note at a word boundary to at most 140 characters", () => {
    const long = "Rastlina berie veľa vecí z hliny ".repeat(8);
    const note = tidyNote(long);
    expect(note.length).toBeLessThanOrEqual(140);
    expect(note.endsWith("…")).toBe(true);
    expect(note).not.toMatch(/\s…$/);
  });
});

describe("finalizeNotes", () => {
  it("drops notes under 8 characters", () => {
    expect(finalizeNotes(["ok", "áno.", "Rastlina je hlinu."], [])).toEqual(["Rastlina je hlinu."]);
  });
  it("keeps at most 3 notes", () => {
    expect(finalizeNotes(["Prvá poznámka", "Druhá poznámka", "Tretia poznámka", "Štvrtá poznámka"], [])).toHaveLength(3);
  });
  it("skips a note the step already has, ignoring case and punctuation", () => {
    expect(finalizeNotes(["rastlina je HLINU", "Listy berú vzduch."], ["Rastlina je hlinu."])).toEqual(["Listy berú vzduch."]);
  });
  it("skips duplicates within one message", () => {
    expect(finalizeNotes(["Rastlina je hlinu.", "rastlina je hlinu"], [])).toEqual(["Rastlina je hlinu."]);
  });
  it("noteKey keeps diacritics (different words stay different)", () => {
    expect(noteKey("Má, sa!")).toBe("má sa");
  });
});

describe("messages without a claim", () => {
  it.each(["neviem", "Netuším.", "nevieme", "lebo..", "ok", "hm", "ahoj mica", "jasné", "ahoj"])("%s has no claim", (m) => {
    expect(isNoClaim(m)).toBe(true);
  });
  it.each(["rastlina je hlinu cez korene", "Listy berú vzduch", "Rastlina dýcha", "nooo rastlina papa oxid uhlicity, nie zeminu"])(
    "%s has a claim",
    (m) => {
      expect(isNoClaim(m)).toBe(false);
    },
  );
  it("detects 'I don't know'", () => {
    expect(isDontKnow("neviem")).toBe(true);
    expect(isDontKnow("Ja netuším!")).toBe(true);
    expect(isDontKnow("lebo..")).toBe(false);
    expect(isDontKnow("neviem, ale rastlina asi je hlinu a vodu a vzduch")).toBe(false);
  });
});

describe("stripFiller", () => {
  it("drops nooo, akože, emojis and a leading lebo, keeps the claim", () => {
    expect(stripFiller("nooo rastlina papa oxid uhlicity 🌱")).toBe("rastlina papa oxid uhlicity");
    expect(stripFiller("lebo akože listy berú vzduch")).toBe("listy berú vzduch");
  });
  it("keeps 'lebo' in the middle, because it is part of the claim", () => {
    expect(stripFiller("rastie, lebo je hlinu")).toBe("rastie, lebo je hlinu");
  });
  it("keeps 'nie' (negation changes the meaning)", () => {
    expect(stripFiller("rastlina nie je hlinu")).toBe("rastlina nie je hlinu");
  });
});

describe("looksUnfinished", () => {
  it("at most 3 words", () => {
    expect(looksUnfinished("lebo")).toBe(true);
    expect(looksUnfinished("rastlina neje hlinu")).toBe(true);
    expect(looksUnfinished("rastlina hlinu vôbec neje")).toBe(false);
  });
  it("ends with .., …, comma or dash", () => {
    for (const end of ["..", "…", ",", "-"]) expect(looksUnfinished(`rastlina berie jedlo zo vzduchu${end}`)).toBe(true);
    expect(looksUnfinished("rastlina berie jedlo zo vzduchu.")).toBe(false);
  });
  it("the last word is a connector", () => {
    for (const w of ["lebo", "pretože", "a", "ale", "že", "keď", "aby", "alebo", "takže", "ktorý", "ktorá", "ktoré", "potom", "napríklad"]) {
      expect(looksUnfinished(`rastlina neje hlinu ${w}`)).toBe(true);
    }
    expect(looksUnfinished("rastlina neje hlinu, vyrába si jedlo sama")).toBe(false);
  });
  it("the long case 41 message is finished", () => {
    const msg = 'nie, rastline hlinu ne je. pre rastliny je "jedlo" glukoza, ktoru samy tvoria pomocou fotosyntezy, kde premienaju slnecne luce a oxid uhlicity z ovzdusia a vody na svoje jedlo';
    expect(looksUnfinished(msg)).toBe(false);
    expect(wordCount(msg)).toBeGreaterThan(8);
  });
});
