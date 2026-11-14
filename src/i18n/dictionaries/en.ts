/**
 * English interface strings. Copy comes from the Figma 2.0 screens where it exists.
 * Tab names (Accueil, Explorer, Bibliothèque, Compte) are kept as designed: they are
 * the product's section names, not translations.
 */
export const en = {
  brand: {
    name: "Pilotehub+",
    tagline: "Learn. Grow. Excel.",
    promise: "No ads. No subscriptions. Forever free.",
  },
  nav: {
    home: "Accueil",
    explore: "Explorer",
    library: "Bibliothèque",
    account: "Compte",
    mainLabel: "Main navigation",
    back: "Back",
    search: "Search",
  },
  search: {
    placeholder: "Search documents",
    label: "Search documents by title",
  },
  home: {
    title: "Welcome to Pilotehub+",
    lead: "All courses, exercises, and exams — organized by grade and subject — in one place.",
    chooseLevel: "Choose your level",
    whatToStudy: "What to study",
    courses: "Courses",
    coursesHint: "Lessons & resumes",
    exercises: "Exercises",
    exercisesHint: "Practice problems",
    exams: "Exams",
    examsHint: "Past & mock exams",
    faq: "FAQ",
    about: "About Pilotehub+",
  },
  states: {
    loading: "Loading…",
    errorTitle: "Something went wrong",
    errorBody: "Please try again. If the problem continues, come back a little later.",
    retry: "Try again",
    notFoundTitle: "Page not found",
    notFoundBody: "This page does not exist or has moved.",
    backHome: "Back to Accueil",
    notConfiguredTitle: "Service not configured",
    notConfiguredBody:
      "The library database is not connected in this environment. See README → Configuration.",
    comingSoonTitle: "Content coming soon.",
    comingSoonBody: "Check back later!",
  },
} as const;

export type Dictionary = typeof en;
