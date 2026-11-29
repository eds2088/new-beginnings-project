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
