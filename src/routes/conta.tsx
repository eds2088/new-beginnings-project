import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Coins, Download, Loader2, LogOut, Mail, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { seo } from "@/lib/seo";
import { useAuth } from "@/lib/auth";
import { ACCOUNTS_ENABLED } from "@/lib/env";
import { getSupabase } from "@/integrations/supabase/client";
import { authHeaders } from "@/lib/auth-client";
import { PLAN_BY_ID, type PlanId } from "@/config/plans";
import { blobFrom, downloadBlob } from "@/lib/files";
import { cn } from "@/lib/utils";

/** Validação leve dos parâmetros (voltar só aceita caminhos internos — evita redirecionamento aberto). */
function search(raw: Record<string, unknown>): { voltar?: string; pagamento?: string } {
  const voltar =
    typeof raw.voltar === "string" && /^\/(?!\/)[a-z0-9\-/?=&]*$/i.test(raw.voltar)
      ? raw.voltar
      : undefined;
  const pagamento = typeof raw.pagamento === "string" ? raw.pagamento.slice(0, 40) : undefined;
  return { ...(voltar ? { voltar } : {}), ...(pagamento ? { pagamento } : {}) };
}

export const Route = createFileRoute("/conta")({
  validateSearch: search,
  head: () =>
    seo({
      title: "Minha conta",
      description: "Entre, crie sua conta e acompanhe seus créditos e sua assinatura.",
      path: "/conta",
      noindex: true,
    }),
  component: AccountPage,
});

function AccountPage() {
  const { user, loading } = useAuth();
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash.includes("type=recovery"))
      setRecovery(true);
  }, []);
  if (!ACCOUNTS_ENABLED) {
    return (
      <div className="container-page max-w-lg py-16 text-center">
        <h1 className="font-display text-3xl font-bold">Contas em ativação</h1>
        <p className="mt-3 text-muted-foreground">
          O cadastro ainda não foi ativado neste site. Todas as ferramentas que rodam no navegador
          funcionam sem conta.
        </p>
        <Button asChild className="mt-6 rounded-full">
          <Link to="/ferramentas">Ver ferramentas</Link>
        </Button>
      </div>
    );
  }
  if (loading)
    return (
      <div className="container-page py-24 text-center">
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
      </div>
    );
  if (recovery && user) return <NewPassword onDone={() => setRecovery(false)} />;
  return user ? <Dashboard /> : <AuthForms />;
}

function Field({
  id,
  label,
  ...rest
}: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        className="h-12 w-full rounded-xl border bg-background px-3 text-base outline-none focus:border-primary"
        {...rest}
      />
    </div>
  );
}

