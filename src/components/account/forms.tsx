"use client";

import Link from "next/link";
import { useActionState, useSyncExternalStore, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button, ButtonLink, Spinner } from "@/components/ui/button";
import { InputField } from "@/components/ui/field";
import type { Dictionary } from "@/i18n/dictionary";
import { type AccountError, type AccountFormState, fill, IDLE, PASSWORD_MAX, PASSWORD_MIN } from "@/lib/accounts/form-state";
import { cn } from "@/lib/utils";

/**
 * Student account forms. Each posts to a Server Action (src/lib/accounts/actions.ts), which answers
 * with the next page or with this form's state.
 *
 * They need JavaScript, like the rest of the site (content inside <Suspense> is revealed by script).
 * The submit button stays disabled until the form has hydrated: a form sent before that would go out
 * as a plain HTML post, which Next.js refuses for these actions with a bare error page.
 *
 * Accessibility: every input has a visible label and the right `autocomplete`; an error about one
 * field is announced under that field (aria-invalid + aria-describedby); any other error, and the
 * "check your e-mail" confirmation, are announced in a live region at the top of the form.
 */

type Messages = Dictionary["account"];
type Action = (state: AccountFormState, form: FormData) => Promise<AccountFormState>;

const EMAIL_ERRORS: AccountError[] = ["email_invalid"];
const PASSWORD_ERRORS: AccountError[] = ["password_short", "weak_password", "same_password"];

function errorOf(state: AccountFormState): AccountError | null {
  return state.status === "error" ? state.error : null;
}

const subscribeNever = () => () => {};

function SubmitButton({ label, working, variant }: { label: string; working: string; variant?: "primary" | "ghost" }) {
  const { pending } = useFormStatus();
  // False in the server HTML and while hydrating, true once React runs (see the note at the top).
  const ready = useSyncExternalStore(subscribeNever, () => true, () => false);
  return (
    <Button type="submit" variant={variant} block disabled={!ready || pending} aria-disabled={!ready || pending}>
      {pending ? (
        <>
          <Spinner />
          {working}
        </>
      ) : (
        label
      )}
    </Button>
  );
}

/** The live region at the top of a form: a general error, or a notice passed by the page. */
function FormMessage({ error, notice, t }: { error: AccountError | null; notice?: string | null; t: Messages }) {
  const text = error ? t.errors[error] : notice;
  return (
    <div aria-live="polite" role={error ? "alert" : "status"}>
      {text ? (
        <p
          className={cn(
            "rounded-control px-4 py-3 text-body-s",
            error ? "bg-danger-50 text-danger-600" : "bg-success-50 text-ink-900",
          )}
        >
          {text}
        </p>
      ) : null}
    </div>
  );
}

function SentPanel({ title, body }: { title: string; body: string }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-2 rounded-card border border-line bg-sky-50 p-5">
      <h2 className="text-h3 text-ink-900">{title}</h2>
      <p className="text-body text-ink-600">{body}</p>
    </div>
  );
}

function FormFooter({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 text-body-s text-ink-600">{children}</div>;
}

const linkClass = "font-semibold text-blue-600 underline-offset-4 hover:underline focus-visible:underline";

export function SignInForm({
  action,
  t,
  next,
  notice,
  signUpHref,
  forgotHref,
}: {
  action: Action;
  t: Messages;
  next: string | null;
  notice?: string | null;
  signUpHref: string;
  forgotHref: string;
}) {
  const [state, formAction] = useActionState(action, IDLE);
  const error = errorOf(state);
  return (
    <form action={formAction} className="flex flex-col gap-5" aria-label={t.signInTitle}>
      <FormMessage error={error} notice={notice} t={t} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <InputField
        label={t.email}
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.status === "error" ? state.email : undefined}
      />
      <InputField label={t.password} name="password" type="password" autoComplete="current-password" required />
      <SubmitButton label={t.signInButton} working={t.working} />
      <FormFooter>
        <Link href={forgotHref} className={linkClass}>
          {t.forgotLink}
        </Link>
        <p>
          {t.noAccount}{" "}
          <Link href={signUpHref} className={linkClass}>
            {t.signUpTitle}
          </Link>
        </p>
      </FormFooter>
    </form>
  );
}

export function SignUpForm({ action, t, signInHref }: { action: Action; t: Messages; signInHref: string }) {
  const [state, formAction] = useActionState(action, IDLE);
  if (state.status === "sent") return <SentPanel title={t.sentSignUpTitle} body={fill(t.sentSignUp, { email: state.email })} />;
  const error = errorOf(state);
  const general = error && !EMAIL_ERRORS.includes(error) && !PASSWORD_ERRORS.includes(error) && error !== "password_mismatch" ? error : null;
  return (
    <form action={formAction} className="flex flex-col gap-5" aria-label={t.signUpTitle}>
      <FormMessage error={general} t={t} />
      <InputField
        label={t.email}
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.status === "error" ? state.email : undefined}
        error={error && EMAIL_ERRORS.includes(error) ? t.errors[error] : undefined}
      />
      <InputField
        label={t.password}
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        hint={t.passwordHint}
        error={error && PASSWORD_ERRORS.includes(error) ? t.errors[error] : undefined}
      />
      <InputField
        label={t.passwordConfirm}
        name="password_confirm"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        error={error === "password_mismatch" ? t.errors.password_mismatch : undefined}
      />
      <SubmitButton label={t.signUpButton} working={t.working} />
      <FormFooter>
        <p>
          {t.haveAccount}{" "}
          <Link href={signInHref} className={linkClass}>
            {t.signInTitle}
          </Link>
        </p>
      </FormFooter>
    </form>
  );
}

