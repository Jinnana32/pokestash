/** Same-origin path only. Rejects protocol-relative and backslash tricks. */
export function safeAuthNext(
  next: string | null | undefined,
  fallback = "/collection",
): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return fallback;
  }
  return next;
}

export function passwordResetRedirectTo(origin: string): string {
  return `${origin}/auth/callback?next=${encodeURIComponent("/account/password?reset=1")}`;
}
