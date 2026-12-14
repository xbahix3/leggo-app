"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", label: "Library", icon: "📚", match: (p: string) => p === "/" || p.startsWith("/books") || p.startsWith("/read") },
  { href: "/vocab", label: "Words", icon: "🔖", match: (p: string) => p.startsWith("/vocab") },
  { href: "/review", label: "Review", icon: "🃏", match: (p: string) => p.startsWith("/review") },
];

export function BottomNav() {
  const pathname = usePathname() ?? "/";
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 backdrop-blur"
      style={{ paddingBottom: "var(--safe-bottom)" }}
    >
      <ul className="mx-auto flex max-w-xl safe-x" style={{ height: "var(--nav-height)" }}>
        {items.map((item) => {
          const active = item.match(pathname);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-full min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium ${
                  active ? "text-accent" : "text-muted"
                }`}
              >
                <span aria-hidden className="text-xl leading-none">{item.icon}</span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
