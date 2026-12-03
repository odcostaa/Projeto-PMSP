-- Eleva PMSP — admin, preferências por conta e funções do painel. Rode DEPOIS do schema.sql. Idempotente.

-- ===== Administradores =====
create table if not exists public.admins (user_id uuid primary key references auth.users(id) on delete cascade, criado_em timestamptz not null default now());
alter table public.admins enable row level security;
drop policy if exists "admins: ler a própria linha" on public.admins;
create policy "admins: ler a própria linha" on public.admins for select to authenticated using (user_id = (select auth.uid()));
-- (sem policy de insert/update/delete: só o SQL Editor/dono do banco cria ou remove admins)

create or replace function public.eh_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;
revoke all on function public.eh_admin() from public; grant execute on function public.eh_admin() to authenticated;

-- ===== Suspensão de contas (o aluno NÃO consegue editar esse campo) =====
alter table public.profiles add column if not exists suspenso boolean not null default false;
revoke update on public.profiles from authenticated;
grant update (nome, foto, apelido) on public.profiles to authenticated;

-- ===== Preferências de cada conta (tema, fonte, e o que vier) =====
create table if not exists public.preferencias (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  dados jsonb not null default '{}'::jsonb check (octet_length(dados::text) < 20000),
  atualizado_em timestamptz not null default now()
);
alter table public.preferencias enable row level security;
drop policy if exists "preferencias: dono" on public.preferencias;
create policy "preferencias: dono" on public.preferencias for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ===== Funções do Painel Admin (cada uma confere se quem chama é admin) =====
create or replace function public.admin_stats() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'contas', (select count(*) from public.profiles),
    'novas_24h', (select count(*) from public.profiles where criado_em > now() - interval '24 hours'),
    'novas_7d', (select count(*) from public.profiles where criado_em > now() - interval '7 days'),
    'confirmadas', (select count(*) from auth.users where email_confirmed_at is not null),
    'suspensas', (select count(*) from public.profiles where suspenso),
    'respostas', (select count(*) from public.respostas),
    'acerto_pct', (select coalesce(round(100.0 * avg(case when correta then 1 else 0 end), 1), 0) from public.respostas),
    'simulados', (select count(*) from public.simulados),
    'ativos_7d', (select count(distinct user_id) from public.respostas where respondida_em > now() - interval '7 days'),
    'cadastros_14d', (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d), '[]'::jsonb) from (
        select (criado_em at time zone 'America/Sao_Paulo')::date as d, count(*) as n from public.profiles where criado_em > now() - interval '14 days' group by 1) x),
    'respostas_14d', (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d), '[]'::jsonb) from (
        select (respondida_em at time zone 'America/Sao_Paulo')::date as d, count(*) as n from public.respostas where respondida_em > now() - interval '14 days' group by 1) y)
  );
end $$;

create or replace function public.admin_listar_usuarios(p_busca text default '', p_limite int default 25, p_offset int default 0)
returns table (id uuid, nome text, apelido text, email text, criado_em timestamptz, ultimo_acesso timestamptz, suspenso boolean, admin boolean, respostas bigint, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select p.id, p.nome, p.apelido, u.email::text, p.criado_em, u.last_sign_in_at, p.suspenso,
         exists (select 1 from public.admins a where a.user_id = p.id),
         (select count(*) from public.respostas r where r.user_id = p.id),
         count(*) over ()
  from public.profiles p join auth.users u on u.id = p.id
  where coalesce(p_busca, '') = '' or p.apelido ilike '%' || p_busca || '%' or p.nome ilike '%' || p_busca || '%' or u.email ilike '%' || p_busca || '%'
  order by p.criado_em desc
  limit least(greatest(p_limite, 1), 100) offset greatest(p_offset, 0);
end $$;

create or replace function public.admin_suspender(p_user uuid, p_suspenso boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_user = (select auth.uid()) then raise exception 'Você não pode suspender a própria conta.'; end if;
  if exists (select 1 from public.admins where user_id = p_user) then raise exception 'Não é possível suspender outro administrador.'; end if;
  update public.profiles set suspenso = p_suspenso where id = p_user;
  update auth.users set banned_until = case when p_suspenso then now() + interval '100 years' else null end where id = p_user;
end $$;

revoke all on function public.admin_stats() from public;
revoke all on function public.admin_listar_usuarios(text, int, int) from public;
revoke all on function public.admin_suspender(uuid, boolean) from public;
grant execute on function public.admin_stats() to authenticated;
grant execute on function public.admin_listar_usuarios(text, int, int) to authenticated;
grant execute on function public.admin_suspender(uuid, boolean) to authenticated;

-- ===== Administrador (se o painel não aparecer, rode também supabase/corrigir-admin.sql) =====
insert into public.admins (user_id) select id from auth.users where lower(email) = 'diogovcosta1@gmail.com' on conflict do nothing;
