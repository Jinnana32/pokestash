import { NextResponse } from "next/server";

import { getPlayerResults } from "@/lib/limitless/client";
import { isSignedIn, parseFormat, unauthorized, upstreamError } from "@/lib/limitless/route-helpers";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isSignedIn())) return unauthorized();
  const { id } = await params;
  try {
    return NextResponse.json({ data: await getPlayerResults(parseFormat(request), id) });
  } catch (error) {
    return upstreamError(error);
  }
}
