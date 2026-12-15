import type {
  BinderLayout,
  BinderVisibility,
  BinderWithPages,
  CardWithSet,
  SlotAvailability,
} from "@/lib/types/database";

export const BINDER_LAYOUTS: Record<
  BinderLayout,
  { label: string; cols: number; rows: number }
> = {
  "3x3": { label: "3 × 3", cols: 3, rows: 3 },
};

export const DEFAULT_LAYOUT: BinderLayout = "3x3";

export function slotsPerPage(layout: BinderLayout) {
  const { cols, rows } = BINDER_LAYOUTS[layout] ?? BINDER_LAYOUTS["3x3"];
  return cols * rows;
}

export const VISIBILITY_OPTIONS: {
  id: BinderVisibility;
  label: string;
  hint: string;
}[] = [
  { id: "private", label: "Private", hint: "Only you can see it" },
  { id: "unlisted", label: "Unlisted", hint: "Anyone with the link" },
  { id: "public", label: "Public", hint: "Visible to everyone" },
];

export type DraftSlot = {
  cardId: string;
  availability: SlotAvailability;
  card: CardWithSet | null;
};

export type DraftPage = {
  id: string;
  name: string | null;
  layout: BinderLayout;
  slots: (DraftSlot | null)[];
};

export type BinderDraft = {
  name: string;
  description: string;
  coverImageUrl: string | null;
  visibility: BinderVisibility;
  pages: DraftPage[];
};

export function emptyPage(layout: BinderLayout = DEFAULT_LAYOUT): DraftPage {
  return {
    id: crypto.randomUUID(),
    name: null,
    layout,
    slots: Array.from({ length: slotsPerPage(layout) }, () => null),
  };
}

export function binderToDraft(binder: BinderWithPages): BinderDraft {
  const pages = [...binder.pages]
    .sort((a, b) => a.page_order - b.page_order)
    .map<DraftPage>((page) => {
      const size = slotsPerPage(page.layout);
      const slots: (DraftSlot | null)[] = Array.from(
        { length: size },
        () => null,
      );
      for (const slot of page.slots) {
        if (slot.slot_index < size) {
          slots[slot.slot_index] = {
            cardId: slot.card_id,
            availability: slot.availability,
            card: slot.cards,
          };
        }
      }
      return { id: page.id, name: page.name, layout: page.layout, slots };
    });

  return {
    name: binder.name,
    description: binder.description ?? "",
    coverImageUrl: binder.cover_image_url,
    visibility: binder.visibility,
    pages: pages.length ? pages : [emptyPage()],
  };
}

export function draftToPayload(draft: BinderDraft) {
  return {
    binder: {
      name: draft.name,
      description: draft.description,
      cover_image_url: draft.coverImageUrl ?? "",
      visibility: draft.visibility,
    },
    pages: draft.pages.map((page, index) => ({
      id: page.id,
      name: page.name ?? "",
      page_order: index,
      layout: page.layout,
      slots: page.slots.flatMap((slot, slotIndex) =>
        slot
          ? [
              {
                card_id: slot.cardId,
                slot_index: slotIndex,
                availability: slot.availability,
              },
            ]
          : [],
      ),
    })),
  };
}

export function draftCardCounts(draft: BinderDraft) {
  const counts = new Map<string, number>();
  for (const page of draft.pages) {
    for (const slot of page.slots) {
      if (slot) counts.set(slot.cardId, (counts.get(slot.cardId) ?? 0) + 1);
    }
  }
  return counts;
}

export function draftTotalCards(draft: BinderDraft) {
  return draft.pages.reduce(
    (sum, page) => sum + page.slots.filter(Boolean).length,
    0,
  );
}

export function draftTotalSlots(draft: BinderDraft) {
  return draft.pages.reduce((sum, page) => sum + page.slots.length, 0);
}

export function binderStats(binder: BinderWithPages) {
  return {
    pageCount: binder.pages.length,
    cardCount: binder.pages.reduce((sum, p) => sum + p.slots.length, 0),
  };
}
