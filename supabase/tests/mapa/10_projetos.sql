-- Testes da etapa 3 do WebGIS (migrations 373/373b/373c): quem vê, edita e gere um projeto do
-- Mapa das UCs. Roda no banco de PRODUÇÃO dentro de uma transação que SEMPRE é desfeita: o bloco
-- termina com RAISE EXCEPTION carregando o resultado ("OK n/n" ou a lista do que falhou). Nada fica gravado.
-- Os ids são de usuários reais (perfil e lotação conferidos em 20/12/2026); trocar se um deles sair.
--   super_admin (DIMA) ................ 54f52900-bc41-4a98-b43d-fe502b567398
--   técnico DEBIO (cria o projeto) ..... 87027241-31bd-44b3-901f-efe8f1373946
--   técnico DIVBIO (abaixo da DEBIO) ... 214e380e-27c3-4ee9-96dd-d38150186df4
--   técnico DERHQA (setor vizinho) ..... b063a9d0-c2e5-4c8d-9143-1a3697282ee4
--   gestor DEUC ....................... 1fa2d478-4b1d-4f73-9188-46c11a36526a
--   brigadista (sem o módulo Mapa) ..... 061d6948-be95-4055-945a-95bce30431e1
DO $$
DECLARE
  sa  uuid := '54f52900-bc41-4a98-b43d-fe502b567398';
  dono uuid := '87027241-31bd-44b3-901f-efe8f1373946';
  abaixo uuid := '214e380e-27c3-4ee9-96dd-d38150186df4';
  vizinho uuid := 'b063a9d0-c2e5-4c8d-9143-1a3697282ee4';
  gestor uuid := '1fa2d478-4b1d-4f73-9188-46c11a36526a';
  brig uuid := '061d6948-be95-4055-945a-95bce30431e1';
  p uuid; i uuid; r jsonb; v numeric; nm text[] := '{}'; rs boolean[] := '{}'; n int; ok int := 0; tot int := 0; falhas text := '';
  area jsonb := '{"type":"Polygon","coordinates":[[[-68.0,-10.0],[-67.99,-10.0],[-67.99,-9.99],[-68.0,-9.99],[-68.0,-10.0]]]}';
