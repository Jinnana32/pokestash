/**
 * TCG Live / PTCGO set codes (as used by Limitless decklists) to TCGdex set ids.
 * TCGdex doesn't expose these codes for recent sets, so they are mapped by hand.
 */
export const LIMITLESS_SET_CODES: Record<string, string> = {
  // Mega Evolution
  MEG: "me01",
  PFL: "me02",
  ASC: "me02.5",
  POR: "me03",
  CRI: "me04",
  PBL: "me05",
  DLR: "me06",
  MEE: "mee",
  MEP: "mep",
  "30C": "30th",
  // Scarlet & Violet
  SVI: "sv01",
  PAL: "sv02",
  OBF: "sv03",
  MEW: "sv03.5",
  PAR: "sv04",
  PAF: "sv04.5",
  TEF: "sv05",
  TWM: "sv06",
  SFA: "sv06.5",
  SCR: "sv07",
  SSP: "sv08",
  PRE: "sv08.5",
  JTG: "sv09",
  DRI: "sv10",
  BLK: "sv10.5b",
  WHT: "sv10.5w",
  SVE: "sve",
  SVP: "svp",
  "PR-SV": "svp",
  "PR-SW": "swshp",
  "PR-SM": "smp",
  "PR-XY": "xyp",
  "PR-BLW": "bwp",
  // Sword & Shield
  SSH: "swsh1",
  RCL: "swsh2",
  DAA: "swsh3",
  CPA: "swsh3.5",
  VIV: "swsh4",
  SHF: "swsh4.5",
  BST: "swsh5",
  CRE: "swsh6",
  EVS: "swsh7",
  FST: "swsh8",
  BRS: "swsh9",
  ASR: "swsh10",
  PGO: "swsh10.5",
  LOR: "swsh11",
  SIT: "swsh12",
  CRZ: "swsh12.5",
  CEL: "cel25",
  SP: "swshp",
  PR: "swshp",
  // Sun & Moon
  SUM: "sm1",
  GRI: "sm2",
  BUS: "sm3",
  SLG: "sm3.5",
  CIN: "sm4",
  UPR: "sm5",
  FLI: "sm6",
  CES: "sm7",
  DRM: "sm7.5",
  LOT: "sm8",
  TEU: "sm9",
  UNB: "sm10",
  UNM: "sm11",
  HIF: "sm115",
  CEC: "sm12",
  SMP: "smp",
  // XY
  XY: "xy1",
  FLF: "xy2",
  FFI: "xy3",
  PHF: "xy4",
  PRC: "xy5",
  ROS: "xy6",
  AOR: "xy7",
  BKT: "xy8",
  BKP: "xy9",
  FCO: "xy10",
  STS: "xy11",
  EVO: "xy12",
  XYP: "xyp",
  // Black & White
  BLW: "bw1",
  EPO: "bw2",
  NVI: "bw3",
  NXD: "bw4",
  DEX: "bw5",
  DRX: "bw6",
  BCR: "bw7",
  PLS: "bw8",
  PLF: "bw9",
  PLB: "bw10",
  LTR: "bw11",
  BWP: "bwp",
};

const PROMO_PREFIX: Record<string, string> = {
  swshp: "SWSH",
  smp: "SM",
  xyp: "XY",
  bwp: "BW",
};

/** Sets whose TCGdex card ids zero-pad the number to 3 digits (e.g. sv10-007). */
function padsNumbers(setId: string) {
  return /^(sv|me|mee|mep|svp|sve|30th)/.test(setId);
}

/** First code listed for each set is the canonical one (e.g. SVP, not PR-SV). */
const TCG_LIVE_CODE_BY_SET: Record<string, string> = {};
for (const [code, setId] of Object.entries(LIMITLESS_SET_CODES)) {
  TCG_LIVE_CODE_BY_SET[setId] ??= code;
}

export function tcgLiveCode(setId: string): string | null {
  return TCG_LIVE_CODE_BY_SET[setId] ?? null;
}

/**
 * Card art from Limitless' CDN, for cards TCGdex has no image for
 * (notably the basic energy sets `sve` and `mee`). SV / ME era only.
 */
export function limitlessImageUrls(setId: string, number: string) {
  const code = TCG_LIVE_CODE_BY_SET[setId];
  const digits = number.replace(/^0+(?=\d)/, "");
  if (!code || !padsNumbers(setId) || !/^\d+$/.test(digits)) return null;
  const base = `https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/${code}/${code}_${digits.padStart(3, "0")}_R_EN`;
  return { small: `${base}_SM.png`, large: `${base}_LG.png` };
}

/** TCGdex set to search by name when no candidate id matches. */
export function fallbackSetId(setCode: string, number: string): string | undefined {
  const setId = LIMITLESS_SET_CODES[setCode.toUpperCase()];
  if (!setId) return undefined;
  if (/^CC\d+$/i.test(number.trim())) return setId === "cel25" ? "cel25cc" : `${setId}-c`;
  return setId;
}

/** Candidate TCGdex card ids for a Limitless entry, most likely first. */
export function candidateCardIds(setCode: string, number: string): string[] {
  const setId = LIMITLESS_SET_CODES[setCode.toUpperCase()];
  if (!setId) return [];

  const raw = number.trim();
  const ids: string[] = [];

  const classic = raw.match(/^CC(\d+)$/i);
  if (classic) {
    // 30th Celebration classics are renumbered in TCGdex; only name search works there.
    return setId === "cel25" ? [`cel25cc-CC${classic[1].padStart(3, "0")}`] : [];
  }

  // Subset numbering: Trainer Gallery, Galarian Gallery, Shiny Vault.
  const subset = raw.match(/^(TG|GG|SV)(\d+)$/i);
  if (subset) {
    const [, prefix, digits] = subset;
    const code = prefix.toUpperCase();
    const padded = digits.padStart(2, "0");
    if (code === "TG") ids.push(`${setId}tg-TG${padded}`);
    if (code === "GG") ids.push(`${setId}gg-GG${padded}`);
    if (code === "SV") {
      ids.push(setId === "sm115" ? `sma-SV${padded}` : `${setId}sv-SV${padded}`);
    }
    ids.push(`${setId}-${code}${padded}`);
    return ids;
  }

  const promo = PROMO_PREFIX[setId];
  if (promo) {
    const digits = raw.replace(/^[A-Z]+/i, "");
    ids.push(`${setId}-${promo}${digits}`, `${setId}-${promo}${digits.padStart(2, "0")}`);
    return [...new Set(ids)];
  }

  const stripped = raw.replace(/^0+(?=\d)/, "");
  const padded = /^\d+$/.test(stripped) ? stripped.padStart(3, "0") : stripped;
  if (padsNumbers(setId)) ids.push(`${setId}-${padded}`, `${setId}-${stripped}`);
  else ids.push(`${setId}-${stripped}`, `${setId}-${padded}`);
  return [...new Set(ids)];
}
