"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const SESSION_KEY = ["session"] as const;

// The signed-in user, as the API sees the cookies.
export function useSession() {
  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: async () => (await api.me()).user,
    staleTime: 5 * 60 * 1000,
  });
}
