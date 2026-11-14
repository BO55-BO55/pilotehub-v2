import { notFound } from "next/navigation";
import { Bookmark, BookOpen, Inbox, Info, Share2 } from "lucide-react";
import { Wordmark } from "@/components/brand/logo";
import { PageShell } from "@/components/layout/page-shell";
import { SearchBar } from "@/components/layout/search-bar";
import { TopBarPage } from "@/components/layout/top-bar";
import { RoleBadge, StatusChip } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { ChipButton, ChipRow } from "@/components/ui/chip";
import { InputField, SelectField } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { Card, EmptyState, Hint, SectionHeader, Skeleton } from "@/components/ui/surfaces";
import { Switch } from "@/components/ui/switch";

export const metadata = { title: "Design system", robots: { index: false } };

const swatches = [
  ["white", "#FFFFFF", "bg-white"],
  ["sky/50", "#F3F8FF", "bg-sky-50"],
  ["sky/100", "#E6F0FF", "bg-sky-100"],
  ["sky/200", "#CFE1FB", "bg-sky-200"],
  ["blue/600", "#1F63E0", "bg-blue-600"],
  ["blue/700", "#184FB8", "bg-blue-700"],
  ["ink/900", "#0E1A2B", "bg-ink-900"],
  ["ink/600", "#55657A", "bg-ink-600"],
  ["ink/400", "#8C99AB", "bg-ink-400"],
  ["line", "#E4EAF2", "bg-line"],
  ["success/600", "#17A673", "bg-success-600"],
  ["success/50", "#E3F6EE", "bg-success-50"],
  ["star", "#F5B301", "bg-star"],
  ["danger/600", "#E5484D", "bg-danger-600"],
] as const;

/**
 * Development-only reference of the implemented components, for side-by-side
 * comparison with Figma frame 24:350. Returns 404 in production builds.
 */
export default function DesignSystemPage() {
  if (process.env.NODE_ENV === "production" && process.env.SHOW_DESIGN_SYSTEM !== "1") notFound();
  return (
    <>
      <TopBarPage title="Design system" backHref="/" />
      <PageShell withBottomNav={false} className="flex flex-col gap-8 py-6">
        <Wordmark size="large" />

        <section className="flex flex-col gap-3">
          <SectionHeader overline="Colors" />
          <div className="grid grid-cols-3 gap-2">
            {swatches.map(([name, hex, cls]) => (
              <div key={name} className="overflow-hidden rounded-control border border-line">
                <div className={`h-10 ${cls}`} />
                <div className="p-2 text-caption">
                  <div className="font-semibold">{name}</div>
                  <div className="text-ink-600">{hex}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <SectionHeader overline="Typography" />
          <p className="text-display">Find your documents fast</p>
          <p className="text-h1">Choose your level</p>
          <p className="text-h2">9th Grade · Math</p>
          <p className="text-h3">Controle math 1</p>
          <p className="text-body">All courses, exercises and exams in one place.</p>
          <p className="text-body-s">Past &amp; mock exams</p>
          <p className="text-label">Download PDF</p>
          <p className="text-caption">9th Grade · Exam</p>
          <p className="eyebrow">Choose your level</p>
          <p lang="ar" dir="rtl" className="text-h2">
            محور العمل · أدوات الربط ومعانيها
          </p>
        </section>

        <section className="flex flex-col gap-3">
          <SectionHeader overline="Buttons" />
          <div className="grid grid-cols-3 gap-2">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="tonal">Tonal</Button>
            <Button disabled>Disabled</Button>
            <Button variant="secondary" disabled>
              Disabled
            </Button>
            <Button variant="tonal" loading>
              Saving
            </Button>
          </div>
          <div className="flex gap-2">
            <IconButton icon={Bookmark} label="Save" variant="outlined" />
            <IconButton icon={Bookmark} label="Saved" variant="outlined" pressed />
            <IconButton icon={Share2} label="Share" variant="outlined" />
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <SectionHeader overline="Chips" />
          <ChipRow label="Example filters">
            <ChipButton selected>All</ChipButton>
            <ChipButton>Middle School</ChipButton>
            <ChipButton>High School</ChipButton>
            <ChipButton>Exams</ChipButton>
          </ChipRow>
        </section>

        <section className="flex flex-col gap-3">
          <SectionHeader overline="Search and fields" />
          <SearchBar />
          <InputField label="Email" type="email" placeholder="name@email.com" />
          <InputField label="Password" type="password" placeholder="At least 8 characters" error="Password must contain at least 8 characters." />
          <SelectField
            label="Your level"
            optional
            placeholder="Choose a grade"
            options={[
              { value: "9b", label: "9th Grade" },
              { value: "1s", label: "Freshman" },
            ]}
          />
          <label className="flex items-center justify-between rounded-card border border-line px-4 py-3 text-label">
            Dark mode
            <Switch name="dark" />
          </label>
        </section>

        <section className="flex flex-col gap-3">
          <SectionHeader overline="Badges" />
          <div className="flex flex-wrap gap-2">
            <RoleBadge role="student" />
            <RoleBadge role="professor" />
            <RoleBadge role="admin" />
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusChip status="pending" />
            <StatusChip status="approved" />
            <StatusChip status="rejected" />
            <StatusChip status="suspended" />
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <SectionHeader overline="Surfaces and states" />
          <Card className="p-4">Card · 16 px radius, hairline, soft shadow</Card>
          <Hint icon={Info}>Looking for something specific? Use the search bar to find a document by title.</Hint>
          <Skeleton className="h-[74px]" />
          <EmptyState icon={BookOpen} title="Content coming soon." body="Check back later!" />
          <EmptyState icon={Inbox} title="Nothing saved yet" body="Tap the bookmark on any document to keep it here." />
        </section>
      </PageShell>
    </>
  );
}
