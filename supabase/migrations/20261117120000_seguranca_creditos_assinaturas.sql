-- =====================================================================
-- Correções de segurança + créditos atômicos + assinaturas (Mercado Pago)
-- Compatível com o esquema original (profiles/documentos preservados).
-- Ver SEGURANCA_E_PRIVACIDADE.md e AUDITORIA_INICIAL.md.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) PROFILES: o usuário NÃO pode mais alterar plano/créditos pelo navegador.
--    (falha crítica do original: a policy de UPDATE liberava todas as colunas)
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;

CREATE POLICY "Users can update own profile name" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Privilégios por coluna: somente "nome" é editável pelo próprio usuário.
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (nome) ON public.profiles TO authenticated;

COMMENT ON COLUMN public.profiles.plano IS 'DEPRECIADO: a fonte da verdade é public.subscriptions (mantido por compatibilidade).';
COMMENT ON COLUMN public.profiles.creditos_usados IS 'DEPRECIADO: use public.usage_daily.';
COMMENT ON COLUMN public.profiles.creditos_limite IS 'DEPRECIADO: use public.plan_limits.';

-- ---------------------------------------------------------------------
-- 2) DOCUMENTOS: histórico só é gravado pelo servidor.
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can insert own documents" ON public.documentos;
REVOKE INSERT, UPDATE ON public.documentos FROM anon, authenticated;
GRANT SELECT, DELETE ON public.documentos TO authenticated;

-- ---------------------------------------------------------------------
-- 3) PLANOS E LIMITES
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.plan_limits (
  plan TEXT PRIMARY KEY,
  daily_credits INT NOT NULL CHECK (daily_credits >= 0),
  max_chars INT NOT NULL CHECK (max_chars > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.plan_limits (plan, daily_credits, max_chars) VALUES
  ('free', 5, 80000),
  ('pro', 200, 600000),
  ('empresas', 1000, 1500000)
ON CONFLICT (plan) DO NOTHING;

ALTER TABLE public.plan_limits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read plan limits" ON public.plan_limits FOR SELECT USING (true);
REVOKE INSERT, UPDATE, DELETE ON public.plan_limits FROM anon, authenticated;
GRANT SELECT ON public.plan_limits TO anon, authenticated;

-- ---------------------------------------------------------------------
-- 4) ASSINATURAS (fonte da verdade do plano)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL REFERENCES public.plan_limits(plan),
  period TEXT NOT NULL CHECK (period IN ('mensal', 'anual')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'past_due', 'paused', 'canceled')),
  provider TEXT NOT NULL DEFAULT 'mercadopago',
  provider_subscription_id TEXT UNIQUE,
  current_period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subscriptions_user_idx ON public.subscriptions(user_id, status);

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own subscriptions" ON public.subscriptions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
REVOKE INSERT, UPDATE, DELETE ON public.subscriptions FROM anon, authenticated;
GRANT SELECT ON public.subscriptions TO authenticated;

-- Sessões de checkout: a referência externa enviada ao Mercado Pago é o id desta linha
-- (gerado no servidor). O webhook só confia em referências que existem aqui.
CREATE TABLE IF NOT EXISTS public.checkout_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL REFERENCES public.plan_limits(plan),
  period TEXT NOT NULL CHECK (period IN ('mensal', 'anual')),
  amount_cents INT NOT NULL CHECK (amount_cents > 0),
  provider_preapproval_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'completed', 'expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.checkout_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.checkout_sessions FROM anon, authenticated;

-- Eventos de pagamento recebidos (idempotência de webhooks).
CREATE TABLE IF NOT EXISTS public.payment_events (
  id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL,
  event_key TEXT NOT NULL,
  topic TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ,
  error TEXT,
  UNIQUE (provider, event_key)
);
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_events FROM anon, authenticated;

