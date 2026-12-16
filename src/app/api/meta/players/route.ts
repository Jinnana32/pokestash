import { NextResponse } from "next/server";

import { getPlayers } from "@/lib/limitless/client";
import { isSignedIn, parseFormat, unauthorized, upstreamError } from "@/lib/limitless/route-helpers";

export async function GET(request: Request) {
  if (!(await isSignedIn())) return unauthorized();
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (q.length > 80) {
    return NextResponse.json({ error: "Search query is too long" }, { status: 400 });
  }
  try {
    return NextResponse.json({ data: await getPlayers(parseFormat(request), q) });
  } catch (error) {
    return upstreamError(error);
  }
}
