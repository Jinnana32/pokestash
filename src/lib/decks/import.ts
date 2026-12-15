import { detectSource, parseDecklistText, type ImportSource } from "@/lib/decks/detect-source";
import { getDecklist, getPlayDecklist, type LimitlessDecklist } from "@/lib/limitless/client";

export { detectSource, parseDecklistText };

export type LoadedImport = {
  title: string;
  sourceUrl: string | null;
  decklist: LimitlessDecklist;
};

export class UnsupportedImportError extends Error {}

export async function loadImport(source: ImportSource): Promise<LoadedImport> {
  switch (source.kind) {
    case "limitless-list": {
      const list = await getDecklist(source.id);
      return { title: list.title, sourceUrl: source.url, decklist: list.decklist };
    }
    case "play-limitless": {
      const list = await getPlayDecklist(source.tournamentId, source.player);
      return { title: list.title, sourceUrl: source.url, decklist: list.decklist };
    }
    case "text":
      return { title: "Imported deck", sourceUrl: null, decklist: parseDecklistText(source.text) };
    case "unsupported-url":
      throw new UnsupportedImportError("We don't recognise that link yet.");
    default:
      throw new UnsupportedImportError("Paste a supported link or a decklist.");
  }
}
