import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { GET as uploadRoute } from "@/app/uploads/[...path]/route";
import { POST as courtImageRoute } from "@/app/api/v1/courts/[id]/image/route";
import { GET as getSettingsRoute, PATCH as patchSettingsRoute } from "@/app/api/v1/settings/route";
import { localPath } from "@/infrastructure/storage";
import { prisma } from "@/lib/prisma";
import { createCourt, getCourt } from "@/modules/courts/service";
import { getSettings, setLogo, updateSettings } from "@/modules/tenants/settings";
import { apiRequest, staffSession } from "../support/session";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const file = (bytes: Uint8Array | string, name = "x.png") => new File([bytes as BlobPart], name);
const court = { name: "Quadra", sportType: "futsal", hourlyPrice: "50", capacity: "", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 120, bufferMinutes: 0, status: "ACTIVE" };

const imageRequest = (courtId: string, cookie: string, f: File) => {
  const body = new FormData();
  body.set("file", f);
  return new Request(`http://localhost:3000/api/v1/courts/${courtId}/image`, { method: "POST", headers: { host: "localhost:3000", cookie }, body });
};

describe("court images (local storage)", () => {
  it("stores a valid image, serves it, and replaces the previous file", async () => {
    const s = await staffSession();
    const c = await createCourt(s.write("courts.create"), court);
    const res = await courtImageRoute(imageRequest(c.id, s.cookie, file(PNG)), { params: Promise.resolve({ id: c.id }) });
    expect(res.status).toBe(200);
    const url: string = (await res.json()).data.imageUrl;
    expect(url).toMatch(new RegExp(`^/uploads/${s.tenant.id}/courts/[0-9a-f-]+\\.png$`));
    expect((await getCourt(s.write("courts.view"), c.id)).imageUrl).toBe(url);

    const served = await uploadRoute(new Request("http://x"), { params: Promise.resolve({ path: url.replace("/uploads/", "").split("/") }) });
    expect(served.status).toBe(200);
    expect(served.headers.get("content-type")).toBe("image/png");

    const second = await courtImageRoute(imageRequest(c.id, s.cookie, file(JPEG, "y.jpg")), { params: Promise.resolve({ id: c.id }) });
    expect(second.status).toBe(200);
    await expect(readFile(localPath(url.replace("/uploads/", "")))).rejects.toThrow();
  });

  it("rejects non images, spoofed extensions and oversized files", async () => {
    const s = await staffSession();
    const c = await createCourt(s.write("courts.create"), court);
    const params = { params: Promise.resolve({ id: c.id }) };
    expect((await courtImageRoute(imageRequest(c.id, s.cookie, file("<script>alert(1)</script>", "x.png")), params)).status).toBe(400);
    expect((await courtImageRoute(imageRequest(c.id, s.cookie, file(new Uint8Array(2 * 1024 * 1024 + 1).fill(0x89), "big.png")), params)).status).toBe(400);
    expect((await courtImageRoute(new Request(`http://localhost:3000/api/v1/courts/${c.id}/image`, { method: "POST", headers: { host: "localhost:3000", cookie: s.cookie } }), params)).status).toBe(400);
  });

  it("does not serve paths outside the storage root or unknown types", async () => {
    for (const path of [["..", "..", "package.json"], ["a", "..", "..", ".env"], ["x", "notes.txt"]]) {
      expect((await uploadRoute(new Request("http://x"), { params: Promise.resolve({ path }) })).status).toBe(404);
    }
  });
});

describe("settings", () => {
  it("updates establishment data, rules and theme partially and audits it", async () => {
    const s = await staffSession();
    const ctx = s.write("settings.manage");
    const before = await getSettings(ctx);
    expect(before.settings.maxActiveBookingsPerPhone).toBe(3);

    const after = await updateSettings(ctx, { name: "Arena Nova", timezone: "America/Rio_Branco", maxActiveBookingsPerPhone: "5", primaryColor: "#112233", cancellationPolicy: "Avisar 24h antes", cancellationNoticeHours: "24" });
    expect(after.tenant).toMatchObject({ name: "Arena Nova", timezone: "America/Rio_Branco" });
    expect(after.settings).toMatchObject({ maxActiveBookingsPerPhone: 5, cancellationNoticeHours: 24, cancellationPolicy: "Avisar 24h antes", minAdvanceMinutes: 60 });
    expect(after.primaryColor).toBe("#112233");
    expect(await prisma.auditLog.count({ where: { tenantId: s.tenant.id, action: "settings.updated" } })).toBe(1);
  });

  it("rejects invalid values and leaves data untouched", async () => {
    const s = await staffSession();
    const ctx = s.write("settings.manage");
    for (const bad of [{ timezone: "Nowhere/Land" }, { primaryColor: "red" }, { email: "nope" }, { maxAdvanceDays: 0 }, { name: "x" }]) {
      await expect(updateSettings(ctx, bad)).rejects.toMatchObject({ status: 422 });
    }
    expect((await getSettings(ctx)).tenant.name).toBe("T");
  });

  it("is limited to settings.manage over REST", async () => {
    const manager = await staffSession("MANAGER");
    expect((await getSettingsRoute(apiRequest("/api/v1/settings", "GET", manager.cookie), undefined)).status).toBe(403);
    const owner = await staffSession();
    expect((await patchSettingsRoute(apiRequest("/api/v1/settings", "PATCH", owner.cookie, { name: "Outro Nome" }), undefined)).status).toBe(200);
  });

  it("stores the logo and rejects a bad one", async () => {
    const s = await staffSession();
    const ctx = s.write("settings.manage");
    const url = await setLogo(ctx, file(PNG));
    expect((await getSettings(ctx)).tenant.logoUrl).toBe(url);
    await expect(setLogo(ctx, file("nope"))).rejects.toMatchObject({ status: 400 });
  });
});
