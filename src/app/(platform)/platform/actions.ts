"use server";

import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { updateAccount } from "@/modules/subscriptions/admin";
import { AppError } from "@/shared/errors/app-error";

export async function updateAccountAction(form: FormData) {
  const auth = await pageAuth();
  let target = "/platform?ok=1";
  try {
    await updateAccount(auth, Object.fromEntries(form));
  } catch (err) {
    if (!(err instanceof AppError) && !(err instanceof Error && err.name === "ZodError")) throw err;
    target = "/platform?error=1";
  }
  redirect(target);
}
