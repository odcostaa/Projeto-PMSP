/* Configuração das contas do Eleva PMSP.
   provedor: 'supabase' -> contas reais (js/auth/adapter-supabase.js). A chave abaixo é a PUBLISHABLE (pública por design);
             a segurança vem das regras RLS do banco (supabase/schema.sql). NUNCA coloque aqui a chave secret/service_role.
             'demo'     -> modo de teste local, sem banco.   'nenhum' -> login desativado.
   google: false esconde o botão "Continuar com o Google" até o provedor ser ativado no Supabase.
   Para testar a interface sem banco: abra o site com ?demo=1. */
window.ELEVA_AUTH = {
  provedor: 'supabase',
  google: false,
  supabase: { url: 'https://jksswjyewhqfqpxjlsgs.supabase.co', chave: 'sb_publishable_Q4n6yTcYzVPUd55V2yU8dA_eahd2LAW' }
};
