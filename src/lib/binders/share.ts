import { toast } from "sonner";

import type { BinderVisibility } from "@/lib/types/database";

export function shareBinder(binder: { id: string; visibility: BinderVisibility }) {
  const url = `${window.location.origin}/binders/${binder.id}`;
  void navigator.clipboard.writeText(url);
  if (binder.visibility === "private") {
    toast.message("Link copied", {
      description: "This binder is private, so only you can open it.",
    });
  } else {
    toast.success("Share link copied");
  }
}
