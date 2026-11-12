import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import type { RefillInfo } from "@/components/RefillCountdown";
import api from "@/configs/axios";

/** The shell's nav links (spec 0020). Shared with the mobile menu and the footer. */
export const NAV_LINKS = [
  { name: "Home", path: "/" },
  { name: "My Projects", path: "/project" },
  { name: "Community", path: "/community" },
  { name: "Pricing", path: "/price" },
] as const;

export type Credits = { credits: number | null; refill: RefillInfo | null; reload: () => void };

/** Credits for the signed in user, reloaded on every route change (the count changes as you build). */
export function useCredits(signedIn: boolean): Credits {
  const { pathname } = useLocation();
  const [credits, setCredits] = useState<number | null>(null);
  const [refill, setRefill] = useState<RefillInfo | null>(null);

  const reload = useCallback(async () => {
    try {
      const { data } = await api.get<{ credits: number; refillTo: number; refillInMs: number }>("/api/user/credit");
      setCredits(data.credits);
      setRefill({ refillTo: data.refillTo, refillInMs: data.refillInMs, receivedAt: Date.now() });
    } catch (error: unknown) {
      console.error(error instanceof Error ? error.message : "Could not load credits");
    }
  }, []);

  useEffect(() => {
    if (signedIn) {
      void reload();
    } else {
      setCredits(null);
      setRefill(null);
    }
  }, [signedIn, pathname, reload]);

  return { credits, refill, reload };
}

