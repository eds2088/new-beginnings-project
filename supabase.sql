-- Minha Feira: rode este arquivo inteiro no Supabase (SQL Editor > New query > Run).
-- Pode rodar de novo sem problema.

create table if not exists public.feira_rooms (
  id   uuid   primary key,
  rev  bigint not null default 1,
  data jsonb  not null
);

-- A tabela fica fechada: o site só acessa os dados pelas duas funções abaixo,
-- e só quem conhece o UUID da "sala" (o link da família) consegue ler/gravar.
alter table public.feira_rooms enable row level security;
revoke all on public.feira_rooms from anon, authenticated;

create or replace function public.feira_read(p_id uuid)
returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_build_object('rev', rev, 'data', data) from public.feira_rooms where id = p_id
$$;

-- p_rev nulo = criar a sala. Caso contrário só grava se ninguém alterou antes (controle de conflito).
-- Retorna a nova revisão, ou nulo em caso de conflito.
create or replace function public.feira_write(p_id uuid, p_rev bigint, p_data jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare r bigint;
begin
  if jsonb_typeof(p_data) <> 'object' then raise exception 'Dados inválidos'; end if;
  if octet_length(p_data::text) > 2000000 then raise exception 'Limite de dados'; end if;
  if p_rev is null then
    insert into public.feira_rooms(id, data) values (p_id, p_data) on conflict do nothing returning rev into r;
  else
    update public.feira_rooms set data = p_data, rev = rev + 1 where id = p_id and rev = p_rev returning rev into r;
  end if;
  return r;
end $$;

revoke all on function public.feira_read(uuid) from public;
revoke all on function public.feira_write(uuid, bigint, jsonb) from public;
grant execute on function public.feira_read(uuid) to anon, authenticated;
grant execute on function public.feira_write(uuid, bigint, jsonb) to anon, authenticated;

-- ===== Caixa de pedidos da família (link de pedido) =====
-- A família só consegue ENVIAR, usando o código do link dela. Quem lê/retira os pedidos é o app do comprador (conhece a sala secreta).
create table if not exists public.feira_codes (
  code uuid primary key,
  room uuid not null
);
create table if not exists public.feira_inbox (
  id         bigint generated always as identity primary key,
  room       uuid not null,
  who        text not null,
  items      jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists feira_inbox_room_idx on public.feira_inbox(room);
alter table public.feira_codes enable row level security;
alter table public.feira_inbox enable row level security;
revoke all on public.feira_codes from anon, authenticated;
revoke all on public.feira_inbox from anon, authenticated;

create or replace function public.feira_register_code(p_room uuid, p_code uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.feira_codes where room = p_room) >= 20 then raise exception 'Limite de links'; end if;
  insert into public.feira_codes(code, room) values (p_code, p_room) on conflict (code) do nothing;
end $$;

create or replace function public.feira_pedido_send(p_code uuid, p_who text, p_items jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare r uuid; n bigint;
begin
  select room into r from public.feira_codes where code = p_code;
  if r is null then raise exception 'Link inválido'; end if;
  if p_who is null or length(trim(p_who)) not between 1 and 40 then raise exception 'Nome inválido'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 100 then raise exception 'Pedido inválido'; end if;
  if octet_length(p_items::text) > 20000 then raise exception 'Pedido grande demais'; end if;
  if (select count(*) from public.feira_inbox where room = r) >= 50 then raise exception 'Caixa de pedidos cheia'; end if;
  insert into public.feira_inbox(room, who, items) values (r, trim(p_who), p_items) returning id into n;
  return n;
end $$;

-- Retira (lê e apaga de uma vez): dois celulares do comprador nunca importam o mesmo pedido duas vezes.
create or replace function public.feira_inbox_take(p_room uuid)
returns jsonb language sql security definer set search_path = '' as $$
  with t as (delete from public.feira_inbox where room = p_room returning id, who, items, created_at)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'who', who, 'items', items, 'at', created_at) order by id), '[]'::jsonb) from t
$$;

revoke all on function public.feira_register_code(uuid, uuid) from public;
revoke all on function public.feira_pedido_send(uuid, text, jsonb) from public;
revoke all on function public.feira_inbox_take(uuid) from public;
grant execute on function public.feira_register_code(uuid, uuid) to anon, authenticated;
grant execute on function public.feira_pedido_send(uuid, text, jsonb) to anon, authenticated;
grant execute on function public.feira_inbox_take(uuid) to anon, authenticated;

