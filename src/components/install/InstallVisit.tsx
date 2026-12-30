"use client";

import { useEffect } from "react";
import { countVisitOnce } from "@/lib/install-invite";

/** Counts the loads of the app for the invite (#148). Renders nothing. */
export function InstallVisit() {
  useEffect(() => {
    countVisitOnce();
  }, []);

  return null;
}
