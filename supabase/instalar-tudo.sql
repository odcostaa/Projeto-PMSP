-- Eleva PMSP — INSTALAÇÃO COMPLETA do banco. Cole TUDO no SQL Editor e clique em Run (uma vez; pode repetir sem problema).
-- Contém: schema.sql + admin.sql + permissões + perfis das contas já existentes + cadastro do administrador.

-- Eleva PMSP — esquema do banco (Supabase/Postgres). Cole no SQL Editor e execute UMA vez. É idempotente.
-- Regra de ouro: toda tabela tem RLS ligada; cada aluno só acessa as próprias linhas.

-- ===== Perfis =====
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 60),
  apelido text not null check (apelido ~ '^[A-Za-z0-9_]{3,20}$'),
  foto text,
  criado_em timestamptz not null default now()
);
create unique index if not exists profiles_apelido_uq on public.profiles (lower(apelido));
alter table public.profiles enable row level security;
drop policy if exists "perfil: ler o próprio" on public.profiles;
create policy "perfil: ler o próprio" on public.profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists "perfil: editar o próprio" on public.profiles;
create policy "perfil: editar o próprio" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Cria o perfil quando a conta nasce (e-mail ou Google). Gera apelido único se o informado faltar ou já existir.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare base text; cand text; nm text; meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  base := regexp_replace(coalesce(nullif(meta->>'apelido',''), split_part(coalesce(new.email,'aluno'), '@', 1)), '[^A-Za-z0-9_]', '', 'g');
  if char_length(base) < 3 then base := 'aluno' || base; end if;
  base := left(base, 20); cand := base;
  while exists (select 1 from public.profiles where lower(apelido) = lower(cand)) or lower(cand) in ('admin','eleva','suporte') loop
    cand := left(base, 15) || (floor(random() * 9000) + 1000)::int::text;
  end loop;
  nm := left(coalesce(nullif(trim(meta->>'nome'),''), nullif(trim(meta->>'full_name'),''), split_part(coalesce(new.email,'Aluno'), '@', 1)), 60);
  if char_length(nm) < 2 then nm := 'Aluno'; end if;
  insert into public.profiles (id, nome, apelido, foto) values (new.id, nm, cand, nullif(meta->>'avatar_url',''));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Checagem de apelido no cadastro (só devolve verdadeiro/falso; não expõe dados).
create or replace function public.apelido_disponivel(p_apelido text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_apelido ~ '^[A-Za-z0-9_]{3,20}$' and lower(p_apelido) not in ('admin','eleva','suporte')
     and not exists (select 1 from public.profiles where lower(apelido) = lower(p_apelido));
$$;
revoke all on function public.apelido_disponivel(text) from public;
grant execute on function public.apelido_disponivel(text) to anon, authenticated;

-- ===== Histórico individual =====
create table if not exists public.respostas (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  questao_id text not null check (char_length(questao_id) <= 80),
  alternativa char(1) check (alternativa in ('A','B','C','D','E')),
  correta boolean not null,
  origem text not null default 'prova' check (origem in ('prova','simulado')),
  respondida_em timestamptz not null default now()
);
create index if not exists respostas_user_q_idx on public.respostas (user_id, questao_id, respondida_em desc);
alter table public.respostas enable row level security;
drop policy if exists "respostas: dono" on public.respostas;
create policy "respostas: dono" on public.respostas for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table if not exists public.anotacoes (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  questao_id text not null check (char_length(questao_id) <= 80),
  texto text not null default '' check (char_length(texto) <= 5000),
  marcada boolean not null default false,
  atualizado_em timestamptz not null default now(),
  primary key (user_id, questao_id)
);
alter table public.anotacoes enable row level security;
drop policy if exists "anotacoes: dono" on public.anotacoes;
create policy "anotacoes: dono" on public.anotacoes for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table if not exists public.simulados (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now(),
  nota numeric check (nota between 0 and 100),
  dados jsonb not null check (octet_length(dados::text) < 300000)
);
create index if not exists simulados_user_idx on public.simulados (user_id, criado_em desc);
alter table public.simulados enable row level security;
drop policy if exists "simulados: dono" on public.simulados;
create policy "simulados: dono" on public.simulados for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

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


-- ===== Permissões da API (projetos novos do Supabase não liberam tabelas criadas por SQL automaticamente) =====
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.admins to authenticated;
grant update (nome, foto, apelido) on public.profiles to authenticated;
grant select, insert, update, delete on public.respostas, public.anotacoes, public.simulados, public.preferencias to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ===== Perfis para contas criadas ANTES deste esquema existir =====
insert into public.profiles (id, nome, apelido, foto)
select u.id,
       left(coalesce(nullif(trim(u.raw_user_meta_data->>'nome'), ''), split_part(coalesce(u.email, 'Aluno'), '@', 1)), 60),
       case when u.raw_user_meta_data->>'apelido' ~ '^[A-Za-z0-9_]{3,20}$' then u.raw_user_meta_data->>'apelido' else 'aluno' || substr(replace(u.id::text, '-', ''), 1, 8) end,
       nullif(u.raw_user_meta_data->>'avatar_url', '')
from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict do nothing;

-- ===== Administrador =====
insert into public.admins (user_id) select id from auth.users where lower(email) = 'diogovcosta1@gmail.com' on conflict do nothing;

-- ===== Conferência: deve listar o seu e-mail com admin = true =====
select u.email, p.apelido, a.user_id is not null as admin from auth.users u left join public.profiles p on p.id = u.id left join public.admins a on a.user_id = u.id order by u.created_at;
