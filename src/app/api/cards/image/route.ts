import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

const ALLOWED_HOSTS = new Set([
  "assets.tcgdex.net",
  "limitlesstcg.nyc3.cdn.digitaloceanspaces.com",
  "images.pokemontcg.io",
]);

/**
 * Same-origin proxy for card reference images, so the recognition worker can
 * read their pixels (cross-origin images taint canvases). Only catalog image
 * hosts are allowed.
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const raw = new URL(request.url).searchParams.get("url") ?? "";
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return NextResponse.json({ error: "Invalid url" }, { status: 400 });
  }
  if (target.protocol !== "https:" || !ALLOWED_HOSTS.has(target.hostname)) {
    return NextResponse.json({ error: "Host not allowed" }, { status: 400 });
  }

  const upstream = await fetch(target, { next: { revalidate: 60 * 60 * 24 * 30 } });
  if (!upstream.ok || !upstream.body) {
    return NextResponse.json({ error: "Image unavailable" }, { status: 502 });
  }
  const type = upstream.headers.get("content-type") ?? "";
  if (!type.startsWith("image/")) {
    return NextResponse.json({ error: "Not an image" }, { status: 502 });
  }
  return new Response(upstream.body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "private, max-age=2592000, immutable",
    },
  });
}
