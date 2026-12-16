"use client";

import { useEffect, useState } from "react";

const MOBILE_MAX_WIDTH = 767;

/** True when viewport is phone-sized (matches collection mobile layouts). */
export function useIsMobile() {
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return mobile;
}