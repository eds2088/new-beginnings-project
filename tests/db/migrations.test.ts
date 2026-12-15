import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
let db: PGlite;

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

async function asUser<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(
    `SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${uid}', false);`,
  );
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);`);
  }
}
async function asService<T>(fn: () => Promise<T>): Promise<T> {
  await db.exec(`SET ROLE service_role;`);
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE;`);
  }
}
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(await readFile(`${root}tests/db/supabase-stub.sql`, "utf8"));
  const files = (await readdir(`${root}supabase/migrations`))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const f of files) await db.exec(await readFile(`${root}supabase/migrations/${f}`, "utf8"));
  await db.exec(`INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
    ('${A}', 'a@exemplo.com', '{"nome":"Ana"}'), ('${B}', 'b@exemplo.com', '{}');`);
}, 60_000);

describe("migrações Supabase", () => {
  it("cria o perfil automaticamente no cadastro", async () => {
    const r = await db.query<{ nome: string; plano: string }>(
      `SELECT nome, plano FROM public.profiles WHERE id = $1`,
      [A],
    );
    expect(r.rows[0]).toEqual({ nome: "Ana", plano: "free" });
  });

  it("impede o usuário de alterar o próprio plano ou créditos (falha do projeto original)", async () => {
    await expect(
      asUser(A, () => db.query(`UPDATE public.profiles SET plano = 'business' WHERE id = $1`, [A])),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(A, () =>
        db.query(`UPDATE public.profiles SET creditos_usados = 0 WHERE id = $1`, [A]),
      ),
    ).rejects.toThrow(/permission denied/);
    await asUser(A, () =>
      db.query(`UPDATE public.profiles SET nome = 'Ana Maria' WHERE id = $1`, [A]),
    );
    const r = await db.query<{ nome: string }>(`SELECT nome FROM public.profiles WHERE id = $1`, [
      A,
    ]);
    expect(r.rows[0].nome).toBe("Ana Maria");
  });

  it("usuário não consegue alterar o nome de outro usuário", async () => {
    await asUser(A, () => db.query(`UPDATE public.profiles SET nome = 'hack' WHERE id = $1`, [B]));
    const r = await db.query<{ nome: string }>(`SELECT nome FROM public.profiles WHERE id = $1`, [
      B,
    ]);
    expect(r.rows[0].nome).toBe("");
  });

  it("usuário não pode criar assinatura nem chamar as funções de crédito", async () => {
    await expect(
      asUser(A, () =>
        db.query(
          `INSERT INTO public.subscriptions (user_id, plan, period, status) VALUES ($1, 'pro', 'mensal', 'active')`,
          [A],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(A, () =>
        db.query(`SELECT * FROM public.reserve_credits($1, $2, 'resumo', 1)`, [A, uuid(999)]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(A, () => db.query(`SELECT public.refund_credits($1)`, [uuid(999)])),
    ).rejects.toThrow(/permission denied/);
  });

  it("reserva créditos de forma atômica, idempotente e respeita o limite diário (free = 3)", async () => {
    const reserve = (id: string, cost = 1) =>
      asService(() =>
        db.query<{ ok: boolean; remaining: number; daily_limit: number; already: boolean }>(
          `SELECT * FROM public.reserve_credits($1, $2, 'resumo', $3)`,
          [A, id, cost],
        ),
      );
    const r1 = await reserve(uuid(1), 2);
    expect(r1.rows[0]).toMatchObject({ ok: true, remaining: 1, daily_limit: 3, already: false });
    // mesma requisição repetida não cobra de novo
    const r1b = await reserve(uuid(1), 2);
    expect(r1b.rows[0]).toMatchObject({ ok: true, remaining: 1, already: true });
    const r2 = await reserve(uuid(2), 1);
    expect(r2.rows[0]).toMatchObject({ ok: true, remaining: 0 });
    const r3 = await reserve(uuid(3), 1);
    expect(r3.rows[0]).toMatchObject({ ok: false, remaining: 0 });
    // estorno devolve, e não estorna duas vezes
    expect(
      (
        await asService(() =>
          db.query<{ refund_credits: boolean }>(`SELECT public.refund_credits($1)`, [uuid(2)]),
        )
      ).rows[0].refund_credits,
    ).toBe(true);
    expect(
      (
        await asService(() =>
          db.query<{ refund_credits: boolean }>(`SELECT public.refund_credits($1)`, [uuid(2)]),
        )
      ).rows[0].refund_credits,
    ).toBe(false);
    // confirmado não pode ser estornado
    await asService(() => db.query(`SELECT public.commit_credits($1)`, [uuid(1)]));
    expect(
      (
        await asService(() =>
          db.query<{ refund_credits: boolean }>(`SELECT public.refund_credits($1)`, [uuid(1)]),
        )
      ).rows[0].refund_credits,
    ).toBe(false);
    const usage = await asUser(A, () =>
      db.query<{ used: number; daily_limit: number; plan: string }>(
        `SELECT * FROM public.my_usage()`,
      ),
    );
    expect(usage.rows[0]).toMatchObject({ plan: "free", used: 2, daily_limit: 3 });
  });

  it("request id de outro usuário é rejeitado", async () => {
    await expect(
      asService(() =>
        db.query(`SELECT * FROM public.reserve_credits($1, $2, 'resumo', 1)`, [B, uuid(1)]),
      ),
    ).rejects.toThrow(/outro usuário/);
  });

  it("assinatura ativa muda o plano efetivo e o limite", async () => {
    await db.query(
      `INSERT INTO public.subscriptions (user_id, plan, period, status, provider_subscription_id) VALUES ($1, 'pro', 'mensal', 'active', 'mp-123')`,
      [B],
    );
    const r = await asService(() =>
      db.query<{ ok: boolean; daily_limit: number }>(
        `SELECT * FROM public.reserve_credits($1, $2, 'traduzir', 10)`,
        [B, uuid(50)],
      ),
    );
    expect(r.rows[0]).toMatchObject({ ok: true, daily_limit: 60 });
    await db.query(
      `UPDATE public.subscriptions SET status = 'canceled', current_period_end = now() - interval '1 day' WHERE user_id = $1`,
      [B],
    );
    const plan = await db.query<{ effective_plan: string }>(`SELECT public.effective_plan($1)`, [
      B,
    ]);
    expect(plan.rows[0].effective_plan).toBe("free");
  });

  it("passe avulso vale só até current_period_end", async () => {
    const C = "33333333-3333-4333-8333-333333333333";
    await db.exec(`INSERT INTO auth.users (id, email) VALUES ('${C}', 'c@exemplo.com')`);
    await db.query(
      `INSERT INTO public.subscriptions (user_id, plan, period, status, provider_subscription_id, current_period_end) VALUES ($1, 'pro', 'passe-semana', 'active', 'pay_1', now() + interval '7 days')`,
      [C],
    );
    expect(
      (await db.query<{ effective_plan: string }>(`SELECT public.effective_plan($1)`, [C])).rows[0]
        .effective_plan,
    ).toBe("pro");
    await db.query(
      `UPDATE public.subscriptions SET current_period_end = now() - interval '1 minute' WHERE provider_subscription_id = 'pay_1'`,
    );
    expect(
      (await db.query<{ effective_plan: string }>(`SELECT public.effective_plan($1)`, [C])).rows[0]
        .effective_plan,
    ).toBe("free");
    await expect(
      db.query(
        `INSERT INTO public.subscriptions (user_id, plan, period, status) VALUES ($1, 'pro', 'passe-mes', 'active')`,
        [C],
      ),
    ).rejects.toThrow(/check/);
  });

  it("RLS: cada usuário vê só o próprio uso e as próprias assinaturas", async () => {
    const seenByA = await asUser(A, () =>
      db.query<{ user_id: string }>(`SELECT user_id FROM public.usage_daily`),
    );
    expect(seenByA.rows.every((r) => r.user_id === A)).toBe(true);
    const subsByA = await asUser(A, () => db.query(`SELECT * FROM public.subscriptions`));
    expect(subsByA.rows).toHaveLength(0);
    await expect(asUser(A, () => db.query(`SELECT * FROM public.payment_events`))).rejects.toThrow(
      /permission denied/,
    );
  });

  it("limpeza remove arquivos legados expirados do Storage", async () => {
    await db.query(
      `INSERT INTO storage.objects (bucket_id, name, created_at) VALUES ('documentos-input', '${A}/velho.pdf', now() - interval '2 hours'), ('documentos-input', '${A}/novo.pdf', now())`,
    );
    const r = await db.query<{ purge_expired_data: number }>(`SELECT public.purge_expired_data()`);
    expect(r.rows[0].purge_expired_data).toBe(1);
  });
});
