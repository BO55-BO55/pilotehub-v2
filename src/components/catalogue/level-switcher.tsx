"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { GradeRow } from "@/components/catalogue/cards";
import { chipClasses } from "@/components/ui/chip";

export type LevelOption = {
  code: string;
  name: string;
  grades: Array<{ slug: string; name: string; subtitle: string }>;
};

type Labels = { levels: string; selectGrade: string; noGrades: string };

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * Figma "Mobile / 02 Explorer": level chips (Middle School / High School) switching the
 * grade list below. Implemented as an ARIA tab list (arrow keys move between levels).
 * Every level is rendered on the server, so the page stays static and works without
 * JavaScript; `?level=secondaire` (Accueil's level cards) picks the tab after hydration.
 */
export function LevelSwitcher({ levels, labels }: { levels: LevelOption[]; labels: Labels }) {
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("level");
    const index = levels.findIndex((level) => level.code === requested);
    // Syncs from the URL once after hydration (the server always renders the first level).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (index > 0) setSelected(index);
  }, [levels]);

  function select(index: number) {
    setSelected(index);
    document.getElementById(`level-tab-${levels[index].code}`)?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      select(event.key === "Home" ? 0 : levels.length - 1);
      return;
    }
    const step = STEPS[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const horizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
    const direction = horizontal && document.dir === "rtl" ? -step : step;
    select((selected + direction + levels.length) % levels.length);
  }

  return (
    <>
      <div role="tablist" aria-label={labels.levels} className="flex flex-wrap gap-2">
        {levels.map((level, index) => {
          const active = index === selected;
          return (
            <button
              key={level.code}
              id={`level-tab-${level.code}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`level-panel-${level.code}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setSelected(index)}
              onKeyDown={onKeyDown}
              className={chipClasses(active)}
            >
              {level.name}
            </button>
          );
        })}
      </div>

      {levels.map((level, index) => (
        <section
          key={level.code}
          id={`level-panel-${level.code}`}
          role="tabpanel"
          aria-labelledby={`level-tab-${level.code}`}
          hidden={index !== selected}
          className="flex flex-col gap-3"
        >
          <h2 className="eyebrow">{labels.selectGrade}</h2>
          {level.grades.length === 0 ? (
            <p className="text-body-s text-ink-600">{labels.noGrades}</p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {level.grades.map((grade) => (
                <li key={grade.slug}>
                  <GradeRow href={`/explorer/${grade.slug}`} title={grade.name} subtitle={grade.subtitle} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}
