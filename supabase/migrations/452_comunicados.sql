-- 452 — Comunicados com ciência, no Painel de Tarefas, como no DIMA (29/12/2026, pedido do dono).
--
-- A chefia envia ao setor dela e aos de baixo; o Super Admin, a todos. Quem recebe confirma com "Estou ciente", e quem enviou vê quem
--   falta e lembra. Sai na hora ou agendado (a rotina de 5 minutos publica). Enviado não muda: para corrigir, retifica-se (um comunicado
--   novo, ligado ao primeiro). Quem recebe é definido na hora do envio: quem entra no setor depois não recebe o antigo.
-- Só chega a quem abre o Painel de Tarefas. Tudo por função: as tabelas não têm policy nem GRANT.

CREATE TABLE IF NOT EXISTS comunicados (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo       text NOT NULL CHECK (length(titulo) BETWEEN 3 AND 160),
  texto        text NOT NULL CHECK (length(texto) BETWEEN 10 AND 8000),
  situacao     text NOT NULL DEFAULT 'rascunho' CHECK (situacao IN ('rascunho', 'agendado', 'enviado', 'descartado')),
  para_todos   boolean NOT NULL DEFAULT false,
  para_setores uuid[] NOT NULL DEFAULT '{}',
  para_pessoas uuid[] NOT NULL DEFAULT '{}',
  retifica_id  uuid REFERENCES comunicados(id),
  criado_por   uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em    timestamptz NOT NULL DEFAULT now(),
  enviar_em    timestamptz,
  enviado_em   timestamptz,
  lembrado_em  timestamptz
);
CREATE INDEX IF NOT EXISTS idx_comunicados_agenda ON comunicados (enviar_em) WHERE situacao = 'agendado';
CREATE TABLE IF NOT EXISTS comunicado_pessoas (
  comunicado_id uuid NOT NULL REFERENCES comunicados(id),
  usuario_id    uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  lido_em       timestamptz,
  ciente_em     timestamptz,
  PRIMARY KEY (comunicado_id, usuario_id)
);
CREATE INDEX IF NOT EXISTS idx_comunicado_pessoas_usuario ON comunicado_pessoas (usuario_id);
CREATE TABLE IF NOT EXISTS comunicado_anexos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  comunicado_id uuid NOT NULL REFERENCES comunicados(id),
  caminho       text NOT NULL UNIQUE,   -- <comunicado>/<arquivo> no bucket tarefas-anexos
  nome          text NOT NULL CHECK (length(nome) BETWEEN 1 AND 200),
  ativo         boolean NOT NULL DEFAULT true,
  criado_em     timestamptz NOT NULL DEFAULT clock_timestamp()
);
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['comunicados', 'comunicado_pessoas', 'comunicado_anexos'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
END $$;

-- ── Peças internas ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION _comunicado_super(p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM usuarios WHERE id = p AND ativo AND perfil = 'super_admin')
$$;
-- Os setores para onde a pessoa envia: os da chefia dela, ou todos os que têm gente, para o Super Admin
CREATE OR REPLACE FUNCTION _comunicado_setores(p uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN _comunicado_super(p) THEN ARRAY(SELECT id FROM unidades_organizacionais WHERE tipo::text IN ('secretaria', 'diretoria', 'departamento')) ELSE _tarefa_alcance(p) END
$$;
-- Quem recebe, hoje, com o que está escrito no comunicado. Conferido contra o que o autor pode agora, e sem o próprio autor.
CREATE OR REPLACE FUNCTION _comunicado_destino(c comunicados) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH a AS (SELECT _comunicado_super(c.criado_por) AS super, _comunicado_setores(c.criado_por) AS setores)
  SELECT coalesce(array_agg(u.id), '{}') FROM usuarios u, a, LATERAL (SELECT _tarefa_setores(u.id) AS s) z
   WHERE u.ativo AND u.id IS DISTINCT FROM c.criado_por AND _tarefa_conta(u.id) AND ((c.para_todos AND a.super)
     OR z.s && ARRAY(SELECT x FROM unnest(c.para_setores) x WHERE x = ANY (a.setores)) OR (u.id = ANY (c.para_pessoas) AND (a.super OR z.s && a.setores)))
$$;
CREATE OR REPLACE FUNCTION _comunicado_avisar(c comunicados, p_quem uuid[], p_subtipo text, p_titulo text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, remetente_id, meta)
  SELECT 'sistema', left(p_titulo || c.titulo, 200), left(_tarefa_nome(c.criado_por) || ': ' || c.texto, 300), x, c.criado_por, jsonb_build_object('modulo', 'tarefas', 'subtipo', p_subtipo, 'comunicado_id', c.id)
    FROM (SELECT DISTINCT unnest(p_quem) AS x) y WHERE _tarefa_conta(x)
$$;
CREATE OR REPLACE FUNCTION _comunicado_publicar(p uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c comunicados; v uuid[];
BEGIN
  SELECT * INTO c FROM comunicados WHERE id = p AND situacao IN ('rascunho', 'agendado') FOR UPDATE;
  IF NOT FOUND THEN RETURN 0; END IF;
  v := _comunicado_destino(c);
  IF cardinality(v) = 0 THEN RETURN 0; END IF;
  INSERT INTO comunicado_pessoas (comunicado_id, usuario_id) SELECT c.id, unnest(v) ON CONFLICT DO NOTHING;
  UPDATE comunicados SET situacao = 'enviado', enviado_em = now() WHERE id = c.id;
  PERFORM _comunicado_avisar(c, v, 'comunicado_novo', CASE WHEN c.retifica_id IS NULL THEN 'Comunicado: ' ELSE 'Retificação: ' END);
  RETURN cardinality(v);
END $$;
-- Os agendados cuja hora chegou. Sem ninguém para receber, volta a rascunho, para o autor ver.
CREATE OR REPLACE FUNCTION _comunicado_rotina() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v_n int := 0;
BEGIN
  FOR r IN SELECT id FROM comunicados WHERE situacao = 'agendado' AND enviar_em <= now() ORDER BY enviar_em LOOP
    IF _comunicado_publicar(r.id) > 0 THEN v_n := v_n + 1; ELSE UPDATE comunicados SET situacao = 'rascunho', enviar_em = NULL WHERE id = r.id; END IF;
  END LOOP;
  RETURN v_n;
END $$;
-- O rascunho ou agendado de quem chama
CREATE OR REPLACE FUNCTION _comunicado_meu(p uuid) RETURNS comunicados LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c comunicados; v uuid := _tarefa_eu();
BEGIN
  SELECT * INTO c FROM comunicados WHERE id = p AND criado_por = v AND situacao <> 'descartado' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'tarefa: Comunicado não encontrado ou fora do seu acesso.' USING ERRCODE = '42501'; END IF;
  IF c.situacao = 'enviado' THEN RAISE EXCEPTION 'tarefa: Comunicado enviado não muda. Para corrigir, use Retificar.'; END IF;
  RETURN c;
END $$;
CREATE OR REPLACE FUNCTION _comunicado_linha(c comunicados, p uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', c.id, 'titulo', c.titulo, 'situacao', c.situacao, 'autor', _tarefa_nome(c.criado_por), 'meu', coalesce(c.criado_por = p, false), 'criado_em', c.criado_em, 'enviar_em', c.enviar_em, 'enviado_em', c.enviado_em,
      'recebi', EXISTS (SELECT 1 FROM comunicado_pessoas x WHERE x.comunicado_id = c.id AND x.usuario_id = p), 'ciente_em', (SELECT ciente_em FROM comunicado_pessoas x WHERE x.comunicado_id = c.id AND x.usuario_id = p),
      'retifica', (SELECT jsonb_build_object('id', o.id, 'titulo', o.titulo) FROM comunicados o WHERE o.id = c.retifica_id), 'retificado_por', (SELECT jsonb_build_object('id', r.id, 'titulo', r.titulo) FROM comunicados r WHERE r.retifica_id = c.id AND r.situacao = 'enviado' ORDER BY r.enviado_em DESC LIMIT 1))
    || CASE WHEN c.criado_por = p OR _comunicado_super(p) THEN (SELECT jsonb_build_object('n', count(*), 'cientes', count(x.ciente_em)) FROM comunicado_pessoas x WHERE x.comunicado_id = c.id) ELSE '{}' END
$$;

-- ── Leitura ─────────────────────────────────────────────────
-- O que a pessoa recebeu ou enviou; o Super Admin, todos os enviados. Rascunho e agendado, só o autor.
CREATE OR REPLACE FUNCTION comunicados_lista() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := _tarefa_eu(); v_super boolean := _comunicado_super(v); v_setores uuid[] := _comunicado_setores(v);
BEGIN
  RETURN jsonb_build_object('envia', coalesce(pode_editar('tarefas'), false) AND cardinality(v_setores) > 0, 'todos', v_super,
    'setores', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'sigla', o.sigla, 'nome', o.nome) ORDER BY o.sigla), '[]') FROM unidades_organizacionais o
                 WHERE o.id = ANY (v_setores) AND EXISTS (SELECT 1 FROM usuarios u WHERE u.ativo AND u.id <> v AND o.id = ANY (_tarefa_setores(u.id)) AND _tarefa_conta(u.id))),
    'pessoas', (SELECT coalesce(jsonb_agg(u.id), '[]') FROM usuarios u WHERE u.ativo AND cardinality(v_setores) > 0 AND (v_super OR _tarefa_setores(u.id) && v_setores)),
    'lista', (SELECT coalesce(jsonb_agg(_comunicado_linha(c, v) ORDER BY coalesce(c.enviado_em, c.criado_em) DESC), '[]') FROM comunicados c
               WHERE (c.criado_por = v AND c.situacao <> 'descartado') OR (c.situacao = 'enviado' AND (v_super OR EXISTS (SELECT 1 FROM comunicado_pessoas x WHERE x.comunicado_id = c.id AND x.usuario_id = v)))));
