import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { current } from "./api";
export function useSession() {
  const cache = useQueryClient();
  useEffect(() => {
    function expired() {
      cache.setQueryData(["session"], null);
    }
    window.addEventListener("session-expired", expired);
    return () => window.removeEventListener("session-expired", expired);
  }, [cache]);
  return useQuery({
    queryKey: ["session"],
    queryFn: current,
    retry: false,
    staleTime: 60000,
    refetchInterval: 300000,
  });
}
export function useAccount() {
  const { data } = useSession();
  if (!data) throw new Error("Sign in required");
  return data;
}
