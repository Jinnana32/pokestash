import { NextResponse } from "next/server";

import { getRecentTournaments } from "@/lib/limitless/client";
import { isSignedIn, parseFormat, unauthorized, upstreamError } from "@/lib/limitless/route-helpers";

export async function GET(request: Request) {
  if (!(await isSignedIn())) return unauthorized();
  try {
    return NextResponse.json({ data: await getRecentTournaments(parseFormat(request)) });
  } catch (error) {
    return upstreamError(error);
  }
}
