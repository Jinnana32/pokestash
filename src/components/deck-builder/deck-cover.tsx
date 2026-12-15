import { Layers3 } from "lucide-react";

import { BinderCover } from "@/components/binders/binder-bits";

export function DeckCover(props: {
  src: string | null | undefined;
  name: string;
  className?: string;
  sizes?: string;
}) {
  return <BinderCover {...props} placeholderIcon={Layers3} />;
}
