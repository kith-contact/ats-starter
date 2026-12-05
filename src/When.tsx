// A date as words: "3 days ago", with the exact date when the pointer rests on
// it. Every date on a card and in a person's view is drawn here, so there is
// one place to change how dates read.
//
// Kith ATS's own app shows the exact time in a small pop-up instead. That
// piece is not in the kits yet; when it is, render it here and nothing else
// has to change.
import type { ReactNode } from "react";
import { formatDate, formatRelativeLong } from "@epicbagel/saas-kit/lib/date-utils";
import { Text } from "@epicbagel/saas-kit/primitives/text";

interface WhenProps {
  value: string | null | undefined;
  /** Words before the date, such as "started ". */
  prefix?: ReactNode;
  tone?: "inherit" | "muted" | "subtle";
  size?: "inherit" | "xs" | "sm";
}

export function When({ value, prefix, tone = "inherit", size = "inherit" }: WhenProps) {
  const words = value ? formatRelativeLong(value) : null;
  if (!words) return <>—</>;
  return <Text as="span" variant="inherit" size={size} tone={tone} title={formatDate(value)}>{prefix}{words}</Text>;
}
