import { sql } from "drizzle-orm";

import { authDb } from "@/db";

export async function GET() {
  try {
    await authDb.execute(sql`select 1`);
    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ status: "error" }, { status: 503 });
  }
}
