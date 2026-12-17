'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Loader2 } from 'lucide-react';

import { PokeSashWordmark } from '@/components/brand/poke-sash-wordmark';
import { ZoroarkThemeSwitch } from '@/components/brand/zoroark-theme-switch';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

type Mode = 'signin' | 'signup';

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next') ?? '/collection';
  const authError = searchParams.get('error');

  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(
    authError ? 'Sign-in failed. Try again.' : null,
  );

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus('loading');
    setMessage(null);

    const supabase = createClient();
    const cleanEmail = email.trim();

    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });
        if (error) throw error;

        if (data.session) {
          router.push(next);
          router.refresh();
          return;
        }

        // Email confirmation still enabled in Supabase project settings
        setStatus('idle');
        setMode('signin');
        setMessage(
          'Account created. Turn off “Confirm email” in Supabase Auth (or confirm the email), then sign in.',
        );
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) throw error;

      router.push(next);
      router.refresh();
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Something went wrong');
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
            <CardTitle className="sr-only">Poke Sash TCG</CardTitle>
            <CardDescription className="mt-1.5 font-heading text-sm font-medium tracking-wide text-foreground">
              Collect. Build. Battle.
            </CardDescription>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {mode === 'signin'
                ? 'Sign in with email and password.'
                : 'Create a test account with any email.'}
            </p>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
            <button
              type="button"
              className={cn(
                'h-8 rounded-md text-sm font-medium transition-colors',
                mode === 'signin'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={() => {
                setMode('signin');
                setStatus('idle');
                setMessage(null);
                setShowPassword(false);
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              className={cn(
                'h-8 rounded-md text-sm font-medium transition-colors',
                mode === 'signup'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={() => {
                setMode('signup');
                setStatus('idle');
                setMessage(null);
                setShowPassword(false);
              }}
            >
              Register
            </button>
          </div>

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
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  className="pr-9"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={
                    mode === 'signup' ? 'new-password' : 'current-password'
                  }
                  required
                  minLength={6}
                  placeholder="At least 6 characters"
                  value={password}
                  onValueChange={setPassword}
                />
                <button
                  type="button"
                  tabIndex={-1}
                  className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center justify-center rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden />
                  ) : (
                    <Eye className="size-4" aria-hidden />
                  )}
                </button>
              </div>
            </div>
            <Button
              type="submit"
              className="w-full"
              disabled={status === 'loading'}
            >
              {status === 'loading' ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {mode === 'signup' ? 'Creating…' : 'Signing in…'}
                </>
              ) : mode === 'signup' ? (
                'Create account'
              ) : (
                'Sign in'
              )}
            </Button>
          </form>

          {message ? (
            <p
              className={
                status === 'error'
                  ? 'text-sm text-destructive'
                  : 'text-sm text-muted-foreground'
              }
            >
              {message}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