-- ===== Andamento da feira para a família =====
create table if not exists public.feira_status (
  room       uuid primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.feira_status enable row level security;
revoke all on public.feira_status from anon, authenticated;
create or replace function public.feira_status_set(p_room uuid, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_data) <> 'object' then raise exception 'Dados inválidos'; end if;
  if octet_length(p_data::text) > 30000 then raise exception 'Resumo grande demais'; end if;
  insert into public.feira_status(room, data, updated_at) values (p_room, p_data, now())
  on conflict (room) do update set data = excluded.data, updated_at = now();
end $$;
create or replace function public.feira_status_get(p_code uuid)
returns jsonb language sql security definer set search_path = '' as $$
  select s.data from public.feira_codes c join public.feira_status s on s.room = c.room where c.code = p_code
$$;
revoke all on function public.feira_status_set(uuid, jsonb) from public;
revoke all on function public.feira_status_get(uuid) from public;
grant execute on function public.feira_status_set(uuid, jsonb) to anon, authenticated;
grant execute on function public.feira_status_get(uuid) to anon, authenticated;

-- ===== Cópias de segurança automáticas =====
-- Toda gravação de uma lista guarda uma cópia (no máx. 1 a cada 10 min, e sempre que o nº de feiras muda). Ficam as 300 mais recentes.
create table if not exists public.feira_backups (
  id bigint generated always as identity primary key, room uuid not null, rev bigint, data jsonb not null, created_at timestamptz not null default now());
create index if not exists feira_backups_room_idx on public.feira_backups(room, created_at desc);
alter table public.feira_backups enable row level security;
revoke all on public.feira_backups from anon, authenticated;
create or replace function public.feira_backup_trigger() returns trigger language plpgsql security definer set search_path = '' as $$
declare last_at timestamptz; last_hist int;
begin
  select b.created_at, jsonb_array_length(coalesce(b.data->'history','[]'::jsonb)) into last_at, last_hist
    from public.feira_backups b where b.room = new.id order by b.created_at desc limit 1;
  if last_at is null or last_at < now() - interval '10 minutes'
     or last_hist is distinct from jsonb_array_length(coalesce(new.data->'history','[]'::jsonb)) then
    insert into public.feira_backups(room, rev, data) values (new.id, new.rev, new.data);
    delete from public.feira_backups where room = new.id and id not in
      (select id from public.feira_backups where room = new.id order by created_at desc limit 300);
  end if;
  return new;
end $$;
revoke all on function public.feira_backup_trigger() from public, anon, authenticated;
drop trigger if exists feira_backup on public.feira_rooms;
create trigger feira_backup after insert or update on public.feira_rooms for each row execute function public.feira_backup_trigger();
-- Restaurar a versão de uma lista (pelo SQL Editor):
--   update public.feira_rooms set data = (select data from public.feira_backups where id = <ID_DO_BACKUP>), rev = rev + 1 where id = '<SALA>';

-- ===== Cache de preços de referência (Edge Function "precos", em supabase/functions/precos) =====
create table if not exists public.feira_precos (term text primary key, data jsonb, fetched_at timestamptz not null default now());
alter table public.feira_precos enable row level security;
revoke all on public.feira_precos from anon, authenticated;

-- ===== Pedido editável (a família pode editar ou cancelar um pedido já enviado) =====
alter table public.feira_inbox add column if not exists oid text;
drop function if exists public.feira_pedido_send(uuid, text, jsonb);
create or replace function public.feira_pedido_send(p_code uuid, p_who text, p_items jsonb, p_oid text default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare r uuid; n bigint;
begin
  select room into r from public.feira_codes where code = p_code;
  if r is null then raise exception 'Link inválido'; end if;
  if p_who is null or length(trim(p_who)) not between 1 and 40 then raise exception 'Nome inválido'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 100 then raise exception 'Pedido inválido'; end if;
  if jsonb_array_length(p_items) = 0 and p_oid is null then raise exception 'Pedido inválido'; end if;
  if octet_length(p_items::text) > 20000 then raise exception 'Pedido grande demais'; end if;
  if p_oid is not null and p_oid !~ '^[a-f0-9-]{36}$' then raise exception 'Pedido inválido'; end if;
  if p_oid is not null then
    update public.feira_inbox set who = trim(p_who), items = p_items where room = r and oid = p_oid returning id into n;
    if n is not null then return n; end if;
  end if;
  if (select count(*) from public.feira_inbox where room = r) >= 50 then raise exception 'Caixa de pedidos cheia'; end if;
  insert into public.feira_inbox(room, who, items, oid) values (r, trim(p_who), p_items, p_oid) returning id into n;
  return n;
end $$;
create or replace function public.feira_inbox_take(p_room uuid)
returns jsonb language sql security definer set search_path = '' as $$
  with t as (delete from public.feira_inbox where room = p_room returning id, who, items, created_at, oid)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'who', who, 'items', items, 'at', created_at, 'oid', oid) order by id), '[]'::jsonb) from t
$$;
revoke all on function public.feira_pedido_send(uuid, text, jsonb, text) from public;
grant execute on function public.feira_pedido_send(uuid, text, jsonb, text) to anon, authenticated;

-- ===== Manter o projeto gratuito ativo (não pausar por inatividade) =====
-- Todo dia o próprio banco chama a sua API pública (precisa das extensões pg_cron e pg_net).
create extension if not exists pg_cron;
create extension if not exists pg_net;
-- select cron.schedule('feira-keepalive', '17 6 * * *', $$ select net.http_post(url := 'https://<PROJETO>.supabase.co/rest/v1/rpc/feira_read',
--   headers := jsonb_build_object('Content-Type','application/json','apikey','<CHAVE_ANON>'), body := '{"p_id":"00000000-0000-4000-8000-000000000000"}'::jsonb) $$);
