import { useEffect, useState } from "react";

/** Recursos de servidor ativos (sem expor segredos). Ver src/routes/api/capabilities.ts. */
export interface Capabilities {
  ai: boolean;
  aiProvider: string | null;
  office: boolean;
  officeProvider: string | null;
  htmlUrl: boolean;
  accounts: boolean;
  payments: boolean;
}

export const NO_CAPABILITIES: Capabilities = {
  ai: false,
  aiProvider: null,
  office: false,
  officeProvider: null,
  htmlUrl: false,
  accounts: false,
  payments: false,
};

let cache: Promise<Capabilities> | null = null;

export function fetchCapabilities(): Promise<Capabilities> {
  if (!cache) {
    cache = fetch("/api/capabilities", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? (r.json() as Promise<Capabilities>) : NO_CAPABILITIES))
      .catch(() => NO_CAPABILITIES);
  }
  return cache;
}

export function useCapabilities(): { caps: Capabilities; loading: boolean } {
  const [state, setState] = useState<{ caps: Capabilities; loading: boolean }>({
    caps: NO_CAPABILITIES,
    loading: true,
  });
  useEffect(() => {
    let alive = true;
    void fetchCapabilities().then((caps) => alive && setState({ caps, loading: false }));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}
