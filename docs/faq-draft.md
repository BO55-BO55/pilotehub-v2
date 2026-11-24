# FAQ draft (French and English) — for review

**Status: not published.** Nothing here has been written to Supabase. The project has a single
Supabase project (`pilotehub-v2-dev`) that the Vercel Production deployment can read too, and some
answers describe features (the in-site reader, the language switch, sections) that exist on the
feature branch but not yet in Production. Publish after review and after those features are live.

## Source and assumptions

- **Instagram:** not used. The project does not name a Lycée Pilote Ariana Instagram account anywhere
  (no link in the code, docs, Figma-derived copy, database or settings), so no account was guessed and
  nothing school-specific is claimed. Send the exact URL if you want school-specific entries; only
  what is publicly visible on that page would be used, without logging in.
- **Everything below is about how Pilotehub+ works**, taken from the site's own copy and behaviour:
  the free / no-ads / no-account statement is the site's tagline and current design; the three tabs,
  trimester and type filters, the reader's controls, the FR / EN switch and the section choice are
  what the pages do.
- **Assumptions (cautious wording used):** (1) "not every subject has documents yet" is inferred from
  the empty-state message ("Contenu bientôt disponible"); (2) the section answer says "in some
  grades" because which grades have sections depends on the curriculum data, which has no sectioned
  rows yet; (3) the example section names are real rows of the `sections` table.
- No admissions rules, fees, dates, contact details or school policies appear anywhere.

## Entries

### 1. Qu'est-ce que Pilotehub+ ? / What is Pilotehub+?

**FR** — Pilotehub+ est une bibliothèque gratuite de cours, d'exercices et d'examens pour les élèves tunisiens, classés par année et par matière. Il n'y a ni publicité ni abonnement, et il n'est pas nécessaire de créer un compte pour lire ou télécharger un document.

**EN** — Pilotehub+ is a free library of courses, exercises and exams for Tunisian students, organised by grade and subject. There are no ads and no subscriptions, and you do not need an account to read or download a document.

### 2. Comment trouver un document ? / How do I find a document?

**FR** — Va dans Explorer, choisis ton niveau, ton année (et ta section si on te la demande), puis ta matière : les documents sont répartis en trois onglets, Cours, Exercices et Examens. Tu peux aussi taper un mot du titre dans la barre de recherche.

**EN** — Go to Explore, choose your level, your grade (and your section if you are asked for one), then your subject: documents are split into three tabs, Courses, Exercises and Exams. You can also type a word from the title in the search bar.

### 3. Quelle est la différence entre Cours, Exercices et Examens ? / What is the difference between Courses, Exercises and Exams?

**FR** — Cours : leçons et résumés. Exercices : séries d'exercices pour s'entraîner. Examens : devoirs de contrôle, devoirs de synthèse, examens nationaux et corrigés. Chaque document indique son type.

**EN** — Courses: lessons and summaries. Exercises: practice problem sets. Exams: progress tests, end-of-term exams, national exams and corrections. Every document shows its type.

### 4. À quoi sert la section, et pourquoi dois-je en choisir une ? / What is the section for, and why do I have to choose one?

**FR** — Dans certaines années, chaque section (par exemple Mathématiques, Sciences expérimentales ou Sciences techniques) a ses propres matières et ses propres examens. Choisis la tienne pour ne voir que ce qui te concerne ; tu peux en changer à tout moment avec « Changer de section ». Si ton année n'a pas de section, tu passes directement aux matières.

**EN** — In some grades, each section (for example Mathematics, Experimental Sciences or Technical Sciences) has its own subjects and its own exams. Choose yours to see only what concerns you; you can change it at any time with “Change section”. If your grade has no sections, you go straight to the subjects.

### 5. Comment lire un PDF sans le télécharger ? / How do I read a PDF without downloading it?

**FR** — Ouvre le document et appuie sur « Lire le PDF ». Les boutons permettent de changer de page, de zoomer et d'ajuster à la largeur ; au clavier, ← et → changent de page, + et − zooment et 0 ajuste à la largeur. « Télécharger » enregistre le fichier sur ton appareil.

