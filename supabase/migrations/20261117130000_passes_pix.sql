-- =====================================================================
-- Passes avulsos (Pix/cartão, sem renovação automática) via Checkout Pro do Mercado Pago.
-- Um passe libera o plano Pro por 1 ou 7 dias (current_period_end).
-- =====================================================================

ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_period_check;
ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_period_check
  CHECK (period IN ('mensal', 'anual', 'passe-dia', 'passe-semana'));

ALTER TABLE public.checkout_sessions DROP CONSTRAINT IF EXISTS checkout_sessions_period_check;
ALTER TABLE public.checkout_sessions ADD CONSTRAINT checkout_sessions_period_check
  CHECK (period IN ('mensal', 'anual', 'passe-dia', 'passe-semana'));

-- Plano efetivo considerando passes: valem só até current_period_end.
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
        AND (
          (s.period LIKE 'passe-%' AND s.status = 'active' AND s.current_period_end > now())
          OR (s.period NOT LIKE 'passe-%' AND (
                s.status = 'active'
                OR (s.status = 'past_due' AND s.updated_at > now() - interval '7 days')
                OR (s.status = 'canceled' AND s.current_period_end IS NOT NULL AND s.current_period_end > now())))
        )
      ORDER BY CASE s.plan WHEN 'empresas' THEN 2 WHEN 'pro' THEN 1 ELSE 0 END DESC, s.updated_at DESC
      LIMIT 1),
    'free');
$$;
REVOKE ALL ON FUNCTION public.effective_plan(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.effective_plan(UUID) TO service_role, authenticated;
