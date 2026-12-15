import {
  emptyPage,
  type BinderDraft,
  type DraftPage,
  type DraftSlot,
} from "@/lib/binders/draft";
import type { BinderVisibility, SlotAvailability } from "@/lib/types/database";

export type DraftAction =
  | { type: "init"; draft: BinderDraft }
  | {
      type: "setMeta";
      patch: Partial<
        Pick<BinderDraft, "name" | "description" | "coverImageUrl"> & {
          visibility: BinderVisibility;
        }
      >;
    }
  | { type: "addPage"; page?: DraftPage }
  | { type: "deletePage"; pageId: string }
  | { type: "renamePage"; pageId: string; name: string }
  | { type: "movePage"; from: number; to: number }
  | { type: "placeCard"; pageIndex: number; slotIndex: number; slot: DraftSlot }
  | { type: "clearSlot"; pageIndex: number; slotIndex: number }
  | { type: "swapSlots"; pageIndex: number; from: number; to: number }
  | {
      type: "setAvailability";
      pageIndex: number;
      slotIndex: number;
      availability: SlotAvailability;
    };

function updatePage(
  draft: BinderDraft,
  pageIndex: number,
  fn: (slots: (DraftSlot | null)[]) => (DraftSlot | null)[],
): BinderDraft {
  const page = draft.pages[pageIndex];
  if (!page) return draft;
  const pages = [...draft.pages];
  pages[pageIndex] = { ...page, slots: fn([...page.slots]) };
  return { ...draft, pages };
}

export function draftReducer(
  state: BinderDraft | null,
  action: DraftAction,
): BinderDraft | null {
  if (action.type === "init") return action.draft;
  if (!state) return state;

  switch (action.type) {
    case "setMeta":
      return { ...state, ...action.patch };
    case "addPage":
      return { ...state, pages: [...state.pages, action.page ?? emptyPage()] };
    case "deletePage": {
      if (state.pages.length <= 1) return state;
      return {
        ...state,
        pages: state.pages.filter((p) => p.id !== action.pageId),
      };
    }
    case "renamePage":
      return {
        ...state,
        pages: state.pages.map((p) =>
          p.id === action.pageId ? { ...p, name: action.name || null } : p,
        ),
      };
    case "movePage": {
      const { from, to } = action;
      if (from === to || !state.pages[from] || !state.pages[to]) return state;
      const pages = [...state.pages];
      const [moved] = pages.splice(from, 1);
      pages.splice(to, 0, moved);
      return { ...state, pages };
    }
    case "placeCard":
      return updatePage(state, action.pageIndex, (slots) => {
        slots[action.slotIndex] = action.slot;
        return slots;
      });
    case "clearSlot":
      return updatePage(state, action.pageIndex, (slots) => {
        slots[action.slotIndex] = null;
        return slots;
      });
    case "swapSlots":
      return updatePage(state, action.pageIndex, (slots) => {
        const tmp = slots[action.from];
        slots[action.from] = slots[action.to];
        slots[action.to] = tmp;
        return slots;
      });
    case "setAvailability":
      return updatePage(state, action.pageIndex, (slots) => {
        const slot = slots[action.slotIndex];
        if (slot) slots[action.slotIndex] = { ...slot, availability: action.availability };
        return slots;
      });
    default:
      return state;
  }
}
