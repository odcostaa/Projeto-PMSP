-- Eleva PMSP — gestão de contas pelo Painel Admin: dar/tirar admin (só o DONO), filtros, exclusão de contas suspensas e registro de auditoria.
-- Rode depois do admin.sql (ou use instalar-tudo.sql, que já inclui tudo). Idempotente.

-- O "dono" é o único que promove/rebaixa administradores. Admins comuns não conseguem criar outros admins.
alter table public.admins add column if not exists dono boolean not null default false;
update public.admins set dono = true where user_id in (select id from auth.users where lower(email) = 'diogovcosta1@gmail.com');

create or replace function public.eh_dono() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()) and dono);
$$;
revoke all on function public.eh_dono() from public; grant execute on function public.eh_dono() to authenticated;

-- Registro de auditoria: toda ação sensível de admin fica gravada (só admins leem; ninguém altera pelo site).
create table if not exists public.admin_log (
  id bigint generated always as identity primary key,
  em timestamptz not null default now(),
  admin_id uuid, admin_email text, acao text not null, alvo_id uuid, alvo_email text, detalhe text
);
alter table public.admin_log enable row level security;
drop policy if exists "log: admins leem" on public.admin_log;
create policy "log: admins leem" on public.admin_log for select to authenticated using (public.eh_admin());
grant select on public.admin_log to authenticated;

create or replace function public._admin_registrar(p_acao text, p_alvo uuid, p_alvo_email text, p_detalhe text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.admin_log (admin_id, admin_email, acao, alvo_id, alvo_email, detalhe)
  values ((select auth.uid()), (select email from auth.users where id = (select auth.uid())), p_acao, p_alvo, p_alvo_email, p_detalhe);
end $$;
revoke all on function public._admin_registrar(text, uuid, text, text) from public;

-- Lista com filtro: todas | verificadas | nao_verificadas | suspensas | admins
drop function if exists public.admin_listar_usuarios(text, int, int);
create or replace function public.admin_listar_usuarios(p_busca text default '', p_filtro text default 'todas', p_limite int default 25, p_offset int default 0)
returns table (id uuid, nome text, apelido text, email text, criado_em timestamptz, ultimo_acesso timestamptz, suspenso boolean, admin boolean, dono boolean, verificado boolean, respostas bigint, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select p.id, p.nome, p.apelido, u.email::text, p.criado_em, u.last_sign_in_at, p.suspenso,
         exists (select 1 from public.admins a where a.user_id = p.id),
         exists (select 1 from public.admins a where a.user_id = p.id and a.dono),
         (u.email_confirmed_at is not null),
         (select count(*) from public.respostas r where r.user_id = p.id),
         count(*) over ()
  from public.profiles p join auth.users u on u.id = p.id
  where (coalesce(p_busca, '') = '' or p.apelido ilike '%' || p_busca || '%' or p.nome ilike '%' || p_busca || '%' or u.email ilike '%' || p_busca || '%')
    and case coalesce(p_filtro, 'todas')
          when 'verificadas' then u.email_confirmed_at is not null
          when 'nao_verificadas' then u.email_confirmed_at is null
          when 'suspensas' then p.suspenso
          when 'admins' then exists (select 1 from public.admins a where a.user_id = p.id)
          else true end
  order by p.criado_em desc
  limit least(greatest(p_limite, 1), 100) offset greatest(p_offset, 0);
end $$;
revoke all on function public.admin_listar_usuarios(text, text, int, int) from public;
grant execute on function public.admin_listar_usuarios(text, text, int, int) to authenticated;

-- Dar / tirar admin: SÓ o dono. Não vale para si mesmo nem para o dono; a conta alvo precisa ter e-mail confirmado e não estar suspensa.
create or replace function public.admin_definir_admin(p_user uuid, p_admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare alvo text;
begin
  if not public.eh_dono() then raise exception 'Somente o dono pode alterar administradores.' using errcode = '42501'; end if;
  if p_user = (select auth.uid()) then raise exception 'Você não pode alterar o próprio papel.'; end if;
  select u.email into alvo from auth.users u join public.profiles p on p.id = u.id
   where u.id = p_user and u.email_confirmed_at is not null and not p.suspenso;
  if alvo is null then raise exception 'A conta precisa existir, ter e-mail confirmado e não estar suspensa.'; end if;
  if p_admin then
    insert into public.admins (user_id) values (p_user) on conflict do nothing;
    perform public._admin_registrar('conceder_admin', p_user, alvo);
  else
    delete from public.admins where user_id = p_user and not dono;
    perform public._admin_registrar('remover_admin', p_user, alvo);
  end if;
end $$;
revoke all on function public.admin_definir_admin(uuid, boolean) from public;
grant execute on function public.admin_definir_admin(uuid, boolean) to authenticated;

-- Suspender/reativar (substitui a versão anterior: agora também registra na auditoria)
create or replace function public.admin_suspender(p_user uuid, p_suspenso boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare alvo text;
begin
  if not public.eh_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_user = (select auth.uid()) then raise exception 'Você não pode suspender a própria conta.'; end if;
  if exists (select 1 from public.admins where user_id = p_user) then raise exception 'Não é possível suspender um administrador. Remova o papel de admin antes.'; end if;
  select email into alvo from auth.users where id = p_user;
  update public.profiles set suspenso = p_suspenso where id = p_user;
  update auth.users set banned_until = case when p_suspenso then now() + interval '100 years' else null end where id = p_user;
  perform public._admin_registrar(case when p_suspenso then 'suspender' else 'reativar' end, p_user, alvo);
end $$;

-- Excluir conta: só contas JÁ SUSPENSAS, que não sejam admin nem a sua. Apaga login, perfil, respostas, anotações e simulados (irreversível).
create or replace function public.admin_excluir_conta(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare alvo text;
begin
  if not public.eh_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_user = (select auth.uid()) then raise exception 'Você não pode excluir a própria conta por aqui.'; end if;
  if exists (select 1 from public.admins where user_id = p_user) then raise exception 'Não é possível excluir um administrador.'; end if;
  if not exists (select 1 from public.profiles where id = p_user and suspenso) then raise exception 'Suspenda a conta antes de excluir.'; end if;
  select email into alvo from auth.users where id = p_user;
  perform public._admin_registrar('excluir_conta', p_user, alvo);
  delete from auth.users where id = p_user;
end $$;
revoke all on function public.admin_excluir_conta(uuid) from public;
grant execute on function public.admin_excluir_conta(uuid) to authenticated;
