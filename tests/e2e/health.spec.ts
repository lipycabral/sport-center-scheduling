import { expect, test } from "@playwright/test";

test("health endpoint", async ({ request }) => {
  const res = await request.get("/api/v1/health");
  expect(res.status()).toBe(200);
  expect((await res.json()).data.status).toBe("ok");
});
