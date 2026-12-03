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