BEGIN
  -- troca do usuário logado = request.jwt.claims (auth.uid()) + papel authenticated

  PERFORM set_config('request.jwt.claims', json_build_object('sub', dono, 'role', 'authenticated')::text, true);
  EXECUTE 'set local role authenticated';
  p := projeto_salvar(NULL, '{"titulo":"Teste etapa 3","visibilidade":"setor"}');
  i := projeto_item_salvar(p, jsonb_build_object('tipo','area','nome','Área teste','geometria',area));
  nm := nm || 'dono cria projeto e item'::text; rs := rs || coalesce((p IS NOT NULL AND i IS NOT NULL), false);
  SELECT medida_ha INTO v FROM projeto_itens WHERE id = i;
  nm := nm || 'medida da área calculada (≈120 ha)'::text; rs := rs || coalesce((v BETWEEN 100 AND 130), false);
  nm := nm || 'dono gere'::text; rs := rs || coalesce((projeto_pode(p, 'gerir')), false);
  BEGIN
    PERFORM projeto_item_salvar(p, jsonb_build_object('tipo','area','nome','x','geometria','{"type":"Point","coordinates":[-68,-10]}'::jsonb));
    nm := nm || 'área com ponto é recusada'::text; rs := rs || coalesce((false), false);
  EXCEPTION WHEN OTHERS THEN nm := nm || 'área com ponto é recusada'::text; rs := rs || coalesce((SQLERRM LIKE 'projeto:%polígono%'), false); END;
  BEGIN
    PERFORM projeto_item_salvar(p, jsonb_build_object('tipo','ponto','nome','x','geometria','{"type":"Point","coordinates":[10,50]}'::jsonb));
    nm := nm || 'desenho fora do Acre é recusado'::text; rs := rs || coalesce((false), false);
  EXCEPTION WHEN OTHERS THEN nm := nm || 'desenho fora do Acre é recusado'::text; rs := rs || coalesce((SQLERRM LIKE '%fora da região%'), false); END;
  PERFORM projeto_diario_anotar(p, i, 'Primeira anotação do teste');
  r := projeto_detalhe(p);
  nm := nm || 'detalhe traz item, diário e eventos'::text; rs := rs || coalesce((jsonb_array_length(r->'itens') = 1 AND jsonb_array_length(r->'diario') = 1 AND jsonb_array_length(r->'eventos') >= 2), false);

  -- abaixo (DIVBIO) vê; vizinho (DERHQA) não; gestor vê; brigadista não
  PERFORM set_config('request.jwt.claims', json_build_object('sub', abaixo, 'role', 'authenticated')::text, true);
  nm := nm || 'setor de baixo vê'::text; rs := rs || coalesce((projeto_pode(p, 'ver')), false);
  nm := nm || 'setor de baixo não edita'::text; rs := rs || coalesce((NOT projeto_pode(p, 'editar')), false);
  SELECT count(*) INTO n FROM projeto_itens WHERE projeto_id = p;
  nm := nm || 'RLS: setor de baixo lê os itens'::text; rs := rs || coalesce((n = 1), false);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', vizinho, 'role', 'authenticated')::text, true);
  nm := nm || 'setor vizinho não vê'::text; rs := rs || coalesce((NOT projeto_pode(p, 'ver')), false);
  SELECT count(*) INTO n FROM projetos_analise WHERE id = p;
  nm := nm || 'RLS: vizinho não lê o projeto'::text; rs := rs || coalesce((n = 0), false);
  BEGIN
    PERFORM projeto_detalhe(p);
    nm := nm || 'vizinho não abre o detalhe'::text; rs := rs || coalesce((false), false);
  EXCEPTION WHEN OTHERS THEN nm := nm || 'vizinho não abre o detalhe'::text; rs := rs || coalesce((SQLSTATE = '42501'), false); END;
  BEGIN
    PERFORM projeto_item_salvar(p, jsonb_build_object('tipo','area','nome','intruso','geometria',area));
    nm := nm || 'vizinho não grava item'::text; rs := rs || coalesce((false), false);
  EXCEPTION WHEN OTHERS THEN nm := nm || 'vizinho não grava item'::text; rs := rs || coalesce((SQLSTATE = '42501'), false); END;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', gestor, 'role', 'authenticated')::text, true);
  nm := nm || 'gestor vê e gere'::text; rs := rs || coalesce((projeto_pode(p, 'ver') AND projeto_pode(p, 'gerir')), false);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', brig, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM projeto_salvar(NULL, '{"titulo":"Brigadista tenta"}');
    nm := nm || 'sem o módulo Mapa não cria projeto'::text; rs := rs || coalesce((false), false);
  EXCEPTION WHEN OTHERS THEN nm := nm || 'sem o módulo Mapa não cria projeto'::text; rs := rs || coalesce((SQLSTATE = '42501'), false); END;
  BEGIN
    INSERT INTO projeto_itens (projeto_id, tipo, nome, geom) VALUES (p, 'ponto', 'direto', ST_SetSRID(ST_MakePoint(-68,-10),4326));
    nm := nm || 'INSERT direto em projeto_itens é recusado'::text; rs := rs || coalesce((false), false);
  EXCEPTION WHEN OTHERS THEN nm := nm || 'INSERT direto em projeto_itens é recusado'::text; rs := rs || coalesce((SQLSTATE = '42501'), false); END;

  -- pessoas: vizinho como leitor passa a ver; como editor passa a editar, nunca a gerir
  PERFORM set_config('request.jwt.claims', json_build_object('sub', dono, 'role', 'authenticated')::text, true);
  PERFORM projeto_pessoas_salvar(p, jsonb_build_array(jsonb_build_object('usuario_id', vizinho, 'papel', 'leitor')));
  PERFORM set_config('request.jwt.claims', json_build_object('sub', vizinho, 'role', 'authenticated')::text, true);
  nm := nm || 'leitor escolhido vê e não edita'::text; rs := rs || coalesce((projeto_pode(p, 'ver') AND NOT projeto_pode(p, 'editar')), false);
  BEGIN
    PERFORM projeto_pessoas_salvar(p, '[]');
    nm := nm || 'leitor não muda as pessoas'::text; rs := rs || coalesce((false), false);
  EXCEPTION WHEN OTHERS THEN nm := nm || 'leitor não muda as pessoas'::text; rs := rs || coalesce((SQLSTATE = '42501'), false); END;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', dono, 'role', 'authenticated')::text, true);
  PERFORM projeto_pessoas_salvar(p, jsonb_build_array(jsonb_build_object('usuario_id', vizinho, 'papel', 'editor')));
  PERFORM set_config('request.jwt.claims', json_build_object('sub', vizinho, 'role', 'authenticated')::text, true);
  nm := nm || 'editor escolhido edita e não gere'::text; rs := rs || coalesce((projeto_pode(p, 'editar') AND NOT projeto_pode(p, 'gerir')), false);
  PERFORM projeto_item_salvar(p, jsonb_build_object('tipo','ponto','nome','Ponto do editor','geometria','{"type":"Point","coordinates":[-68.005,-9.995]}'::jsonb));
  SELECT count(*) INTO n FROM projeto_itens WHERE projeto_id = p AND ativo;
  nm := nm || 'editor grava item'::text; rs := rs || coalesce((n = 2), false);

  -- tirar da lista = ativo false (nada se apaga) e perde o acesso
  PERFORM set_config('request.jwt.claims', json_build_object('sub', dono, 'role', 'authenticated')::text, true);
  PERFORM projeto_pessoas_salvar(p, '[]');
  PERFORM set_config('request.jwt.claims', json_build_object('sub', vizinho, 'role', 'authenticated')::text, true);
  nm := nm || 'tirado da lista perde o acesso'::text; rs := rs || coalesce((NOT projeto_pode(p, 'ver')), false);
  EXECUTE 'reset role';
  SELECT count(*) INTO n FROM projeto_pessoas WHERE projeto_id = p AND NOT ativo;
  nm := nm || 'pessoa tirada fica registrada (ativo = false)'::text; rs := rs || coalesce((n = 1), false);
  EXECUTE 'set local role authenticated';

  -- privado: some para o gestor e para o setor; super_admin continua vendo
  PERFORM set_config('request.jwt.claims', json_build_object('sub', dono, 'role', 'authenticated')::text, true);
  PERFORM projeto_salvar(p, '{"titulo":"Teste etapa 3","visibilidade":"privado"}');
  PERFORM set_config('request.jwt.claims', json_build_object('sub', gestor, 'role', 'authenticated')::text, true);
  nm := nm || 'privado: gestor não vê'::text; rs := rs || coalesce((NOT projeto_pode(p, 'ver')), false);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', abaixo, 'role', 'authenticated')::text, true);
  nm := nm || 'privado: setor não vê'::text; rs := rs || coalesce((NOT projeto_pode(p, 'ver')), false);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', sa, 'role', 'authenticated')::text, true);
  nm := nm || 'privado: super_admin vê'::text; rs := rs || coalesce((projeto_pode(p, 'ver')), false);

  -- remover item: ativo false com motivo
  PERFORM set_config('request.jwt.claims', json_build_object('sub', dono, 'role', 'authenticated')::text, true);
  PERFORM projeto_item_remover(i, 'teste');
  SELECT count(*) INTO n FROM projeto_itens WHERE id = i AND NOT ativo AND removido_motivo = 'teste';
  nm := nm || 'item removido fica com ativo = false'::text; rs := rs || coalesce((n = 1), false);

  -- anônimo não executa nada
  EXECUTE 'reset role';
  nm := nm || 'anon sem EXECUTE nas RPCs'::text; rs := rs || coalesce((NOT has_function_privilege('anon', 'public.projeto_detalhe(uuid)', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.projeto_item_salvar(uuid, jsonb)', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.projetos_listar()', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public._projeto_evento(uuid, uuid, text, text)', 'EXECUTE')), false);

  tot := array_length(rs, 1);
  FOR n IN 1..tot LOOP
    IF rs[n] THEN ok := ok + 1; ELSE falhas := falhas || nm[n] || '; '; END IF;
  END LOOP;
  RAISE EXCEPTION 'RESULTADO % de % passaram. Falhas: %', ok, tot, falhas;
END $$;