function AuthForms() {
  const [mode, setMode] = useState<"entrar" | "criar" | "link" | "esqueci">("entrar");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const { voltar } = Route.useSearch();
  const navigate = useNavigate();
  const sb = getSupabase()!;
  const redirect = `${window.location.origin}/conta${voltar ? `?voltar=${encodeURIComponent(voltar)}` : ""}`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "entrar") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error)
          throw new Error(
            error.message.includes("Invalid") ? "E-mail ou senha incorretos." : error.message,
          );
        if (voltar) void navigate({ to: voltar });
      } else if (mode === "criar") {
        if (password.length < 8) throw new Error("Use uma senha com pelo menos 8 caracteres.");
        const { error } = await sb.auth.signUp({
          email,
          password,
          options: { data: { nome: name }, emailRedirectTo: redirect },
        });
        if (error) throw new Error(error.message);
        setSent("Enviamos um e-mail de confirmação. Abra o link para ativar sua conta.");
      } else if (mode === "link") {
        const { error } = await sb.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: redirect },
        });
        if (error) throw new Error(error.message);
        setSent("Enviamos um link de acesso para o seu e-mail.");
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/conta`,
        });
        if (error) throw new Error(error.message);
        setSent(
          "Se houver uma conta com esse e-mail, você receberá um link para criar uma nova senha.",
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível continuar.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-page max-w-md py-12">
      <h1 className="text-center font-display text-3xl font-bold">
        {mode === "criar"
          ? "Criar conta grátis"
          : mode === "esqueci"
            ? "Recuperar senha"
            : "Entrar"}
      </h1>
      <p className="mt-2 text-center text-sm text-muted-foreground">
        A conta é necessária só para a IA e as assinaturas. As demais ferramentas funcionam sem
        cadastro.
      </p>
      {sent ? (
        <div className="mt-8 rounded-2xl border bg-card p-6 text-center" role="status">
          <Mail className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
          <p className="mt-3">{sent}</p>
          <Button variant="ghost" className="mt-3" onClick={() => setSent(null)}>
            Voltar
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-4 rounded-3xl border bg-card p-6">
          {mode === "criar" && (
            <Field
              id="nome"
              label="Nome"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
            />
          )}
          <Field
            id="email"
            label="E-mail"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            inputMode="email"
          />
          {(mode === "entrar" || mode === "criar") && (
            <Field
              id="senha"
              label="Senha"
              type="password"
              required
              minLength={mode === "criar" ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "criar" ? "new-password" : "current-password"}
            />
          )}
          <Button type="submit" className="h-12 w-full rounded-full text-base" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {mode === "entrar"
              ? "Entrar"
              : mode === "criar"
                ? "Criar conta"
                : mode === "link"
                  ? "Enviar link de acesso"
                  : "Enviar link de recuperação"}
          </Button>
          {(mode === "entrar" || mode === "criar") && (
            <Button
              type="button"
              variant="outline"
              className="h-12 w-full rounded-full"
              onClick={() =>
                void sb.auth.signInWithOAuth({
                  provider: "google",
                  options: { redirectTo: redirect },
                })
              }
            >
              Continuar com Google
            </Button>
          )}
          <div className="flex flex-wrap justify-between gap-2 pt-2 text-sm">
            {mode !== "entrar" && (
              <button
                type="button"
                className="text-primary underline"
                onClick={() => setMode("entrar")}
              >
                Já tenho conta
              </button>
            )}
            {mode !== "criar" && (
              <button
                type="button"
                className="text-primary underline"
                onClick={() => setMode("criar")}
              >
                Criar conta
              </button>
            )}
            {mode === "entrar" && (
              <button
                type="button"
                className="text-primary underline"
                onClick={() => setMode("esqueci")}
              >
                Esqueci a senha
              </button>
            )}
            {mode === "entrar" && (
              <button
                type="button"
                className="text-primary underline"
                onClick={() => setMode("link")}
              >
                Entrar sem senha
              </button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Ao continuar, você concorda com os{" "}
            <Link to="/termos" className="underline">
              Termos de uso
            </Link>{" "}
            e a{" "}
            <Link to="/privacidade" className="underline">
              Política de privacidade
            </Link>
            .
          </p>
        </form>
      )}
    </div>
  );
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="container-page max-w-md py-12">
      <h1 className="text-center font-display text-3xl font-bold">Nova senha</h1>
      <form
        className="mt-8 space-y-4 rounded-3xl border bg-card p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          if (pw.length < 8) return toast.error("Use pelo menos 8 caracteres.");
          setBusy(true);
          const { error } = await getSupabase()!.auth.updateUser({ password: pw });
          setBusy(false);
          if (error) return toast.error(error.message);
          toast.success("Senha atualizada.");
          window.history.replaceState(null, "", "/conta");
          onDone();
        }}
      >
        <Field
          id="nova-senha"
          label="Nova senha"
          type="password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          autoComplete="new-password"
          minLength={8}
          required
        />
        <Button type="submit" className="h-12 w-full rounded-full" disabled={busy}>
          Salvar nova senha
        </Button>
      </form>
    </div>
  );
}

interface Usage {
  plan: PlanId;
  used: number;
  daily_limit: number;
}
interface Sub {
  plan: PlanId;
  status: string;
  period: string;
  current_period_end: string | null;
}
interface Doc {
  id: string;
  nome_original: string;
  tipo_operacao: string;
  created_at: string;
}

function Dashboard() {
  const { user } = useAuth();
  const sb = getSupabase()!;
  const [usage, setUsage] = useState<Usage | null>(null);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [history, setHistory] = useState<Doc[]>([]);
  const { pagamento } = Route.useSearch();

  const load = async () => {
    const [u, s, h] = await Promise.all([
      sb.rpc("my_usage"),
      sb
        .from("subscriptions")
        .select("plan,status,period,current_period_end")
        .order("updated_at", { ascending: false }),
      sb
        .from("documentos")
        .select("id,nome_original,tipo_operacao,created_at")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);
    const row = Array.isArray(u.data) ? u.data[0] : u.data;
    if (row) setUsage(row as Usage);
    setSubs((s.data ?? []) as Sub[]);
    setHistory((h.data ?? []) as Doc[]);
  };
  useEffect(() => {
    void load();
    if (pagamento)
      toast.message("Pagamento em processamento", {
        description: "Assim que o Mercado Pago confirmar, seu plano é atualizado automaticamente.",
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const active = subs.find((s) => ["active", "past_due", "pending"].includes(s.status));
  const post = async (path: string) => {
    const res = await fetch(path, { method: "POST", headers: await authHeaders() });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new Error(body.error ?? "Não foi possível concluir.");
  };

  return (
    <div className="container-page max-w-3xl py-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Minha conta</h1>
          <p className="text-sm text-muted-foreground">{user?.email}</p>
        </div>
        <Button variant="outline" className="rounded-full" onClick={() => void sb.auth.signOut()}>
          <LogOut className="h-4 w-4" aria-hidden="true" /> Sair
        </Button>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <section className="rounded-3xl border bg-card p-6" aria-labelledby="plano-atual">
          <h2 id="plano-atual" className="text-sm font-semibold text-muted-foreground">
            Plano
          </h2>
          <p className="mt-1 font-display text-3xl font-bold">
            {usage ? (PLAN_BY_ID[usage.plan]?.name ?? usage.plan) : "—"}
          </p>
          {active && (
            <p className="mt-1 text-sm text-muted-foreground">
              {active.status === "past_due"
                ? "Pagamento pendente — atualize o cartão no Mercado Pago."
                : active.status === "pending"
                  ? "Aguardando confirmação do pagamento."
                  : `Assinatura ${active.period}`}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {!active && (
              <Button asChild className="rounded-full">
                <Link to="/precos">Ver planos</Link>
              </Button>
            )}
            {active && (
              <Button
                variant="outline"
                className="rounded-full"
                onClick={async () => {
                  if (
                    !window.confirm(
                      "Cancelar a assinatura? Você mantém o acesso até o fim do período já pago.",
                    )
                  )
                    return;
                  try {
                    await post("/api/billing/cancel");
                    toast.success("Assinatura cancelada no Mercado Pago.");
                    void load();
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "Erro ao cancelar.");
                  }
                }}
              >
                Cancelar assinatura
              </Button>
            )}
          </div>
        </section>
        <section className="rounded-3xl border bg-card p-6" aria-labelledby="creditos">
          <h2
            id="creditos"
            className="flex items-center gap-2 text-sm font-semibold text-muted-foreground"
          >
            <Coins className="h-4 w-4 text-warning" aria-hidden="true" /> Créditos de IA hoje
          </h2>
          {usage ? (
            <>
              <p className="mt-1 font-display text-3xl font-bold">
                {Math.max(0, usage.daily_limit - usage.used)}{" "}
                <span className="text-base font-normal text-muted-foreground">
                  de {usage.daily_limit}
                </span>
              </p>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <div
                  className={cn(
                    "h-full rounded-full",
                    usage.used >= usage.daily_limit ? "bg-destructive" : "bg-primary",
                  )}
                  style={{
                    width: `${Math.min(100, (usage.used / Math.max(1, usage.daily_limit)) * 100)}%`,
                  }}
                />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Renova à meia-noite (horário de Brasília).
              </p>
            </>
          ) : (
            <p className="mt-2 text-muted-foreground">—</p>
          )}
        </section>
      </div>

      <section className="mt-8 rounded-3xl border bg-card p-6" aria-labelledby="historico">
        <h2 id="historico" className="font-display text-xl font-bold">
          Histórico de IA e servidor
        </h2>
        <p className="text-sm text-muted-foreground">
          Guardamos só o nome do arquivo, a operação e a data — nunca o conteúdo. As ferramentas
          locais não ficam registradas aqui.
        </p>
        {history.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">Nada por aqui ainda.</p>
        ) : (
          <ul className="mt-4 divide-y">
            {history.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0 truncate">{h.nome_original}</span>
                <span className="shrink-0 text-muted-foreground">
                  {h.tipo_operacao} · {new Date(h.created_at).toLocaleDateString("pt-BR")}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={async () => {
              const [p, s, u, d] = await Promise.all([
                sb.from("profiles").select("*"),
                sb.from("subscriptions").select("*"),
                sb.from("usage_events").select("*"),
                sb.from("documentos").select("*"),
              ]);
              const data = {
                exportado_em: new Date().toISOString(),
                perfil: p.data,
                assinaturas: s.data,
                uso: u.data,
                historico: d.data,
              };
              downloadBlob(blobFrom(JSON.stringify(data, null, 2), "json"), "meus-dados.json");
            }}
          >
            <Download className="h-4 w-4" aria-hidden="true" /> Baixar meus dados (LGPD)
          </Button>
          {history.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="rounded-full"
              onClick={async () => {
                await sb.from("documentos").delete().eq("user_id", user!.id);
                void load();
                toast.success("Histórico apagado.");
              }}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Apagar histórico
            </Button>
          )}
        </div>
      </section>

      <section
        className="mt-8 rounded-3xl border border-destructive/30 p-6"
        aria-labelledby="excluir"
      >
        <h2 id="excluir" className="font-display text-lg font-bold">
          Excluir conta
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Apaga sua conta, perfil, histórico e registros de uso. Assinaturas ativas precisam ser
          canceladas antes.
        </p>
        <Button
          variant="destructive"
          className="mt-4 rounded-full"
          onClick={async () => {
            if (
              !window.confirm("Excluir sua conta definitivamente? Esta ação não pode ser desfeita.")
            )
              return;
            try {
              await post("/api/account/delete");
              await sb.auth.signOut();
              toast.success("Conta excluída.");
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Erro ao excluir.");
            }
          }}
        >
          Excluir minha conta
        </Button>
      </section>
    </div>
  );
}
