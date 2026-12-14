export const CSV_HEADERS = [
  "card_id",
  "set_id",
  "number",
  "name",
  "quantity",
  "location",
  "notes",
] as const;

export const CSV_TEMPLATE_BODY = [
  CSV_HEADERS.join(","),
  "sv03-125,sv03,125,Charizard ex,1,binder,TCGdex card_id preferred",
  ",sv03,15,Charmander,4,stash,set_id+number also works",
  "sv01-198,,,Professor's Research,4,bulk,",
].join("\n");

export function buildTemplateCsv() {
  return `${CSV_TEMPLATE_BODY}\n`;
}
