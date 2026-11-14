import { BadgeCheck, Ban, CircleCheck, CircleX, Clock, GraduationCap, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Icon } from "./icon";

/**
 * Figma "Role badge" (Student · Verified professor · Administrator) and
 * "Status chip" (Pending · Approved · Rejected · Suspended).
 * Rule from Figma: always icon + text, never colour alone. 28 px tall.
 */
function Pill({ icon, label, tone }: { icon: LucideIcon; label: string; tone: string }) {
  return (
    <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-pill px-2.5 text-caption font-semibold", tone)}>
      <Icon icon={icon} size={16} />
      {label}
    </span>
  );
}

export type Role = "student" | "professor" | "admin";

const roleSpec: Record<Role, { icon: LucideIcon; label: string; tone: string }> = {
  student: { icon: GraduationCap, label: "Student", tone: "bg-sky-100 text-blue-700" },
  professor: { icon: BadgeCheck, label: "Verified professor", tone: "bg-success-50 text-success-600" },
  admin: { icon: ShieldCheck, label: "Administrator", tone: "bg-ink-900 text-white" },
};

export function RoleBadge({ role }: { role: Role }) {
  return <Pill {...roleSpec[role]} />;
}

export type Status = "pending" | "approved" | "rejected" | "suspended";

const statusSpec: Record<Status, { icon: LucideIcon; label: string; tone: string }> = {
  pending: { icon: Clock, label: "Pending", tone: "bg-sky-100 text-blue-700" },
  approved: { icon: CircleCheck, label: "Approved", tone: "bg-success-50 text-success-600" },
  rejected: { icon: CircleX, label: "Rejected", tone: "bg-danger-50 text-danger-600" },
  suspended: { icon: Ban, label: "Suspended", tone: "bg-line text-ink-600" },
};

export function StatusChip({ status, label }: { status: Status; label?: string }) {
  const spec = statusSpec[status];
  return <Pill {...spec} label={label ?? spec.label} />;
}
