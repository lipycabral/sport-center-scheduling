import { readGuard, writeGuard } from "@/modules/auth/guards";
import { createCustomer, listCustomers } from "@/modules/customers/service";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => {
  const ctx = await readGuard(req, "customers.view");
  const { items, ...meta } = await listCustomers(ctx, Object.fromEntries(new URL(req.url).searchParams));
  return ok(items, meta);
});

export const POST = handle(async (req) => {
  const ctx = await writeGuard(req, "customers.create");
  return ok(await createCustomer(ctx, await req.json().catch(() => ({}))), {}, 201);
});
