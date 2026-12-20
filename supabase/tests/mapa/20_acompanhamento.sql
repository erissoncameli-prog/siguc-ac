-- Testes da etapa 4 do WebGIS (migration 374): o que mudou, avisos a quem segue (sino), rotina diária com dedupe,
-- tarefas ligadas, situação do projeto fechando a notificação de origem e o "Criar projeto" do Painel do Gestor.
-- Roda no banco de PRODUÇÃO dentro de uma transação que SEMPRE é desfeita (RAISE no fim com o resultado).
-- Alerta e foco de teste são inseridos aqui (ponto dentro do Acre); nada fica gravado. Ids: ver 10_projetos.sql.
DO $$
DECLARE
  dono uuid := '87027241-31bd-44b3-901f-efe8f1373946';     -- técnico DEBIO
  abaixo uuid := '214e380e-27c3-4ee9-96dd-d38150186df4';   -- técnico DIVBIO (setor de baixo)
  vizinho uuid := 'b063a9d0-c2e5-4c8d-9143-1a3697282ee4';  -- técnico DERHQA (setor vizinho)
  p uuid; p2 uuid; al uuid; nt uuid; tf uuid; r jsonb; n int; c int; ok int := 0; tot int := 0; falhas text := '';
  nm text[] := '{}'; rs boolean[] := '{}';
  area jsonb := '{"type":"Polygon","coordinates":[[[-68.72,-10.62],[-68.70,-10.62],[-68.70,-10.60],[-68.72,-10.60],[-68.72,-10.62]]]}';
