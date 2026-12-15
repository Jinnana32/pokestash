import { NextResponse } from "next/server";

import { getArchetypeResults } from "@/lib/limitless/client";
import { isSignedIn, parseFormat, unauthorized, upstreamError } from "@/lib/limitless/route-helpers";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isSignedIn())) return unauthorized();
  const { id } = await params;
  try {
    return NextResponse.json({ data: await getArchetypeResults(parseFormat(request), id) });
  } catch (error) {
    return upstreamError(error);
  }
}
