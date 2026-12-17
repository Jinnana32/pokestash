import Link from "next/link";
import { BookOpen } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function BinderNotFound() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <BookOpen className="size-5" />
      </span>
      <h1 className="text-lg font-semibold">Binder not available</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        This binder doesn&apos;t exist, or it&apos;s private. Ask the owner to
        share it as Public or Unlisted.
      </p>
      <Button
        variant="outline"
        nativeButton={false}
        render={<Link href="/binders">Go to binders</Link>}
      />
    </div>
  );
}