BEGIN
  -- alerta e foco novos dentro da área (como postgres, igual à coleta)
  INSERT INTO alertas_ambientais (fonte, tipo, severidade, data_referencia, geom, area_ha, criado_em)
  VALUES ('DETER', 'desmatamento', 'alta', current_date, ST_SetSRID(ST_MakePoint(-68.711, -10.611), 4326), 7.5, now())
  RETURNING id INTO al;
  INSERT INTO focos_calor (lat, lon, data_hora, geom, satelite, fonte)
  VALUES (-10.612, -68.712, now(), ST_SetSRID(ST_MakePoint(-68.712, -10.612), 4326), 'TESTE', 'FIRMS');

  PERFORM set_config('request.jwt.claims', json_build_object('sub', dono, 'role', 'authenticated')::text, true);
  EXECUTE 'set local role authenticated';
  p := projeto_salvar(NULL, '{"titulo":"Teste etapa 4","visibilidade":"setor"}');
  PERFORM projeto_item_salvar(p, jsonb_build_object('tipo','area','nome','Área teste','geometria',area));

  -- seguir escolhendo os avisos (setor de baixo): diário sim, alterações não
  PERFORM set_config('request.jwt.claims', json_build_object('sub', abaixo, 'role', 'authenticated')::text, true);
  PERFORM projeto_avisos_salvar(p, '{"alertas":true,"focos":true,"diario":true,"mudancas":false}');
  r := projeto_detalhe(p);
  nm := nm || 'seguir guarda a escolha dos avisos'::text; rs := rs || coalesce((r->'segue')::boolean AND (r->'avisos'->>'mudancas')::boolean = false, false);
  r := projeto_mudancas(p, now() - interval '1 day');
  nm := nm || 'o que mudou: alerta novo na área'::text; rs := rs || coalesce((r->>'n_alertas')::int >= 1 AND EXISTS (SELECT 1 FROM jsonb_array_elements(r->'alertas') x WHERE x->>'id' = al::text), false);
  nm := nm || 'o que mudou: foco novo na área'::text; rs := rs || coalesce((r->>'n_focos')::int >= 1, false);
  nm := nm || 'o que mudou: área desmatada somada'::text; rs := rs || coalesce((r->>'area_desmatada_ha')::numeric >= 7.5, false);
  -- a troca de usuário fica FORA do bloco de erro: o erro desfaz o set_config feito dentro dele
  PERFORM set_config('request.jwt.claims', json_build_object('sub', vizinho, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM projeto_mudancas(p, NULL);
    nm := nm || 'vizinho não lê o que mudou'::text; rs := rs || false;
  EXCEPTION WHEN OTHERS THEN nm := nm || 'vizinho não lê o que mudou'::text; rs := rs || coalesce(SQLSTATE = '42501', false); END;
  BEGIN
    PERFORM projeto_avisos_salvar(p, '{}');
    nm := nm || 'vizinho não segue projeto que não vê'::text; rs := rs || false;
  EXCEPTION WHEN OTHERS THEN nm := nm || 'vizinho não segue projeto que não vê'::text; rs := rs || coalesce(SQLSTATE = '42501', false); END;

  -- diário avisa quem segue; o segundo soma no mesmo aviso; alteração não avisa (escolha "não")
  PERFORM set_config('request.jwt.claims', json_build_object('sub', dono, 'role', 'authenticated')::text, true);
  PERFORM projeto_diario_anotar(p, NULL, 'Primeira anotação');
  PERFORM projeto_diario_anotar(p, NULL, 'Segunda anotação');
  PERFORM projeto_item_salvar(p, jsonb_build_object('tipo','ponto','nome','Ponto','geometria','{"type":"Point","coordinates":[-68.705,-10.605]}'::jsonb));
  EXECUTE 'reset role';
  SELECT count(*), max((meta->>'contagem')::int) INTO n, c FROM notificacoes WHERE destinatario_id = abaixo AND projeto_id = p AND meta->>'subtipo' = 'projeto_diario';
  nm := nm || 'diário: um aviso só, com contagem 2'::text; rs := rs || coalesce(n = 1 AND c = 2, false);
  SELECT count(*) INTO n FROM notificacoes WHERE destinatario_id = abaixo AND projeto_id = p AND meta->>'subtipo' = 'projeto_mudancas';
  nm := nm || 'alteração não avisa quem escolheu não'::text; rs := rs || coalesce(n = 0, false);
  SELECT count(*) INTO n FROM notificacoes WHERE destinatario_id = dono AND projeto_id = p;
  nm := nm || 'quem fez não é avisado'::text; rs := rs || coalesce(n = 0, false);

  -- rotina: avisa alerta e foco uma vez; rodar de novo não repete
  PERFORM projeto_avisos_rotina();
  SELECT count(*) INTO n FROM notificacoes WHERE destinatario_id = abaixo AND projeto_id = p AND meta->>'subtipo' IN ('projeto_alertas','projeto_focos');
  nm := nm || 'rotina avisa alerta e foco'::text; rs := rs || coalesce(n = 2, false);
  PERFORM projeto_avisos_rotina();
  SELECT sum((meta->>'contagem')::int) INTO c FROM notificacoes WHERE destinatario_id = abaixo AND projeto_id = p AND meta->>'subtipo' IN ('projeto_alertas','projeto_focos');
  nm := nm || 'rotina não repete (dedupe)'::text; rs := rs || coalesce(c = 2, false);

  -- novidades e visita: abrir o projeto marca os avisos como lidos
  EXECUTE 'set local role authenticated';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', abaixo, 'role', 'authenticated')::text, true);
  SELECT n_novidades, n_avisos INTO n, c FROM projetos_novidades() WHERE projeto_id = p;
  nm := nm || 'novidades antes da visita'::text; rs := rs || coalesce(n >= 4 AND c = 3, false);
  PERFORM projeto_marcar_visto(p);
  SELECT n_novidades, n_avisos INTO n, c FROM projetos_novidades() WHERE projeto_id = p;
  nm := nm || 'visita zera novidades e avisos'::text; rs := rs || coalesce(n = 0 AND c = 0, false);

  -- raio: só quem edita
  BEGIN
    PERFORM projeto_raio_salvar(p, 5);
    nm := nm || 'leitor não muda o raio'::text; rs := rs || false;
  EXCEPTION WHEN OTHERS THEN nm := nm || 'leitor não muda o raio'::text; rs := rs || coalesce(SQLSTATE = '42501', false); END;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', dono, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM projeto_raio_salvar(p, 50);
    nm := nm || 'raio acima de 20 km é recusado'::text; rs := rs || false;
  EXCEPTION WHEN OTHERS THEN nm := nm || 'raio acima de 20 km é recusado'::text; rs := rs || coalesce(SQLERRM LIKE '%20 km%', false); END;

  -- tarefa: pessoa de fora entra como leitora; ela conclui
  tf := projeto_tarefa_criar(p, vizinho, 'Ir a campo conferir', 'Ver o ramal', 48, NULL);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', vizinho, 'role', 'authenticated')::text, true);
  nm := nm || 'quem recebe tarefa passa a ver o projeto'::text; rs := rs || coalesce(projeto_pode(p, 'ver') AND NOT projeto_pode(p, 'editar'), false);
  r := projeto_detalhe(p);
  nm := nm || 'tarefa aparece no projeto, com concluir para quem recebeu'::text; rs := rs || coalesce(EXISTS (SELECT 1 FROM jsonb_array_elements(r->'tarefas') x WHERE x->>'id' = tf::text AND (x->>'pode_concluir')::boolean), false);
  PERFORM projeto_tarefa_concluir(tf, 'Feito');
  EXECUTE 'reset role';
  SELECT count(*) INTO n FROM notificacoes WHERE id = tf AND status = 'resolvida';
  nm := nm || 'tarefa concluída'::text; rs := rs || coalesce(n = 1, false);
  EXECUTE 'set local role authenticated';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', abaixo, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM projeto_tarefa_criar(p, vizinho, 'Outra', NULL, NULL, NULL);
    nm := nm || 'leitor não encaminha tarefa'::text; rs := rs || false;
  EXCEPTION WHEN OTHERS THEN nm := nm || 'leitor não encaminha tarefa'::text; rs := rs || coalesce(SQLSTATE = '42501', false); END;
  EXECUTE 'reset role';

  -- Painel do Gestor: notificação → projeto; concluir o projeto resolve a notificação
  INSERT INTO notificacoes (tipo, status, titulo, mensagem, destinatario_id, alerta_id) VALUES ('alerta_ambiental', 'gerada', 'Alerta teste', 'x', abaixo, al)
  RETURNING id INTO nt;
  EXECUTE 'set local role authenticated';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', vizinho, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM criar_projeto_de_notificacao(nt, 'Projeto do alerta', 'verificacao_campo', NULL);
    nm := nm || 'quem não recebeu não cria projeto da notificação'::text; rs := rs || false;
  EXCEPTION WHEN OTHERS THEN nm := nm || 'quem não recebeu não cria projeto da notificação'::text; rs := rs || coalesce(SQLSTATE = '42501', false); END;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', abaixo, 'role', 'authenticated')::text, true);
  p2 := criar_projeto_de_notificacao(nt, 'Projeto do alerta', 'verificacao_campo', NULL);
  EXECUTE 'reset role';
  SELECT count(*) INTO n FROM notificacoes WHERE id = nt AND projeto_id = p2 AND status = 'em_analise';
  nm := nm || 'notificação ligada ao projeto e em análise'::text; rs := rs || coalesce(n = 1, false);
  SELECT count(*) INTO n FROM projeto_itens WHERE projeto_id = p2 AND tipo = 'feicao' AND origem->>'alerta_id' = al::text;
  nm := nm || 'área do alerta entra como item'::text; rs := rs || coalesce(n = 1, false);
  SELECT count(*) INTO n FROM projeto_seguidores WHERE projeto_id = p2 AND usuario_id = abaixo AND ativo;
  nm := nm || 'quem criou passa a seguir'::text; rs := rs || coalesce(n = 1, false);
  EXECUTE 'set local role authenticated';
  PERFORM projeto_salvar(p2, '{"titulo":"Projeto do alerta","status":"concluido","visibilidade":"setor"}');
  EXECUTE 'reset role';
  SELECT count(*) INTO n FROM notificacoes WHERE id = nt AND status = 'resolvida';
  nm := nm || 'projeto concluído resolve a notificação de origem'::text; rs := rs || coalesce(n = 1, false);
  nm := nm || 'anon sem EXECUTE nas funções novas'::text; rs := rs || coalesce(
    NOT has_function_privilege('anon', 'public.projeto_mudancas(uuid, timestamptz)', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.criar_projeto_de_notificacao(uuid, text, tipo_projeto, text)', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public.projeto_avisos_rotina()', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public._projeto_avisar(uuid, text, text, uuid)', 'EXECUTE'), false);

  tot := array_length(rs, 1);
  FOR n IN 1..tot LOOP
    IF rs[n] THEN ok := ok + 1; ELSE falhas := falhas || nm[n] || '; '; END IF;
  END LOOP;
  RAISE EXCEPTION 'RESULTADO % de % passaram. Falhas: %', ok, tot, falhas;
END $$;
