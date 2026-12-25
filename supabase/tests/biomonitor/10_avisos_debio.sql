-- Avisos do Biomonitor só para o departamento dono do módulo (migration 391).
-- Roda em PRODUÇÃO numa transação que termina com RAISE — nada fica gravado.
DO $$
DECLARE v_alerta uuid; v_grupo uuid; v_t timestamptz := now(); v_n int; v_fora int; v_sa int; v_lista int;
BEGIN
  SELECT id, grupo_id INTO v_alerta, v_grupo FROM alertas_quelonios WHERE grupo_id IS NOT NULL ORDER BY criado_em DESC LIMIT 1;
  IF v_alerta IS NULL THEN RAISE EXCEPTION 'falhou 0: sem alerta'; END IF;
  PERFORM quelonio_emitir_notificacoes(v_alerta);

  -- 1. chegou a alguém, uma vez por pessoa
  SELECT count(*) INTO v_n FROM notificacoes WHERE tipo = 'alerta_quelonios' AND criado_em >= v_t;
  SELECT count(*) INTO v_lista FROM biomonitor_destinatarios(v_grupo);
  IF v_n = 0 OR v_n <> v_lista THEN RAISE EXCEPTION 'falhou 1: % avisos, % destinatários', v_n, v_lista; END IF;

  -- 2. ninguém de fora do dono do módulo, salvo coordenador do grupo
  SELECT count(*) INTO v_fora FROM notificacoes n
   WHERE n.tipo = 'alerta_quelonios' AND n.criado_em >= v_t
     AND NOT EXISTS (SELECT 1 FROM usuario_unidades(n.destinatario_id) x
                       JOIN modulo_unidades mu ON mu.unidade_org_id = x.unidade_org_id
                       JOIN modulos m ON m.id = mu.modulo_id AND m.chave = 'biomonitor')
     AND NOT EXISTS (SELECT 1 FROM monitores_biodiversidade m
                      WHERE m.usuario_id = n.destinatario_id AND m.funcao = 'coordenador' AND m.grupo_id = v_grupo);
  IF v_fora > 0 THEN RAISE EXCEPTION 'falhou 2: % de fora', v_fora; END IF;

  -- 3. módulo sem dono e grupo sem coordenador: cai nos super_admin, nunca em ninguém
  DELETE FROM modulo_unidades mu USING modulos m WHERE m.id = mu.modulo_id AND m.chave = 'biomonitor';
  SELECT count(*) INTO v_sa FROM usuarios WHERE ativo AND perfil = 'super_admin';
  SELECT count(*) INTO v_n FROM biomonitor_destinatarios(NULL);
  IF v_n <> v_sa OR v_n = 0 THEN RAISE EXCEPTION 'falhou 3: % de %', v_n, v_sa; END IF;

  -- 4. função interna
  IF has_function_privilege('anon', 'biomonitor_destinatarios(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'biomonitor_destinatarios(uuid)', 'EXECUTE') THEN RAISE EXCEPTION 'falhou 4'; END IF;

  RAISE EXCEPTION 'OK: % destinatários — desfeito de propósito', v_lista;
END $$;
