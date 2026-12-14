import type { ElementType, ReactNode } from "react";

/** Renders Arabic in an isolated RTL box so it never disturbs the LTR page. */
export function ArabicText({
  children,
  as: Tag = "p",
  className = "",
  testId,
}: {
  children: ReactNode;
  as?: ElementType;
  className?: string;
  testId?: string;
}) {
  return (
    <Tag lang="ar" dir="rtl" className={`arabic ${className}`} data-testid={testId}>
      {children}
    </Tag>
  );
}
