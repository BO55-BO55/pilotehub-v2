import type { Metadata } from "next";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { DocumentList } from "@/components/catalogue/document-list";
import { LoadFailed } from "@/components/catalogue/load-failed";
import { RowsSkeleton } from "@/components/catalogue/skeletons";
import { PageShell } from "@/components/layout/page-shell";
import { SearchBar } from "@/components/layout/search-bar";
import { ButtonLink } from "@/components/ui/button";
import { ChipLink } from "@/components/ui/chip";
import { IconLink } from "@/components/ui/icon-button";
import { EmptyState, SectionHeader, Skeleton } from "@/components/ui/surfaces";
import { getI18n } from "@/i18n";
import { searchDocuments } from "@/lib/catalogue/queries";
import { CATEGORY_CODES, isCategoryCode, type CategoryCode } from "@/lib/catalogue/types";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.search, robots: { index: false } };
}

type Props = PageProps<"/[locale]/search">;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** Path (without a language prefix) of a search with this query and type filter. */
function searchHref(query: string, category: CategoryCode | null): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (category) params.set("category", category);
  const qs = params.toString();
  return qs ? `/search?${qs}` : "/search";
}

/** Search (Figma "Mobile / 06 Search" node 27:846 and "06b — no results" node 27:903). */
export default function SearchPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<SearchSkeleton />}>
      <SearchContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SearchContent({ searchParams }: Pick<Props, "searchParams">) {
  const { locale, t, path } = await getI18n();
  const params = await searchParams;
  const query = first(params.q).replace(/\s+/g, " ").trim().slice(0, 120);
  const requested = first(params.category);
  const category = isCategoryCode(requested) ? requested : null;
  // Lower-cased so equivalent searches share one cache entry (matching is case-insensitive).
  const result = await searchDocuments(locale, query.toLowerCase(), category);

  return (
    <PageShell bottomSpace="none" className="flex flex-col gap-4 lg:gap-6">
      <h1 className="sr-only lg:not-sr-only lg:text-display lg:text-ink-900">{t.nav.search}</h1>

      <div className="flex items-center gap-1 lg:max-w-2xl">
        <IconLink href={path("/")} icon={ChevronLeft} label={t.nav.back} flipInRtl className="-ms-2 shrink-0 lg:hidden" />
        <SearchBar
          variant="active"
          className="min-w-0 flex-1"
          defaultValue={query}
          autoFocus={!query}
          category={category ?? undefined}
          clearHref={query ? path(searchHref("", category)) : undefined}
        />
      </div>

      <div className="group/search flex flex-col gap-4 lg:gap-6">
        <nav aria-label={t.search.filters} className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0">
          <ul className="flex gap-2">
            <li>
              <ChipLink href={path(searchHref(query, null))} selected={category === null} pendingLabel={t.states.loading}>
                {t.search.all}
              </ChipLink>
            </li>
            {CATEGORY_CODES.map((code) => (
              <li key={code}>
                <ChipLink
                  href={path(searchHref(query, code))}
                  selected={category === code}
                  pendingLabel={t.states.loading}
                >
                  {t.categories[code].label}
                </ChipLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="transition-opacity group-has-[[data-link-pending]]/search:opacity-50">
          {!result.ok ? (
            <LoadFailed failure={result} />
          ) : result.data.length === 0 ? (
            query ? (
              <EmptyState
                asset="search-36"
                title={t.search.noResultsTitle(query)}
                body={t.search.noResultsBody}
                className="py-14"
                action={
                  <ButtonLink href={path("/explorer")} variant="tonal">
                    {t.search.browseByGrade}
                  </ButtonLink>
                }
              />
            ) : (
              <EmptyState asset="book-open-36" title={t.search.nothingYetTitle} body={t.search.nothingYetBody} />
            )
          ) : (
            <section aria-labelledby="results" className="flex flex-col gap-4">
              <SectionHeader overline={query ? t.search.resultsFor(query) : t.search.recent} id="results" />
              <DocumentList documents={result.data} labelledBy="results" />
            </section>
          )}
        </div>
      </div>
    </PageShell>
  );
}

function SearchSkeleton() {
  return (
    <div className="mx-auto flex w-full flex-col gap-4 px-4 pt-2 md:max-w-2xl md:px-6 lg:max-w-6xl lg:px-8 lg:pt-8">
      <Skeleton className="h-control rounded-field lg:max-w-2xl" />
      <div className="flex gap-2">
        {["w-16", "w-24", "w-24", "w-20"].map((width, i) => (
          <Skeleton key={i} className={`h-chip rounded-pill ${width}`} />
        ))}
      </div>
      <RowsSkeleton count={4} />
    </div>
  );
}
