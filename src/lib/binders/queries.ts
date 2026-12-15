export const BINDER_DETAIL_SELECT =
  "*, pages:pokestash_binder_pages(*, slots:pokestash_binder_slots(*, cards:card_id(*, sets:set_id(id, name, series, symbol_url, ptcgo_code))))";
