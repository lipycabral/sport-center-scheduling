"use client";

import { PendingLink } from "@/components/pending-link";
import { usePathname } from "next/navigation";

export function NavLinks({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <>
      {items.map((i) => {
        const active = path === i.href || path.startsWith(`${i.href}/`);
        return (
          <PendingLink key={i.href} href={i.href} aria-current={active ? "page" : undefined} className="nav-link whitespace-nowrap">
            {i.label}
          </PendingLink>
        );
      })}
    </>
  );
}
