import { ChevronDown } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import type { FaqItem } from "@/lib/catalogue/types";

/**
 * Figma "Mobile / 10 FAQ": expandable items. Open = sky/50 fill with a sky/200 border and the
 * chevron turned up; closed = white with a hairline border. Native <details> gives keyboard
 * and screen-reader support without JavaScript. The first answer starts open, as designed.
 */
export function FaqList({ items }: { items: FaqItem[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item, index) => (
        <li key={item.id}>
          <details
            open={index === 0}
            className="group rounded-card border border-line bg-white p-4 open:border-sky-200 open:bg-sky-50"
          >
            <summary className="-m-4 flex cursor-pointer list-none items-center gap-3 rounded-card p-4 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1 text-h3 text-ink-900">{item.question}</span>
              <Icon
                icon={ChevronDown}
                size={22}
                className="text-ink-600 transition-transform group-open:rotate-180"
              />
            </summary>
            <p className="mt-2 whitespace-pre-line text-body text-ink-600">{item.answer}</p>
          </details>
        </li>
      ))}
    </ul>
  );
}
