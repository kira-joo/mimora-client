"use client";

import { useSyncExternalStore } from "react";

const TOKEN = /^[A-Za-z0-9_-]{16,128}$/;

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

const readHash = () => window.location.hash;
const serverHash = () => null;

/** null means hydration has yet to supply the browser's fragment. */
export function useGuestOrderToken(legacyToken?: string): string | null | undefined {
  const hash = useSyncExternalStore(subscribe, readHash, serverHash);
  if (legacyToken) return legacyToken;
  if (hash === null) return null;
  const token = new URLSearchParams(hash.slice(1)).get("t");
  return token && TOKEN.test(token) ? token : undefined;
}
