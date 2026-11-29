/** Every student-facing string. The student UI is Slovak only. */
export const sk = {
  appName: "Nauč mačku",
  tagline: "Tvoja mačka nevie nič. Nauč ju.",

  // 1. Name your cat
  nameQuestion: "Ako sa bude volať?",
  namePlaceholder: "napr. Mica",
  start: "Začať",

  // 2. Path
  topicTitle: "Fotosyntéza",
  streak: "Séria dní",
  finalExam: "Záverečná skúška",
  notebook: "Zošit",
  locked: "Zamknuté",
  stepLabel: (n: number) => `Krok ${n}`,

  // 3. Teach
  readFirst: "Najprv si prečítaj",
  understood: "Rozumiem",
  remindMe: "Pripomeň mi",
  writingDown: "Zapisujem si:",
  inputPlaceholder: "Vysvetli to mačke…",
  send: "Poslať",
  mic: "Diktovať",
  micStop: "Zastaviť",
  testMe: "Otestuj ma!",
  back: "Späť",
  catThinking: "Hmm…",

  // Cat lines (voice from docs/GAME.md)
  dizzy: "Príliš veľa veľkých slov naraz. Zatočila sa mi hlava. Povedz to po svojom?",
  gotIt: "Zapísané.",
  emptyMessage: "Hm? Nič som nepočula.",
  stepLocked: "Tam ešte nemôžeme. Najprv tento krok.",
  fallbackFollowUp: "Hm. Povedz mi to ešte raz, inak?",
  dontKnowFollowUp: "Ani ja nie. Pozri si Pripomeň mi a potom mi to povedz.",
  networkError: "Niečo sa pokazilo. Skús to znova.",
  followUps: [
    "Dobre. Ale prečo?",
    "Dokáž to. Daj mi príklad.",
    "A ako to funguje?",
    "A čo keby to tak nebolo?",
    "Hm. A odkiaľ to vieš?",
  ],

  // 6. Notebook
  notebookTitle: "Mačací zošit",
  yourWords: (text: string) => `Tvoje slová: '${text}'`,
  lockedPage: "???",
  emptyPage: "Zatiaľ prázdne.",

  // M2 placeholder
  checkComingSoon: "Test príde čoskoro.",
};

export type Strings = typeof sk;
