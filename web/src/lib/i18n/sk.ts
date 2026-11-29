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

  // 4. Quick check / graded paper
  checkRunning: "Píšem test…",
  checkTitle: (n: number, name: string) => `Test · Krok ${n}: ${name}`,
  unknownLine: "To ma nikto nenaučil.",
  believedLine: "Tak som tomu verila.",
  passedLine: "Hm. Nebolo to zlé.",
  failedLine: "Hm. Niečo sme pokazili.",
  score: (score: number, total: number) => `${score} / ${total}`,
  seeMistakes: "Pozri chyby",
  nextStep: "Ďalší krok",
  toPath: "Na cestu",
  checkError: "Test sa nepodaril. Skús to znova.",
  tryAgain: "Skúsiť znova",

  // 5. Result sheet
  resultsTitle: "Čo sa stalo",
  fromYou: "Toto mám od teba:",
  teachAgain: "Nauč ma to znova",
  nobodyTaught: (concept: string) => `To ma nikto nenaučil: ${concept}`,
  teachMe: "Nauč ma to",
  close: "Zavrieť",
  rowCorrect: "Správne",
  rowWrong: "Zle",
  rowUnknown: "Nevedela",
  catChose: "Vybrala som:",
};

export type Strings = typeof sk;