**EN** — Open the document and press “Read PDF”. The buttons let you change page, zoom and fit to width; on a keyboard, ← and → change page, + and − zoom and 0 fits the width. “Download” saves the file to your device.

### 6. Comment trouver l'examen d'un trimestre précis ? / How do I find the exam of a particular term?

**FR** — Sur l'onglet Examens, utilise les filtres Trimestre (1er, 2ème, 3ème) et Type d'examen (par exemple Contrôle ou Synthèse). Les examens dont le trimestre n'est pas indiqué sont regroupés sous « Trimestre non précisé ».

**EN** — On the Exams tab, use the Term filter (1st, 2nd, 3rd) and the Exam type filter (for example Progress test or End-of-term exam). Exams whose term is not specified are grouped under “Term not specified”.

### 7. Comment changer la langue du site ? / How do I change the language of the site?

**FR** — Utilise FR / EN en haut de la page : le menu, les noms des matières et des sections et les filtres changent de langue, et tu restes sur la même page. Le titre d'un document, lui, n'est pas traduit.

**EN** — Use FR / EN at the top of the page: the menu, the names of subjects and sections and the filters change language, and you stay on the same page. A document's own title is not translated.

### 8. Je ne vois aucun document pour ma matière. Est-ce normal ? / I can't see any document for my subject. Is that normal?

**FR** — C'est possible : toutes les matières n'ont pas encore de documents. Celles qui en ont indiquent leur nombre (sur la matière et sur les onglets) ; pour les autres, reviens plus tard ou essaie la recherche.

**EN** — It can happen: not every subject has documents yet. The ones that do show how many (on the subject and on the tabs); for the others, come back later or try the search.

### 9. Le PDF ne s'affiche pas dans le lecteur. Que faire ? / The PDF does not show in the reader. What can I do?

**FR** — Appuie sur « Télécharger le PDF » pour l'enregistrer, ou sur « Ouvrir dans un nouvel onglet » pour utiliser le lecteur de ton navigateur.

**EN** — Press “Download PDF” to save it, or “Open in a new tab” to use your browser's own viewer.

### 10. Comment garder une page ou la partager ? / How do I keep or share a page?

**FR** — Chaque page a sa propre adresse, qui contient la section, l'onglet et les filtres choisis. Copie le lien (ou utilise « Partager » sur un document) : la personne qui l'ouvre voit la même chose que toi.

**EN** — Every page has its own address, which includes the section, the tab and the filters you chose. Copy the link (or use “Share” on a document): whoever opens it sees what you see.

## To publish (after review)

The FAQ page shows the entries of the language being viewed (`faq_items.locale`), in `sort_order`,
only when `is_published` is true. Run once in the SQL editor of the right project:

