/** Every student-facing string. The student UI is Slovak only. */
export const sk = {
  appName: "Nauč mačku",
  tagline: "Tvoja mačka nevie nič. Nauč ju.",

  // 1. Name your cat
  nameQuestion: "Ako sa bude volať?",
  namePlaceholder: "napr. Mica",
  start: "Začať",
  gradeQuestion: "Ktorý ročník?",
  grades: [
    { level: "younger", label: "5. – 7. ročník ZŠ" },
    { level: "older", label: "8. – 9. ročník ZŠ" },
    { level: "advanced", label: "Stredná škola" },
  ] as const,

  // 2. Home
  startTeaching: "Začať učiť",

  // 2b. Topics
  subjects: { biology: "Biológia", iot: "Internet vecí", programming: "Programovanie" } as Record<string, string>,
  subjectsTitle: "Predmety",
  topicsTitle: "Témy",
  openTopics: (n: number) => (n === 1 ? "1 téma" : n >= 2 && n <= 4 ? `${n} témy` : `${n} tém`),
  gradeBadge: (grade: number) => `Známka ${grade}`,
  topicStart: "Štart",
  addTopic: "+ Pridaj",
  moreTopics: "Ďalšie témy",
  comingSoon: "Čoskoro",
  moreTopicList: ["Bunka", "Dýchanie rastlín", "Potravové reťazce", "Kolobeh vody"],

  // 2c. Path
  stepKicker: (n: number) => `Krok ${n}`,
  teachStep: "Učiť",
  repeatStep: "Zopakovať",

  // Exam hall
  examHallTitle: "Záverečná skúška",
  examHallInfo: (n: number, name: string) => `${n} otázok · ${name} odpovedá len zo zošita. Pomôcť jej už nemôžeš.`,
  examStart: "Štart",
  examLocked: "Najprv dokonči všetky kroky",
  examNotReady: "Skúška ešte nie je pripravená.",

  // Path
  topicTitle: "Fotosyntéza",
  streak: "Séria dní",
  finalExam: "Záverečná skúška",
  examTitle: (topic: string) => `Záverečná skúška: ${topic}`,
  share: "Zdieľať",
  shareHeadline: (name: string, passed: boolean) => `${name} ${passed ? "zložila" : "písala"} záverečnú skúšku`,
  shareStreak: (days: number) => `Séria: ${days} ${days === 1 ? "deň" : days >= 2 && days <= 4 ? "dni" : "dní"}`,
  shareError: "Obrázok sa nepodaril. Skús to znova.",
  notebook: "Zošit",
  locked: "Zamknuté",
  stepLabel: (n: number) => `Krok ${n}`,

  // 3. Teach
  readFirst: "Najprv si prečítaj",
  reminder: "Pripomienka",
  understood: "Rozumiem",
  remindMe: "Pripomeň mi",
  writingDown: "Zapisujem si:",
  inputPlaceholder: "Vysvetli to mačke…",
  send: "Poslať",
  mic: "Diktovať",
  micStop: "Zastaviť",
  testMe: "Otestuj ma!",
  skip: "Preskočiť",
  slotProgress: (done: number, all: number) => `Otázky: ${done} z ${all}`,
  back: "Späť",
  catThinking: "Hmm…",

  // Cat lines (voice from docs/GAME.md)
  dizzy: "Príliš veľa veľkých slov naraz. Zatočila sa mi hlava. Povedz to po svojom?",
  gotIt: "Zapísané.",
  emptyMessage: "Hm? Nič som nepočula.",
  stepLocked: "Tam ešte nemôžeme. Najprv tento krok.",
  networkError: "Niečo sa pokazilo. Skús to znova.",

  // 6. Notebook
  notebookTitle: "Mačací zošit",
  yourWords: (text: string) => `Tvoje slová: '${text}'`,
  lockedPage: "???",
  emptyPage: "Zatiaľ prázdne.",
  skippedSlot: "(preskočené)",

  // 4. Quick check / graded paper
  checkRunning: (name: string) => `${name} píše test…`,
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
  nobodyAnswered: "Na toto mi nikto neodpovedal:",
  thanksTo: (text: string) => `Vďaka tebe: '${text}'`,
  teachMe: "Nauč ma to",
  close: "Zavrieť",
  rowCorrect: "Správne",
  rowWrong: "Zle",
  rowUnknown: "Nevedela",
  catChose: "Vybrala som:",

  // 8. Leaderboard (TASK8)
  leaderboard: "Rebríček",
  leaderboardTitle: (className: string) => `Rebríček triedy · ${className}`,
  boardTabWeek: "Tento týždeň",
  boardTabStreak: "Séria",
  boardTabSchool: "Škola",
  boardSoon: "Čoskoro",
  boardWeekValue: (n: number) => `${n} ${n === 1 ? "krok" : n >= 2 && n <= 4 ? "kroky" : "krokov"}`,
  boardStreakValue: (n: number) => `${n} ${n === 1 ? "deň" : n >= 2 && n <= 4 ? "dni" : "dní"}`,
  boardShowMe: "Zobraziť ma v rebríčku",
  boardMyPlace: (rank: number) => `Tvoje miesto: ${rank}.`,
  boardOnlyYou: "(vidíš ho len ty)",
  boardYou: "ty",
  boardEmpty: "Zatiaľ tu nikto nie je.",
  notInClass: "Zatiaľ nie si v triede.",
  assignmentLine: (topic: string, due: string) => `Úloha: ${topic} · do ${due}`,
};

export type Strings = typeof sk;
