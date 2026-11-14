-- Reference taxonomy of the Tunisian system (structure, not content).
--
-- English names follow the live site and the 2.0 Figma screens (7th–9th Grade, Freshman,
-- Sophomore, Junior). The 4th secondary year (Baccalaureate) is added because the product
-- covers students up to the Bac. Display names are editable by administrators; codes are stable.

insert into public.cycles (code, name_en, name_fr, name_ar, sort_order) values
  ('base', 'Middle School', 'Enseignement de base', 'التعليم الأساسي', 1),
  ('secondaire', 'High School', 'Enseignement secondaire', 'التعليم الثانوي', 2);

insert into public.grades (cycle_id, code, slug, name_en, name_fr, name_ar, has_sections, sort_order)
select c.id, g.code, g.slug, g.name_en, g.name_fr, g.name_ar, g.has_sections, g.sort_order
from (values
  ('base', '7b', '7th-grade', '7th Grade', '7ème année de base', 'السنة السابعة أساسي', false, 1),
  ('base', '8b', '8th-grade', '8th Grade', '8ème année de base', 'السنة الثامنة أساسي', false, 2),
  ('base', '9b', '9th-grade', '9th Grade', '9ème année de base', 'السنة التاسعة أساسي', false, 3),
  ('secondaire', '1s', 'freshman', 'Freshman', '1ère année secondaire', 'السنة الأولى ثانوي', false, 4),
  ('secondaire', '2s', 'sophomore', 'Sophomore', '2ème année secondaire', 'السنة الثانية ثانوي', true, 5),
  ('secondaire', '3s', 'junior', 'Junior', '3ème année secondaire', 'السنة الثالثة ثانوي', true, 6),
  ('secondaire', '4s', 'baccalaureate', 'Baccalaureate', '4ème année secondaire (Bac)', 'السنة الرابعة ثانوي (باكالوريا)', true, 7)
) as g(cycle_code, code, slug, name_en, name_fr, name_ar, has_sections, sort_order)
join public.cycles c on c.code = g.cycle_code;

insert into public.sections (code, name_en, name_fr, name_ar, sort_order) values
  ('sciences', 'Sciences', 'Sciences', 'علوم', 1),
  ('lettres', 'Arts', 'Lettres', 'آداب', 2),
  ('eco_services', 'Economics & Services', 'Économie et Services', 'اقتصاد وخدمات', 3),
  ('tech_info', 'IT Technologies', 'Technologies de l''informatique', 'تكنولوجيا الإعلامية', 4),
  ('maths', 'Mathematics', 'Mathématiques', 'رياضيات', 5),
  ('sciences_exp', 'Experimental Sciences', 'Sciences expérimentales', 'علوم تجريبية', 6),
  ('eco_gestion', 'Economics & Management', 'Économie et Gestion', 'اقتصاد وتصرف', 7),
  ('sciences_tech', 'Technical Sciences', 'Sciences techniques', 'علوم تقنية', 8),
  ('sciences_info', 'Computer Science', 'Sciences de l''informatique', 'علوم الإعلامية', 9),
  ('sport', 'Sport', 'Sport', 'رياضة', 10);

insert into public.grade_sections (grade_id, section_id)
select g.id, s.id
from public.grades g
join public.sections s on
  (g.code = '2s' and s.code in ('sciences', 'lettres', 'eco_services', 'tech_info', 'sport'))
  or (g.code in ('3s', '4s') and s.code in ('lettres', 'maths', 'sciences_exp', 'eco_gestion', 'sciences_tech', 'sciences_info', 'sport'));

-- The 14 subjects used by the live site.
insert into public.subjects (code, slug, name_en, name_fr, name_ar, glyph, sort_order) values
  ('arabic', 'arabic', 'Arabic', 'Arabe', 'العربية', 'ع', 1),
  ('french', 'french', 'French', 'Français', 'الفرنسية', 'Fr', 2),
  ('english', 'english', 'English', 'Anglais', 'الإنجليزية', 'En', 3),
  ('math', 'math', 'Math', 'Mathématiques', 'الرياضيات', '∑', 4),
  ('physics', 'physics', 'Physics', 'Sciences physiques', 'العلوم الفيزيائية', null, 5),
  ('science', 'science', 'Science', 'Sciences de la vie et de la Terre', 'علوم الحياة والأرض', null, 6),
  ('technology', 'technology', 'Technology', 'Technologie', 'التكنولوجيا', null, 7),
  ('computer_science', 'computer-science', 'Computer Science', 'Informatique', 'الإعلامية', null, 8),
  ('islamic_education', 'islamic-education', 'Islamic Education', 'Éducation islamique', 'التربية الإسلامية', null, 9),
  ('civic_education', 'civic-education', 'Civic Education', 'Éducation civique', 'التربية المدنية', null, 10),
  ('geography', 'geography', 'Geography', 'Géographie', 'الجغرافيا', null, 11),
  ('history', 'history', 'History', 'Histoire', 'التاريخ', null, 12),
  ('philosophy', 'philosophy', 'Philosophy', 'Philosophie', 'الفلسفة', null, 13),
  ('optional_language', 'optional-language', 'Optional Language', 'Langue optionnelle', 'اللغة الاختيارية', null, 14);

-- Curriculum mapping from the live site: 7th grade → Sophomore use the middle-school list;
-- Junior uses the junior list (Philosophy and Optional Language instead of Technology and
-- Civic Education). The Baccalaureate year reuses the junior list until refined per section.
insert into public.curriculum (grade_id, subject_id, sort_order)
select g.id, s.id, s.sort_order
from public.grades g
join public.subjects s on
  (g.code in ('7b', '8b', '9b', '1s', '2s') and s.code in
    ('arabic', 'french', 'english', 'math', 'physics', 'science', 'technology', 'computer_science',
     'islamic_education', 'civic_education', 'geography', 'history'))
  or (g.code in ('3s', '4s') and s.code in
    ('arabic', 'french', 'english', 'math', 'physics', 'science', 'optional_language', 'computer_science',
     'islamic_education', 'philosophy', 'geography', 'history'));

insert into public.categories (code, name_en, name_fr, name_ar, sort_order) values
  ('courses', 'Courses', 'Cours', 'دروس', 1),
  ('exercises', 'Exercises', 'Exercices', 'تمارين', 2),
  ('exams', 'Exams', 'Examens', 'امتحانات', 3);

insert into public.document_types (category_id, code, name_en, name_fr, name_ar, sort_order)
select c.id, t.code, t.name_en, t.name_fr, t.name_ar, t.sort_order
from (values
  ('courses', 'course', 'Course', 'Cours', 'درس', 1),
  ('courses', 'summary', 'Summary', 'Résumé', 'ملخص', 2),
  ('exercises', 'exercise_series', 'Exercise series', 'Série d''exercices', 'سلسلة تمارين', 3),
  ('exams', 'devoir_controle', 'Progress test', 'Devoir de contrôle', 'فرض مراقبة', 4),
  ('exams', 'devoir_synthese', 'End-of-term exam', 'Devoir de synthèse', 'فرض تأليفي', 5),
  ('exams', 'national_exam', 'National exam', 'Examen national', 'امتحان وطني', 6),
  ('exams', 'correction', 'Correction', 'Corrigé', 'إصلاح', 7)
) as t(category_code, code, name_en, name_fr, name_ar, sort_order)
join public.categories c on c.code = t.category_code;
