-- Eleva PMSP — corrige permissões de acesso e (re)cadastra o administrador. Seguro rodar mais de uma vez.
-- Em projetos novos do Supabase, tabelas criadas por SQL podem não vir liberadas para a API: libera de forma explícita.
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.admins to authenticated;
grant update (nome, foto, apelido) on public.profiles to authenticated;
grant select, insert, update, delete on public.respostas, public.anotacoes, public.simulados, public.preferencias to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Cadastra o administrador (a conta precisa já existir no site):
insert into public.admins (user_id) select id from auth.users where lower(email) = 'diogovcosta1@gmail.com' on conflict do nothing;

-- Conferência: deve listar 1 linha com o seu e-mail.
select u.email, a.user_id is not null as admin from auth.users u left join public.admins a on a.user_id = u.id order by u.created_at;
