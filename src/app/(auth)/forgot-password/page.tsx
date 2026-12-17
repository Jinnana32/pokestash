"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";

import { PokeSashWordmark } from "@/components/brand/poke-sash-wordmark";
import { ZoroarkThemeSwitch } from "@/components/brand/zoroark-theme-switch";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { passwordResetRedirectTo } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("loading");
    setMessage(null);

    const supabase = createClient();
    const cleanEmail = email.trim();

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: passwordResetRedirectTo(window.location.origin),
      });
      if (
        error &&
        !/not (found|registered)|unable to (find|locate)|user not found/i.test(
          error.message,
        )
      ) {
        throw error;
      }

      setStatus("idle");
      setMessage(
        "If that email is in Poke Sash, we sent a reset link. Check your inbox.",
      );
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  return (
    <div className="relative flex min-h-svh items-center justify-center px-4">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_#E7B94F33_0%,_transparent_55%),radial-gradient(ellipse_at_bottom_right,_#E76C6533_0%,_transparent_45%)]"
      />
      <div className="absolute top-4 right-4 z-10">
        <ZoroarkThemeSwitch />
      </div>
      <Card className="relative w-full max-w-md border-border/80 shadow-sm">
        <CardHeader className="space-y-3">
          <PokeSashWordmark className="mx-auto h-auto w-[11.5rem]" />
          <div className="text-center">
            <CardTitle className="font-heading text-base">Forgot password</CardTitle>
            <CardDescription className="mt-1.5 text-sm">
              Enter your email and we will send a reset link if an account exists.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                value={email}
                onValueChange={setEmail}
              />
            </div>
            <Button type="submit" className="w-full" disabled={status === "loading"}>
              {status === "loading" ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Sending…
                </>
              ) : (
                "Send reset link"
              )}
            </Button>
          </form>

          {message ? (
            <p
              className={
                status === "error"
                  ? "text-sm text-destructive"
                  : "text-sm text-muted-foreground"
              }
            >
              {message}
            </p>
          ) : null}

          <p className="text-center text-sm">
            <Link
              href="/login"
              className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Back to sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