```sql
insert into public.faq_items (locale, question, answer, sort_order, is_published) values
  ('fr', 'Qu''est-ce que Pilotehub+ ?', 'Pilotehub+ est une bibliothèque gratuite de cours, d''exercices et d''examens pour les élèves tunisiens, classés par année et par matière. Il n''y a ni publicité ni abonnement, et il n''est pas nécessaire de créer un compte pour lire ou télécharger un document.', 1, true),
  ('en', 'What is Pilotehub+?', 'Pilotehub+ is a free library of courses, exercises and exams for Tunisian students, organised by grade and subject. There are no ads and no subscriptions, and you do not need an account to read or download a document.', 1, true),
  ('fr', 'Comment trouver un document ?', 'Va dans Explorer, choisis ton niveau, ton année (et ta section si on te la demande), puis ta matière : les documents sont répartis en trois onglets, Cours, Exercices et Examens. Tu peux aussi taper un mot du titre dans la barre de recherche.', 2, true),
  ('en', 'How do I find a document?', 'Go to Explore, choose your level, your grade (and your section if you are asked for one), then your subject: documents are split into three tabs, Courses, Exercises and Exams. You can also type a word from the title in the search bar.', 2, true),
  ('fr', 'Quelle est la différence entre Cours, Exercices et Examens ?', 'Cours : leçons et résumés. Exercices : séries d''exercices pour s''entraîner. Examens : devoirs de contrôle, devoirs de synthèse, examens nationaux et corrigés. Chaque document indique son type.', 3, true),
  ('en', 'What is the difference between Courses, Exercises and Exams?', 'Courses: lessons and summaries. Exercises: practice problem sets. Exams: progress tests, end-of-term exams, national exams and corrections. Every document shows its type.', 3, true),
  ('fr', 'À quoi sert la section, et pourquoi dois-je en choisir une ?', 'Dans certaines années, chaque section (par exemple Mathématiques, Sciences expérimentales ou Sciences techniques) a ses propres matières et ses propres examens. Choisis la tienne pour ne voir que ce qui te concerne ; tu peux en changer à tout moment avec « Changer de section ». Si ton année n''a pas de section, tu passes directement aux matières.', 4, true),
  ('en', 'What is the section for, and why do I have to choose one?', 'In some grades, each section (for example Mathematics, Experimental Sciences or Technical Sciences) has its own subjects and its own exams. Choose yours to see only what concerns you; you can change it at any time with “Change section”. If your grade has no sections, you go straight to the subjects.', 4, true),
  ('fr', 'Comment lire un PDF sans le télécharger ?', 'Ouvre le document et appuie sur « Lire le PDF ». Les boutons permettent de changer de page, de zoomer et d''ajuster à la largeur ; au clavier, ← et → changent de page, + et − zooment et 0 ajuste à la largeur. « Télécharger » enregistre le fichier sur ton appareil.', 5, true),
  ('en', 'How do I read a PDF without downloading it?', 'Open the document and press “Read PDF”. The buttons let you change page, zoom and fit to width; on a keyboard, ← and → change page, + and − zoom and 0 fits the width. “Download” saves the file to your device.', 5, true),
  ('fr', 'Comment trouver l''examen d''un trimestre précis ?', 'Sur l''onglet Examens, utilise les filtres Trimestre (1er, 2ème, 3ème) et Type d''examen (par exemple Contrôle ou Synthèse). Les examens dont le trimestre n''est pas indiqué sont regroupés sous « Trimestre non précisé ».', 6, true),
  ('en', 'How do I find the exam of a particular term?', 'On the Exams tab, use the Term filter (1st, 2nd, 3rd) and the Exam type filter (for example Progress test or End-of-term exam). Exams whose term is not specified are grouped under “Term not specified”.', 6, true),
  ('fr', 'Comment changer la langue du site ?', 'Utilise FR / EN en haut de la page : le menu, les noms des matières et des sections et les filtres changent de langue, et tu restes sur la même page. Le titre d''un document, lui, n''est pas traduit.', 7, true),
  ('en', 'How do I change the language of the site?', 'Use FR / EN at the top of the page: the menu, the names of subjects and sections and the filters change language, and you stay on the same page. A document''s own title is not translated.', 7, true),
  ('fr', 'Je ne vois aucun document pour ma matière. Est-ce normal ?', 'C''est possible : toutes les matières n''ont pas encore de documents. Celles qui en ont indiquent leur nombre (sur la matière et sur les onglets) ; pour les autres, reviens plus tard ou essaie la recherche.', 8, true),
  ('en', 'I can''t see any document for my subject. Is that normal?', 'It can happen: not every subject has documents yet. The ones that do show how many (on the subject and on the tabs); for the others, come back later or try the search.', 8, true),
  ('fr', 'Le PDF ne s''affiche pas dans le lecteur. Que faire ?', 'Appuie sur « Télécharger le PDF » pour l''enregistrer, ou sur « Ouvrir dans un nouvel onglet » pour utiliser le lecteur de ton navigateur.', 9, true),
  ('en', 'The PDF does not show in the reader. What can I do?', 'Press “Download PDF” to save it, or “Open in a new tab” to use your browser''s own viewer.', 9, true),
  ('fr', 'Comment garder une page ou la partager ?', 'Chaque page a sa propre adresse, qui contient la section, l''onglet et les filtres choisis. Copie le lien (ou utilise « Partager » sur un document) : la personne qui l''ouvre voit la même chose que toi.', 10, true),
  ('en', 'How do I keep or share a page?', 'Every page has its own address, which includes the section, the tab and the filters you chose. Copy the link (or use “Share” on a document): whoever opens it sees what you see.', 10, true);
```

To change or hide an entry later: Table Editor → `faq_items` (set `is_published = false` to hide).
