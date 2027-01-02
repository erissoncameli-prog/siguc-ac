-- 486 — Primeiros cadastros: perguntas de Contratos e Projetos, e o acerto de três antigas. Decisões em docs/roteiro/agente.md (etapa 2).
-- NOVAS: cuida-contratos (Super Admin), contratos-vigentes (quem cuida dos contratos) e responsavel-projeto (quem gere os projetos).
-- ANTIGAS: `servidores` passa a ser de quem cuida do Quadro de pessoal; `donos` só conta projeto que já comprou; `acesso-monitor` não conta quem está com o contrato vencido.
-- As funções foram mexidas no lugar pelas 482 e 483: aqui também só se troca o trecho, a partir do que está no banco. Rodar de novo não muda nada.

DO $$ DECLARE r record; d text; n int; BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('_rot_catalogo()', 'cuida-contratos', $a$('chefias', 50, 'super', false, NULL), ('servidores', 60, 'super', false, NULL),$a$,
      $b$('cuida-contratos', 45, 'super', true, NULL), ('chefias', 50, 'super', false, NULL), ('servidores', 60, 'pessoal', false, NULL),
    ('responsavel-projeto', 70, 'projetos', false, NULL), ('contratos-vigentes', 80, 'contratos', true, 'cuida-contratos'),$b$),
    -- quem cuida dos contratos é a lista do módulo: a chefia da área lê, mas não cadastra
    ('_rot_pode(text,uuid)', '_ct_e_cuidador', $a$WHEN 'ti' THEN _ch_ti(u.id)$a$,
      $b$WHEN 'ti' THEN _ch_ti(u.id)
     WHEN 'contratos' THEN nivel_efetivo(u.id, 'contratos') = 'editar' OR _ct_e_cuidador(u.id)$b$),
    ('_rot_pode(text,uuid)', $b$IN ('projetos', $b$, $a$p_quem IN ('frota', $a$, $b$p_quem IN ('projetos', 'frota', $b$),
    -- o contrato de terceirização chega pela planilha do pessoal: sozinho, terminaria a pergunta sem ninguém responder. Projeto com tela própria (Fundo Amazônia, ASL) não entra
    ('_rot_conta(text)', 'cuida-contratos', $a$WHEN 'fonte' THEN falta$a$,
      $b$WHEN 'cuida-contratos' THEN falta := (NOT EXISTS (SELECT 1 FROM ct_cuidadores WHERE _ct_e_cuidador(usuario_id)))::int;
  WHEN 'contratos-vigentes' THEN falta := (NOT EXISTS (SELECT 1 FROM ct_contratos WHERE ativo AND NOT terceirizado AND (encerrado_em IS NULL OR encerrado_em > h) AND (fim IS NULL OR fim >= h)))::int;
  WHEN 'responsavel-projeto' THEN SELECT count(*) FILTER (WHERE responsavel_id IS NULL), count(*) INTO falta, total FROM projetos_institucionais WHERE itens IS NULL AND situacao IS DISTINCT FROM 'encerrado';
  WHEN 'fonte' THEN falta$b$),
    ('_rot_conta(text)', 'UNION SELECT projeto FROM pat_vinculos', $a$INTO falta, total FROM projetos_institucionais WHERE ativo;$a$,
      $b$INTO falta, total FROM projetos_institucionais
     WHERE ativo AND codigo IN (SELECT projeto FROM _pat_plano() WHERE comprado UNION SELECT projeto FROM pat_vinculos WHERE papel = 'comprado' AND ate IS NULL);$b$),
    ('_rot_conta(text)', $b$monitores_biodiversidade WHERE status = 'ativo' AND (data_fim$b$, $a$WHEN 'acesso-monitor' THEN SELECT count(*) FILTER (WHERE usuario_id IS NULL), count(*) INTO falta, total FROM monitores_biodiversidade WHERE status = 'ativo';$a$,
      $b$WHEN 'acesso-monitor' THEN SELECT count(*) FILTER (WHERE usuario_id IS NULL), count(*) INTO falta, total FROM monitores_biodiversidade WHERE status = 'ativo' AND (data_fim IS NULL OR data_fim >= h);$b$),
    -- a pergunta de um grupo pode esperar a de outro (contratos-vigentes espera a do Super Admin): quem não vê a primeira também precisa saber que ela terminou
    ('roteiro_passos()', 'c.quem <> r.quem', $a$IF r.depende IS NOT NULL AND NOT r.depende = ANY (v_feitos) THEN espera := r.depende;$a$,
      $b$IF r.depende IS NOT NULL AND NOT r.depende = ANY (v_feitos) AND NOT EXISTS (SELECT 1 FROM _rot_catalogo() c WHERE c.passo = r.depende AND c.quem <> r.quem
          AND (EXISTS (SELECT 1 FROM roteiro_feitos z WHERE z.passo = c.passo) OR (SELECT k.falta FROM _rot_conta(c.passo) k) = 0)) THEN espera := r.depende;$b$)
  ) z(funcao, marca, de, para) LOOP
    d := pg_get_functiondef(('public.' || r.funcao)::regprocedure);
    CONTINUE WHEN position(r.marca IN d) > 0;
    n := (length(d) - length(replace(d, r.de, ''))) / length(r.de);
    IF n <> 1 THEN RAISE EXCEPTION '486: esperava achar o trecho uma vez em %, achei %', r.funcao, n; END IF;
    EXECUTE replace(d, r.de, r.para);
  END LOOP;
END $$;
