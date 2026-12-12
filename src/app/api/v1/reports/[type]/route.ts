import { NextResponse } from "next/server";
import { readGuard } from "@/modules/auth/guards";
import { getReport, reportCsv } from "@/modules/analytics/service";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle<{ params: Promise<{ type: string }> }>(async (req, { params }) => {
  const ctx = await readGuard(req, "reports.view");
  const { type } = await params;
  const query = Object.fromEntries(new URL(req.url).searchParams);
  if (query.format === "csv") {
    return new NextResponse(await reportCsv(ctx, type, query), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${type}.csv"`, "cache-control": "no-store" },
    });
  }
  const { rows, ...meta } = await getReport(ctx, type, query);
  return ok(rows, meta);
});
