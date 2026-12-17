import { Suspense } from "react";

import { ChangePasswordForm } from "@/components/auth/change-password-form";

export default function ChangePasswordPage() {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-8">
      <h1 className="font-heading text-xl font-semibold tracking-tight">
        Change password
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Choose a new password with at least 6 characters.
      </p>
      <div className="mt-6">
        <Suspense
          fallback={
            <p className="text-sm text-muted-foreground">Loading…</p>
          }
        >
          <ChangePasswordForm />
        </Suspense>
      </div>
    </div>
  );
}
