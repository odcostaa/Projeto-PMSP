/* Configuração das contas do Eleva PMSP.
   provedor: 'demo'    -> MODO DE TESTE atual: contas locais neste navegador, sem banco, só para validar a interface [estado atual]
             'nenhum'  -> interface visível, login desativado (nada é bloqueado no app) [estado atual]
             'supabase' | 'firebase' -> adaptador real (arquivo js/auth/adapter-<nome>.js, a criar na integração)
   Para testar a interface sem banco: abra o site com ?demo=1 (sessão só na aba, nada é gravado). */
window.ELEVA_AUTH = { provedor: 'demo' };
