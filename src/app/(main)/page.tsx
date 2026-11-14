import { BookOpen, ClipboardList, Info, CircleHelp, Pencil } from "lucide-react";
import { ListCard, ListRowLink } from "@/components/features/list-rows";
import { PageShell } from "@/components/layout/page-shell";
import { SearchBar } from "@/components/layout/search-bar";
import { TopBarHome } from "@/components/layout/top-bar";
import { SectionHeader } from "@/components/ui/surfaces";
import { getDictionary } from "@/i18n";

/**
 * Accueil (Figma "Mobile / 01 Accueil").
 * Phase 1 renders the sections that need no data. Database-driven sections
 * (levels, exams to practice, community figures, rating) arrive in Phase 3;
 * nothing here is a hard-coded statistic or document.
 */
export default function HomePage() {
  const t = getDictionary();
  return (
    <>
      <TopBarHome />
      <PageShell className="flex flex-col gap-7">
        <section aria-labelledby="home-title" className="flex flex-col gap-2 pt-2">
          <h1 id="home-title" className="text-h1 text-ink-900">
            {t.home.title}
          </h1>
          <p className="text-body text-ink-600">{t.home.lead}</p>
        </section>

        <SearchBar />

        <section aria-labelledby="what-to-study" className="flex flex-col gap-3">
          <SectionHeader overline={t.home.whatToStudy} id="what-to-study" />
          <ListCard>
            <ListRowLink href="/explorer?category=courses" icon={BookOpen} tile title={t.home.courses} subtitle={t.home.coursesHint} />
            <ListRowLink href="/explorer?category=exercises" icon={Pencil} tile title={t.home.exercises} subtitle={t.home.exercisesHint} />
            <ListRowLink href="/explorer?category=exams" icon={ClipboardList} tile title={t.home.exams} subtitle={t.home.examsHint} />
          </ListCard>
        </section>

        <ListCard>
          <ListRowLink href="/faq" icon={CircleHelp} title={t.home.faq} />
          <ListRowLink href="/about" icon={Info} title={t.home.about} />
        </ListCard>

        <p className="text-center text-caption text-ink-600">{t.brand.promise}</p>
      </PageShell>
    </>
  );
}