export function ForgotPasswordForm({ action, t, signInHref }: { action: Action; t: Messages; signInHref: string }) {
  const [state, formAction] = useActionState(action, IDLE);
  if (state.status === "sent") return <SentPanel title={t.sentResetTitle} body={fill(t.sentReset, { email: state.email })} />;
  const error = errorOf(state);
  return (
    <form action={formAction} className="flex flex-col gap-5" aria-label={t.forgotTitle}>
      <FormMessage error={error && !EMAIL_ERRORS.includes(error) ? error : null} t={t} />
      <InputField
        label={t.email}
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.status === "error" ? state.email : undefined}
        error={error && EMAIL_ERRORS.includes(error) ? t.errors[error] : undefined}
      />
      <SubmitButton label={t.forgotButton} working={t.working} />
      <FormFooter>
        <Link href={signInHref} className={linkClass}>
          {t.signInTitle}
        </Link>
      </FormFooter>
    </form>
  );
}

export function ResetPasswordForm({ action, t }: { action: Action; t: Messages }) {
  const [state, formAction] = useActionState(action, IDLE);
  const error = errorOf(state);
  return (
    <form action={formAction} className="flex flex-col gap-5" aria-label={t.resetTitle}>
      <FormMessage error={error && !PASSWORD_ERRORS.includes(error) && error !== "password_mismatch" ? error : null} t={t} />
      <InputField
        label={t.passwordNew}
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        hint={t.passwordHint}
        error={error && PASSWORD_ERRORS.includes(error) ? t.errors[error] : undefined}
      />
      <InputField
        label={t.passwordConfirm}
        name="password_confirm"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        error={error === "password_mismatch" ? t.errors.password_mismatch : undefined}
      />
      <SubmitButton label={t.resetButton} working={t.working} />
    </form>
  );
}

export function SignOutForm({ action, label, working }: { action: () => Promise<void>; label: string; working: string }) {
  return (
    <form action={action}>
      <SubmitButton label={label} working={working} variant="ghost" />
    </form>
  );
}

// Onboarding ----------------------------------------------------------------------------------------

export type ChoiceOption = { value: string; label: string; detail: string };

/** A radio card: the whole card is the label; the native radio keeps keyboard and screen-reader behaviour. */
function RadioCard({ name, option, defaultChecked }: { name: string; option: ChoiceOption; defaultChecked: boolean }) {
  return (
    <label
      className={cn(
        "flex min-h-control cursor-pointer items-center gap-3 rounded-control border border-line bg-white px-4 py-3",
        "transition-colors hover:border-blue-600 has-[:checked]:border-blue-600 has-[:checked]:bg-sky-50",
        "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-sky-200",
      )}
    >
      <input
        type="radio"
        name={name}
        value={option.value}
        defaultChecked={defaultChecked}
        required
        className="size-5 shrink-0 accent-blue-600"
      />
      <span className="flex min-w-0 flex-col">
        <span className="text-body font-semibold text-ink-900">{option.label}</span>
        <span className="text-caption text-ink-600">{option.detail}</span>
      </span>
    </label>
  );
}

function ChoiceForm({
  action,
  t,
  name,
  legend,
  options,
  selected,
  hidden,
  submitLabel,
  footer,
}: {
  action: Action;
  t: Messages;
  name: string;
  legend: string;
  options: ChoiceOption[];
  selected: string | null;
  hidden: Record<string, string>;
  submitLabel: string;
  footer?: ReactNode;
}) {
  const [state, formAction] = useActionState(action, IDLE);
  const error = errorOf(state);
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <FormMessage error={error} t={t} />
      {Object.entries(hidden).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <fieldset className="flex flex-col gap-3" aria-invalid={error ? true : undefined}>
        <legend className="mb-3 text-label text-ink-900">{legend}</legend>
        <div className="grid gap-3 md:grid-cols-2">
          {options.map((option) => (
            <RadioCard key={option.value} name={name} option={option} defaultChecked={option.value === selected} />
          ))}
        </div>
      </fieldset>
      <SubmitButton label={submitLabel} working={t.working} />
      {footer}
    </form>
  );
}

export function GradeStepForm({
  action,
  t,
  grades,
  selected,
  next,
}: {
  action: Action;
  t: Messages;
  grades: ChoiceOption[];
  selected: string | null;
  next: string | null;
}) {
  return (
    <ChoiceForm
      action={action}
      t={t}
      name="grade"
      legend={t.gradeLegend}
      options={grades}
      selected={selected}
      hidden={next ? { next } : {}}
      submitLabel={t.continue}
    />
  );
}

export function SectionStepForm({
  action,
  t,
  grade,
  gradeName,
  sections,
  selected,
  next,
  otherGradeHref,
}: {
  action: Action;
  t: Messages;
  grade: string;
  gradeName: string;
  sections: ChoiceOption[];
  selected: string | null;
  next: string | null;
  otherGradeHref: string;
}) {
  return (
    <ChoiceForm
      action={action}
      t={t}
      name="section"
      legend={fill(t.sectionLegend, { grade: gradeName })}
      options={sections}
      selected={selected}
      hidden={{ grade, ...(next ? { next } : {}) }}
      submitLabel={t.save}
      footer={
        <ButtonLink href={otherGradeHref} variant="ghost" block>
          {t.otherGrade}
        </ButtonLink>
      }
    />
  );
}
