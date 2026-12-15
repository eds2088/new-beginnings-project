import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { getSupabase } from "@/integrations/supabase/client";

/** Sessão do usuário (null quando contas não estão configuradas ou ninguém entrou). */
export function useAuth(): { user: User | null; session: Session | null; loading: boolean } {
  const [state, setState] = useState<{
    user: User | null;
    session: Session | null;
    loading: boolean;
  }>({
    user: null,
    session: null,
    loading: true,
  });
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setState({ user: null, session: null, loading: false });
      return;
    }
    let alive = true;
    void sb.auth.getSession().then(({ data }) => {
      if (alive)
        setState({ user: data.session?.user ?? null, session: data.session, loading: false });
    });
    const { data } = sb.auth.onAuthStateChange((_e, session) => {
      if (alive) setState({ user: session?.user ?? null, session, loading: false });
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return state;
}