END $$;

-- Abrir marca como lido. Quem recebeu, quando leu e quando confirmou: só o autor e o Super Admin.
CREATE OR REPLACE FUNCTION comunicado_abrir(p_comunicado uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c comunicados; v uuid := _tarefa_eu(); v_ve boolean;
BEGIN
  SELECT * INTO c FROM comunicados WHERE id = p_comunicado AND situacao <> 'descartado';
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_ve := coalesce(c.criado_por = v, false) OR (c.situacao = 'enviado' AND _comunicado_super(v));
  UPDATE comunicado_pessoas SET lido_em = coalesce(lido_em, now()) WHERE comunicado_id = c.id AND usuario_id = v;
  IF NOT FOUND AND NOT v_ve THEN RETURN NULL; END IF;
  RETURN _comunicado_linha(c, v) || jsonb_build_object('texto', c.texto,
      'anexos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'caminho', a.caminho, 'nome', a.nome) ORDER BY a.criado_em), '[]') FROM comunicado_anexos a WHERE a.comunicado_id = c.id AND a.ativo))
    || CASE WHEN v_ve THEN jsonb_build_object('para_todos', c.para_todos, 'para_setores', c.para_setores, 'para_pessoas', c.para_pessoas, 'lembrado_em', c.lembrado_em,
      'pessoas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.usuario_id, 'nome', _tarefa_nome(x.usuario_id), 'lido_em', x.lido_em, 'ciente_em', x.ciente_em) ORDER BY _tarefa_nome(x.usuario_id)), '[]') FROM comunicado_pessoas x WHERE x.comunicado_id = c.id),
      'vai_para', CASE WHEN c.situacao <> 'enviado' THEN cardinality(_comunicado_destino(c)) END) ELSE '{}' END;
END $$;

-- ── Escrever e enviar ───────────────────────────────────────
CREATE OR REPLACE FUNCTION comunicado_salvar(p_comunicado uuid, p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := _tarefa_eu('editar'); c comunicados; o comunicados; v_setores uuid[] := _comunicado_setores(v); v_titulo text := btrim(regexp_replace(coalesce(p->>'titulo', ''), '\s+', ' ', 'g')); v_texto text := btrim(coalesce(p->>'texto', ''));
BEGIN
  IF cardinality(v_setores) = 0 THEN RAISE EXCEPTION 'tarefa: Quem envia comunicado é a chefia do setor ou o Super Admin.' USING ERRCODE = '42501'; END IF;
  IF p_comunicado IS NOT NULL THEN c := _comunicado_meu(p_comunicado); END IF;
  IF length(v_titulo) NOT BETWEEN 3 AND 160 THEN RAISE EXCEPTION 'tarefa: Escreva o título em 3 a 160 letras.'; END IF;
  IF length(v_texto) NOT BETWEEN 10 AND 8000 THEN RAISE EXCEPTION 'tarefa: Escreva o comunicado, com até 8.000 letras.'; END IF;
  IF nullif(p->>'retifica', '') IS NOT NULL AND c.id IS NULL THEN
    SELECT * INTO o FROM comunicados WHERE id = (p->>'retifica')::uuid AND situacao = 'enviado' AND criado_por = v;
    IF NOT FOUND THEN RAISE EXCEPTION 'tarefa: Só quem enviou retifica.' USING ERRCODE = '42501'; END IF;
  END IF;
  c.titulo := v_titulo; c.texto := v_texto; c.criado_por := v;
  c.para_todos := coalesce((p->>'todos')::boolean, false);
  c.para_setores := CASE WHEN c.para_todos THEN '{}' ELSE ARRAY(SELECT x::uuid FROM jsonb_array_elements_text(coalesce(p->'setores', '[]')) x) END;
  c.para_pessoas := CASE WHEN c.para_todos THEN '{}' ELSE ARRAY(SELECT x::uuid FROM jsonb_array_elements_text(coalesce(p->'pessoas', '[]')) x) END;
  IF c.para_todos AND NOT _comunicado_super(v) THEN RAISE EXCEPTION 'tarefa: Só o Super Admin envia a todos.' USING ERRCODE = '42501'; END IF;
  IF NOT c.para_setores <@ v_setores OR (NOT _comunicado_super(v) AND EXISTS (SELECT 1 FROM unnest(c.para_pessoas) x WHERE NOT _tarefa_setores(x) && v_setores)) THEN RAISE EXCEPTION 'tarefa: Você envia só para o seu setor e os que ficam abaixo dele.' USING ERRCODE = '42501'; END IF;
  IF cardinality(_comunicado_destino(c)) = 0 THEN RAISE EXCEPTION 'tarefa: Escolha para quem vai. Ninguém receberia do jeito que está.'; END IF;
  IF c.id IS NULL THEN
    INSERT INTO comunicados (titulo, texto, para_todos, para_setores, para_pessoas, retifica_id, criado_por) VALUES (c.titulo, c.texto, c.para_todos, c.para_setores, c.para_pessoas, o.id, v) RETURNING * INTO c;
  ELSE
    UPDATE comunicados SET titulo = c.titulo, texto = c.texto, para_todos = c.para_todos, para_setores = c.para_setores, para_pessoas = c.para_pessoas WHERE id = c.id;
  END IF;
  RETURN c.id;
END $$;

-- p_quando vazio = agora. Devolve para quantas pessoas foi (0 = ficou agendado).
CREATE OR REPLACE FUNCTION comunicado_enviar(p_comunicado uuid, p_quando timestamptz DEFAULT NULL) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c comunicados := _comunicado_meu(p_comunicado); v_n int;
BEGIN
  PERFORM _tarefa_eu('editar');
  IF p_quando IS NOT NULL THEN
    IF p_quando < now() + interval '5 minutes' THEN RAISE EXCEPTION 'tarefa: Agende para daqui a pelo menos 5 minutos, ou envie agora.'; END IF;
    IF p_quando > now() + interval '90 days' THEN RAISE EXCEPTION 'tarefa: Dá para agendar até 90 dias à frente.'; END IF;
    UPDATE comunicados SET situacao = 'agendado', enviar_em = p_quando WHERE id = c.id;
    RETURN 0;
  END IF;
  v_n := _comunicado_publicar(c.id);
  IF v_n = 0 THEN RAISE EXCEPTION 'tarefa: Ninguém receberia. Confira para quem vai.'; END IF;
  RETURN v_n;
END $$;

-- p_acao: voltar (o agendado volta a rascunho) | descartar
CREATE OR REPLACE FUNCTION comunicado_mudar(p_comunicado uuid, p_acao text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c comunicados := _comunicado_meu(p_comunicado);
BEGIN
  IF p_acao = 'voltar' AND c.situacao = 'agendado' THEN UPDATE comunicados SET situacao = 'rascunho', enviar_em = NULL WHERE id = c.id;
  ELSIF p_acao = 'descartar' THEN UPDATE comunicados SET situacao = 'descartado', enviar_em = NULL WHERE id = c.id;
  ELSE RAISE EXCEPTION 'tarefa: Ação desconhecida.'; END IF;
END $$;

CREATE OR REPLACE FUNCTION comunicado_ciente(p_comunicado uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE comunicado_pessoas SET lido_em = coalesce(lido_em, now()), ciente_em = coalesce(ciente_em, now()) WHERE comunicado_id = p_comunicado AND usuario_id = _tarefa_eu();
  IF NOT FOUND THEN RAISE EXCEPTION 'tarefa: Este comunicado não é para você.' USING ERRCODE = '42501'; END IF;
END $$;

-- Lembra quem ainda não confirmou. Uma vez por hora, no máximo.
CREATE OR REPLACE FUNCTION comunicado_lembrar(p_comunicado uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c comunicados; v uuid := _tarefa_eu(); v_falta uuid[];
BEGIN
  SELECT * INTO c FROM comunicados WHERE id = p_comunicado AND situacao = 'enviado' AND (criado_por = v OR _comunicado_super(v)) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'tarefa: Só quem enviou lembra quem falta.' USING ERRCODE = '42501'; END IF;
  IF c.lembrado_em > now() - interval '1 hour' THEN RAISE EXCEPTION 'tarefa: O último lembrete saiu há menos de 1 hora.'; END IF;
  SELECT coalesce(array_agg(usuario_id), '{}') INTO v_falta FROM comunicado_pessoas WHERE comunicado_id = c.id AND ciente_em IS NULL AND _tarefa_conta(usuario_id);
  IF cardinality(v_falta) = 0 THEN RAISE EXCEPTION 'tarefa: Todos já confirmaram.'; END IF;
  UPDATE comunicados SET lembrado_em = now() WHERE id = c.id;
  PERFORM _comunicado_avisar(c, v_falta, 'comunicado_lembrete', 'Falta sua ciência: ');
  RETURN cardinality(v_falta);
END $$;

-- ── Arquivos: o mesmo bucket das tarefas, na pasta do comunicado ──
CREATE OR REPLACE FUNCTION comunicado_anexar(p_comunicado uuid, p_caminho text, p_nome text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c comunicados := _comunicado_meu(p_comunicado); v_id uuid;
BEGIN
  IF p_caminho IS NULL OR p_caminho !~ ('^' || c.id::text || '/[0-9a-f-]{36}\.[a-z0-9]{1,5}$') OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'tarefas-anexos' AND name = p_caminho) THEN RAISE EXCEPTION 'tarefa: O arquivo não chegou. Envie de novo.'; END IF;
  IF (SELECT count(*) FROM comunicado_anexos WHERE comunicado_id = c.id AND ativo) >= 10 THEN RAISE EXCEPTION 'tarefa: São no máximo 10 arquivos por comunicado.'; END IF;
  INSERT INTO comunicado_anexos (comunicado_id, caminho, nome) VALUES (c.id, p_caminho, coalesce(nullif(left(btrim(p_nome), 200), ''), 'arquivo')) RETURNING id INTO v_id;
  RETURN v_id;
END $$;
CREATE OR REPLACE FUNCTION comunicado_anexo_tirar(p_anexo uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c comunicados;
BEGIN
  c := _comunicado_meu((SELECT comunicado_id FROM comunicado_anexos WHERE id = p_anexo AND ativo));
  UPDATE comunicado_anexos SET ativo = false WHERE id = p_anexo;
END $$;
-- Lê quem recebeu, o autor e o Super Admin; envia o autor, enquanto não saiu
CREATE OR REPLACE FUNCTION _comunicado_arquivo_pode(p_caminho text, p_acao text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c comunicados; v uuid := auth.uid();
BEGIN
  SELECT * INTO c FROM comunicados WHERE id = split_part(p_caminho, '/', 1)::uuid AND situacao <> 'descartado';
  IF NOT FOUND THEN RETURN false; END IF;
  IF p_acao = 'enviar' THEN RETURN coalesce(c.criado_por = v, false) AND c.situacao <> 'enviado'; END IF;
  RETURN (coalesce(c.criado_por = v, false) OR (c.situacao = 'enviado' AND (_comunicado_super(v) OR EXISTS (SELECT 1 FROM comunicado_pessoas WHERE comunicado_id = c.id AND usuario_id = v))))
    AND NOT EXISTS (SELECT 1 FROM comunicado_anexos WHERE caminho = p_caminho AND NOT ativo);
END $$;

DO $mudar$ DECLARE r record; d text; BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('tarefa_arquivo_pode(text,text)', $a$
  IF NOT FOUND OR$a$, $b$
  IF NOT FOUND THEN RETURN _comunicado_arquivo_pode(p_caminho, p_acao); END IF;
  IF$b$),
    ('sino_resumo(integer)', $a$'tarefa_id', m.meta->>'tarefa_id')$a$, $b$'tarefa_id', m.meta->>'tarefa_id', 'comunicado_id', m.meta->>'comunicado_id')$b$)
  ) v(f, antes, depois) LOOP
    d := pg_get_functiondef(('public.' || r.f)::regprocedure);
    CONTINUE WHEN position(r.depois IN d) > 0;
    IF position(r.antes IN d) = 0 THEN RAISE EXCEPTION '452: % não é a que esta migration conhece', r.f; END IF;
    EXECUTE replace(d, r.antes, r.depois);
  END LOOP;
END $mudar$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN PERFORM cron.schedule('tarefas-lembretes', '*/5 * * * *', 'SELECT public._tarefa_lembrar(), public._comunicado_rotina()'); END IF;
END $$;

-- ── Quem executa o quê ──────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_comunicado\_%' OR proname LIKE 'comunicado\_%' OR proname = 'comunicados_lista') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE 'comunicado\_%' OR proname = 'comunicados_lista') LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- ── LGPD ────────────────────────────────────────────────────
INSERT INTO lgpd_tratamentos (codigo, nome, modulo, tabelas, finalidade, base_legal, base_legal_detalhe, categorias_titulares, categorias_dados, origem, origem_detalhe,
  dado_sensivel, dado_de_menor, alto_risco, compartilhamento, transferencia_internacional, retencao_criterio, observacoes)
SELECT 'TRAT-030', 'Comunicados internos com ciência', 'nucleo', ARRAY['comunicados', 'comunicado_pessoas', 'comunicado_anexos'],
  'Informar as equipes e registrar quem tomou ciência.', 'politica_publica', 'Art. 7º, III, com o art. 23: organização do trabalho pela administração pública.',
  ARRAY['servidores e colaboradores da Secretaria', 'pessoas citadas em textos e arquivos'], ARRAY['nome de quem envia e de quem recebe', 'quando a pessoa leu e quando confirmou', 'texto e arquivos do comunicado'],
  'coleta_direta', 'Escrito por quem envia; leitura e ciência registradas quando a pessoa abre e confirma.', false, false, false,
  'Uso interno: o texto, para quem recebeu; quem leu e confirmou, só para quem enviou e o Super Admin. Operadores: Supabase e Vercel.', true,
  'Enquanto o registro do comunicado for útil à gestão.', 'Migration 452. Nenhuma leitura direta das tabelas; arquivos em bucket privado.'
WHERE NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-030');
