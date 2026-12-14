"use client";

import { useQuery } from "@tanstack/react-query";

export type SetOption = { id: string; name: string };

export function useSets() {
  return useQuery({
    queryKey: ["sets", "tcgdex"],
    staleTime: 1000 * 60 * 30,
    queryFn: async () => {
      const res = await fetch("/api/sets");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load sets");
      return json.data as SetOption[];
    },
  });
}
