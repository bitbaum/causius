"use client";

import { useEffect } from "react";
import { SW_PATH } from "./offline";

/** Mounted by /stopped and /rights only. Where the browser refuses, the page works online as before. */
export function RegisterOffline() {
  useEffect(() => {
    navigator.serviceWorker?.register(SW_PATH, { scope: "/" }).catch(() => {});
  }, []);
  return null;
}
