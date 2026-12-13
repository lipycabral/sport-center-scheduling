"use client";

import { Loader2 } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

function Overlay() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span className="absolute inset-0 grid place-items-center rounded-[inherit] bg-white/70" role="status" aria-label="Carregando" data-loading>
      <Loader2 className="size-5 animate-spin" aria-hidden />
    </span>
  );
}

export function PendingLink({ children, className = "", ...props }: ComponentProps<typeof Link>) {
  return (
    <Link {...props} className={`relative ${className}`}>
      {children}
      <Overlay />
    </Link>
  );
}