-- Plano efetivo: assinatura ativa (ou em atraso dentro da tolerância) → plano; senão free.
CREATE OR REPLACE FUNCTION public.effective_plan(p_user UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT s.plan FROM public.subscriptions s
      WHERE s.user_id = p_user
        AND (s.status = 'active'
             OR (s.status = 'past_due' AND s.updated_at > now() - interval '7 days')
             OR (s.status = 'canceled' AND s.current_period_end IS NOT NULL AND s.current_period_end > now()))
      ORDER BY CASE s.plan WHEN 'empresas' THEN 2 WHEN 'pro' THEN 1 ELSE 0 END DESC, s.updated_at DESC
      LIMIT 1),
    'free');
$$;

-- ---------------------------------------------------------------------
-- 5) CRÉDITOS ATÔMICOS (reserva → confirmação ou estorno), dia em America/Sao_Paulo
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.usage_daily (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  used INT NOT NULL DEFAULT 0 CHECK (used >= 0),
  PRIMARY KEY (user_id, day)
);
ALTER TABLE public.usage_daily ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own usage" ON public.usage_daily
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
REVOKE INSERT, UPDATE, DELETE ON public.usage_daily FROM anon, authenticated;
GRANT SELECT ON public.usage_daily TO authenticated;

CREATE TABLE IF NOT EXISTS public.usage_events (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  operation TEXT NOT NULL,
  cost INT NOT NULL CHECK (cost > 0),
  status TEXT NOT NULL CHECK (status IN ('reserved', 'committed', 'refunded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS usage_events_user_idx ON public.usage_events(user_id, created_at DESC);
ALTER TABLE public.usage_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own usage events" ON public.usage_events
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
REVOKE INSERT, UPDATE, DELETE ON public.usage_events FROM anon, authenticated;
GRANT SELECT ON public.usage_events TO authenticated;

-- Reserva créditos de forma atômica e idempotente (mesmo p_request_id não cobra duas vezes).
-- O UPDATE condicional trava a linha do dia: requisições concorrentes não ultrapassam o limite.
CREATE OR REPLACE FUNCTION public.reserve_credits(p_user UUID, p_request_id UUID, p_operation TEXT, p_cost INT)
RETURNS TABLE (ok BOOLEAN, remaining INT, daily_limit INT, already BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_day DATE := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_limit INT;
  v_used INT;
  v_existing RECORD;
BEGIN
  IF p_user IS NULL OR p_request_id IS NULL THEN
    RAISE EXCEPTION 'parâmetros obrigatórios';
  END IF;
  IF p_cost < 1 OR p_cost > 50 THEN
    RAISE EXCEPTION 'custo inválido';
  END IF;

  SELECT pl.daily_credits INTO v_limit FROM public.plan_limits pl WHERE pl.plan = public.effective_plan(p_user);
  IF v_limit IS NULL THEN v_limit := 0; END IF;

  SELECT * INTO v_existing FROM public.usage_events e WHERE e.id = p_request_id;
  IF FOUND THEN
    IF v_existing.user_id <> p_user THEN
      RAISE EXCEPTION 'request id pertence a outro usuário';
    END IF;
    SELECT d.used INTO v_used FROM public.usage_daily d WHERE d.user_id = p_user AND d.day = v_day;
    RETURN QUERY SELECT v_existing.status <> 'refunded', GREATEST(v_limit - COALESCE(v_used, 0), 0), v_limit, true;
    RETURN;
  END IF;

  INSERT INTO public.usage_daily (user_id, day, used) VALUES (p_user, v_day, 0)
    ON CONFLICT (user_id, day) DO NOTHING;

  UPDATE public.usage_daily d SET used = d.used + p_cost
    WHERE d.user_id = p_user AND d.day = v_day AND d.used + p_cost <= v_limit
    RETURNING d.used INTO v_used;

  IF NOT FOUND THEN
    SELECT d.used INTO v_used FROM public.usage_daily d WHERE d.user_id = p_user AND d.day = v_day;
    RETURN QUERY SELECT false, GREATEST(v_limit - COALESCE(v_used, 0), 0), v_limit, false;
    RETURN;
  END IF;

  INSERT INTO public.usage_events (id, user_id, day, operation, cost, status)
    VALUES (p_request_id, p_user, v_day, left(p_operation, 64), p_cost, 'reserved');

  RETURN QUERY SELECT true, v_limit - v_used, v_limit, false;
END;
$$;

-- Confirma a cobrança após sucesso.
CREATE OR REPLACE FUNCTION public.commit_credits(p_request_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.usage_events SET status = 'committed', updated_at = now()
    WHERE id = p_request_id AND status = 'reserved';
  RETURN FOUND;
END;
$$;

-- Estorna créditos quando o processamento falha (nunca estorna duas vezes).
CREATE OR REPLACE FUNCTION public.refund_credits(p_request_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event RECORD;
BEGIN
  UPDATE public.usage_events SET status = 'refunded', updated_at = now()
    WHERE id = p_request_id AND status = 'reserved'
    RETURNING * INTO v_event;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  UPDATE public.usage_daily SET used = GREATEST(used - v_event.cost, 0)
    WHERE user_id = v_event.user_id AND day = v_event.day;
  RETURN true;
END;
$$;

-- Somente o servidor (service_role) pode reservar/confirmar/estornar.
REVOKE ALL ON FUNCTION public.reserve_credits(UUID, UUID, TEXT, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.commit_credits(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.refund_credits(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.effective_plan(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reserve_credits(UUID, UUID, TEXT, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.commit_credits(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.refund_credits(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.effective_plan(UUID) TO service_role, authenticated;

-- Resumo de uso do próprio usuário (para o painel).
CREATE OR REPLACE FUNCTION public.my_usage()
RETURNS TABLE (plan TEXT, used INT, daily_limit INT, day DATE)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.effective_plan(auth.uid()),
         COALESCE((SELECT d.used FROM public.usage_daily d WHERE d.user_id = auth.uid() AND d.day = (now() AT TIME ZONE 'America/Sao_Paulo')::date), 0),
         (SELECT pl.daily_credits FROM public.plan_limits pl WHERE pl.plan = public.effective_plan(auth.uid())),
         (now() AT TIME ZONE 'America/Sao_Paulo')::date;
$$;
REVOKE ALL ON FUNCTION public.my_usage() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_usage() TO authenticated;

-- Migra assinaturas existentes do esquema antigo (profiles.plano) — idempotente.
INSERT INTO public.subscriptions (user_id, plan, period, status, provider, provider_subscription_id)
SELECT p.id,
       CASE p.plano WHEN 'business' THEN 'empresas' ELSE p.plano END,
       'mensal', 'active', 'mercadopago', p.mercadopago_subscription_id
FROM public.profiles p
WHERE p.plano IN ('pro', 'business') AND p.mercadopago_subscription_id IS NOT NULL
ON CONFLICT (provider_subscription_id) DO NOTHING;

-- ---------------------------------------------------------------------
-- 6) RETENÇÃO: o novo produto não envia documentos ao Storage.
--    Limpeza do bucket legado e do histórico expirado (executar periodicamente).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.purge_expired_data()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT := 0;
BEGIN
  DELETE FROM storage.objects
    WHERE bucket_id = 'documentos-input' AND created_at < now() - interval '1 hour';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  DELETE FROM public.checkout_sessions WHERE status = 'created' AND created_at < now() - interval '2 days';
  DELETE FROM public.payment_events WHERE received_at < now() - interval '400 days';
  DELETE FROM public.usage_events WHERE created_at < now() - interval '400 days';
  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.purge_expired_data() FROM PUBLIC, anon, authenticated;

-- Agenda a limpeza a cada 15 min quando a extensão pg_cron estiver disponível.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.schedule('purge-expired-data', '*/15 * * * *', 'SELECT public.purge_expired_data();');
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron indisponível; agende public.purge_expired_data() externamente';
END;
$$;

-- Novos uploads no bucket legado deixam de ser permitidos (o app atual não usa Storage).
DROP POLICY IF EXISTS "Users can upload own documents" ON storage.objects;
