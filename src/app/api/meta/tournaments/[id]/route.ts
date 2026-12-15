import { NextResponse } from "next/server";

import { getStandings } from "@/lib/limitless/client";
import { isSignedIn, unauthorized, upstreamError } from "@/lib/limitless/route-helpers";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isSignedIn())) return unauthorized();
  const { id } = await params;
  try {
    return NextResponse.json({ data: (await getStandings(id)).slice(0, 128) });
  } catch (error) {
    return upstreamError(error);
  }
}
