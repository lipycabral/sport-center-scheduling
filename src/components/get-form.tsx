"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ComponentProps } from "react";

export function GetForm(props: Omit<ComponentProps<"form">, "action" | "method" | "onSubmit">) {
  const router = useRouter();
  const path = usePathname();
  const go = (data: FormData) => {
    const query = new URLSearchParams();
    for (const [key, value] of data) if (typeof value === "string" && value !== "") query.set(key, value);
    router.push(`${path}${query.size ? `?${query}` : ""}`);
  };
  return <form {...props} action={go} />;
}
