-- 403: a pesquisa em campo (Fases 3 e 4 de docs/pesquisa/plano.md). IN SEMAPI nº 1/2021:
-- credencial de cada pessoa (art. 12), mudança de equipe (art. 8º), ida a campo (arts. 13 e 14), coletas e conferência (arts. 15 e 17).
-- Escrita só por função. Regra de quem pode = pesquisa_pode/_pesq_papel (400).

INSERT INTO pesquisa_doc_tipos (tipo, nome, base, quando, nivel, multiplo, ordem, ajuda) VALUES
  ('termo_riscos', 'Termo de Assunção de Riscos', 'art. 13 e Anexo 4', 'avulso', 'pessoal', true, 105, 'Pedido pelo gestor da UC quando a atividade tem risco.')
ON CONFLICT (tipo) DO NOTHING;
INSERT INTO pesquisa_prazos_regras (chave, dias, uteis, base) VALUES ('ida_campo', 5, true, 'art. 14'), ('ida_alojamento', 15, false, 'Anexo 2') ON CONFLICT (chave) DO NOTHING;

ALTER TABLE pesquisa_equipe ADD COLUMN IF NOT EXISTS aceito_em timestamptz, ADD COLUMN IF NOT EXISTS retirado_em timestamptz;

CREATE TABLE IF NOT EXISTS pesquisa_credenciais (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pesquisa_id uuid NOT NULL REFERENCES pesquisas(id),
  equipe_id uuid,                                   -- nulo = pesquisador responsável
  numero text NOT NULL UNIQUE,
  nome text NOT NULL, funcao text NOT NULL,
  token text NOT NULL UNIQUE,
  emitida_em timestamptz NOT NULL DEFAULT now(), revogada_em timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS pesq_cred_uma ON pesquisa_credenciais (pesquisa_id, coalesce(equipe_id, '00000000-0000-0000-0000-000000000000'::uuid)) WHERE revogada_em IS NULL;

CREATE TABLE IF NOT EXISTS pesquisa_idas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pesquisa_id uuid NOT NULL REFERENCES pesquisas(id),
  inicio date NOT NULL, fim date NOT NULL CHECK (fim >= inicio),
  local text NOT NULL, atividades text NOT NULL, apoio text, alojamento boolean NOT NULL DEFAULT false,
  participantes uuid[] NOT NULL CHECK (cardinality(participantes) BETWEEN 1 AND 60),
  situacao text NOT NULL DEFAULT 'pedida' CHECK (situacao IN ('pedida','falta_termo','confirmada','recusada','cancelada')),
  resposta text, respondida_por uuid REFERENCES usuarios(id), respondida_em timestamptz,
  entrada_em timestamptz, entrada_ponto jsonb, saida_em timestamptz, saida_ponto jsonb,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pesq_idas_pesq ON pesquisa_idas (pesquisa_id, inicio);

CREATE TABLE IF NOT EXISTS pesquisa_coletas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), uuid_cliente uuid NOT NULL UNIQUE,
  pesquisa_id uuid NOT NULL REFERENCES pesquisas(id), ida_id uuid REFERENCES pesquisa_idas(id),
  material text NOT NULL CHECK (material IN ('animal','vegetal','fungo','mineral','historico','outro')),
  nome_comum text, nome_cientifico text, taxon text, tombamento text, quantidade numeric NOT NULL CHECK (quantidade > 0), unidade text NOT NULL DEFAULT 'exemplar',
  coletor text NOT NULL, coletado_em timestamptz NOT NULL,
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90), lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180), precisao_m numeric,
  ameacada boolean NOT NULL DEFAULT false, observacao text,
  conferida boolean, conferida_por uuid REFERENCES usuarios(id), conferida_em timestamptz, conferencia_obs text,
  retirada_em timestamptz, retirada_motivo text,
  criado_por uuid, criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pesq_coletas_pesq ON pesquisa_coletas (pesquisa_id, coletado_em);

CREATE TABLE IF NOT EXISTS pesquisa_abordagens (       -- o gestor confere a credencial em campo
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), uuid_cliente uuid NOT NULL UNIQUE,
  pesquisa_id uuid NOT NULL REFERENCES pesquisas(id), credencial_id uuid REFERENCES pesquisa_credenciais(id),
  regular boolean NOT NULL, observacao text, em timestamptz NOT NULL, lat double precision, lng double precision,
  por uuid NOT NULL REFERENCES usuarios(id), criado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE pesquisa_credenciais ENABLE ROW LEVEL SECURITY; ALTER TABLE pesquisa_idas ENABLE ROW LEVEL SECURITY;
ALTER TABLE pesquisa_coletas ENABLE ROW LEVEL SECURITY; ALTER TABLE pesquisa_abordagens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pesquisa_credenciais, pesquisa_idas, pesquisa_coletas, pesquisa_abordagens FROM PUBLIC, anon, authenticated;

-- ── Credencial: nasce com a autorização, uma por pessoa ───────────────────────────────────
CREATE OR REPLACE FUNCTION _pesq_credenciar(p_id uuid, p_equipe uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE p pesquisas%ROWTYPE; v_nome text; v_func text; v_n int;
BEGIN
  SELECT * INTO p FROM pesquisas WHERE id = p_id FOR UPDATE;
  IF p_equipe IS NULL THEN v_nome := p.pesquisador_nome; v_func := 'responsavel';
  ELSE SELECT nome_completo, funcao::text INTO v_nome, v_func FROM pesquisa_equipe WHERE id = p_equipe AND pesquisa_id = p_id AND retirado_em IS NULL; END IF;
  IF v_nome IS NULL OR EXISTS (SELECT 1 FROM pesquisa_credenciais c WHERE c.pesquisa_id = p_id AND c.equipe_id IS NOT DISTINCT FROM p_equipe AND c.revogada_em IS NULL) THEN RETURN; END IF;
  SELECT count(*) + 1 INTO v_n FROM pesquisa_credenciais WHERE pesquisa_id = p_id;
  INSERT INTO pesquisa_credenciais (pesquisa_id, equipe_id, numero, nome, funcao, token)
  VALUES (p_id, p_equipe, p.aap_numero || '-' || lpad(v_n::text, 2, '0'), v_nome, coalesce(v_func, 'auxiliar'), encode(gen_random_bytes(18), 'hex'));
END $$;
CREATE OR REPLACE FUNCTION trg_pesq_credenciais() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  IF NEW.aap_numero IS NOT NULL AND OLD.aap_numero IS NULL AND NEW.etapa = 'termos' THEN
    UPDATE pesquisa_equipe SET aceito_em = now() WHERE pesquisa_id = NEW.id AND aceito_em IS NULL AND retirado_em IS NULL;
    PERFORM _pesq_credenciar(NEW.id, NULL);
    FOR r IN SELECT id FROM pesquisa_equipe WHERE pesquisa_id = NEW.id AND retirado_em IS NULL ORDER BY criado_em, id LOOP PERFORM _pesq_credenciar(NEW.id, r.id); END LOOP;
  END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER trg_pesq_credenciais AFTER UPDATE OF aap_numero ON pesquisas FOR EACH ROW EXECUTE FUNCTION trg_pesq_credenciais();

CREATE OR REPLACE FUNCTION _pesq_situacao_cred(c pesquisa_credenciais) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN c.revogada_em IS NOT NULL OR p.resultado = 'cancelada' OR p.etapa IN ('encerrada','arquivada') THEN 'cancelada'
              WHEN p.suspensa_em IS NOT NULL THEN 'suspensa' WHEN p.aap_validade >= current_date THEN 'valida' ELSE 'expirada' END FROM pesquisas p WHERE p.id = c.pesquisa_id
$$;
-- Público (QR): só o que está escrito na credencial (art. 12). Sem documento pessoal.
CREATE OR REPLACE FUNCTION buscar_credencial_por_token(p_token text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('numero', c.numero, 'nome', c.nome, 'funcao', c.funcao, 'responsavel', p.pesquisador_nome, 'titulo', p.titulo, 'instituicao', p.pesquisador_instituicao,
    'uc', uc.nome, 'aap_numero', p.aap_numero, 'validade', p.aap_validade, 'coleta', p.coleta_biologica, 'sisbio', p.sisbio_numero, 'situacao', _pesq_situacao_cred(c))
    FROM pesquisa_credenciais c JOIN pesquisas p ON p.id = c.pesquisa_id LEFT JOIN unidades_conservacao uc ON uc.id = p.uc_id WHERE c.token = p_token
$$;

-- ── Equipe em campo (art. 8º) ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION pesq_equipe_incluir(p_id uuid, m jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid;
BEGIN
  PERFORM _pesq_abrir(p_id, 'pesquisador', ARRAY['em_campo']);
  PERFORM _pesq_texto(m->>'nome', 5, 'o nome completo');
  IF length(regexp_replace(coalesce(m->>'cpf', ''), '\D', '', 'g')) <> 11 THEN RAISE EXCEPTION 'pesquisa: confira o CPF.'; END IF;
  INSERT INTO pesquisa_equipe (pesquisa_id, nome_completo, cpf, email, instituicao, funcao)
  SELECT p_id, trim(m->>'nome'), m->>'cpf', nullif(trim(m->>'email'), ''), nullif(trim(m->>'instituicao'), ''), x.funcao FROM jsonb_populate_record(NULL::pesquisa_equipe, jsonb_build_object('funcao', m->>'funcao')) x
  RETURNING id INTO v;
  PERFORM _pesq_mudar(p_id, 'em_campo', 'Inclusão na equipe pedida: ' || trim(m->>'nome') || '.', NULL);
  RETURN v;
END $$;
CREATE OR REPLACE FUNCTION pesq_equipe_retirar(p_equipe uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pesquisa_equipe%ROWTYPE;
BEGIN
  SELECT * INTO e FROM pesquisa_equipe WHERE id = p_equipe AND retirado_em IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: pessoa não encontrada na equipe.'; END IF;
  PERFORM _pesq_abrir(e.pesquisa_id, 'pesquisador', ARRAY['em_campo']);
  UPDATE pesquisa_equipe SET retirado_em = now() WHERE id = p_equipe;
  UPDATE pesquisa_credenciais SET revogada_em = now() WHERE equipe_id = p_equipe AND revogada_em IS NULL;
  PERFORM _pesq_mudar(e.pesquisa_id, 'em_campo', 'Saiu da equipe: ' || e.nome_completo || '. A credencial foi cancelada.', NULL);
END $$;
CREATE OR REPLACE FUNCTION pesq_equipe_aceitar(p_equipe uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pesquisa_equipe%ROWTYPE;
BEGIN
  SELECT * INTO e FROM pesquisa_equipe WHERE id = p_equipe AND retirado_em IS NULL AND aceito_em IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: esta inclusão já foi tratada.'; END IF;
  PERFORM _pesq_abrir(e.pesquisa_id, 'conferir', ARRAY['em_campo']);
  IF NOT EXISTS (SELECT 1 FROM pesquisa_documentos d WHERE d.pesquisa_id = e.pesquisa_id AND d.tipo = 'termo_compromisso' AND d.situacao = 'aceito' AND d.criado_em >= e.criado_em) THEN
    RAISE EXCEPTION 'pesquisa: aceite antes o Termo de Compromisso assinado por essa pessoa.'; END IF;
  UPDATE pesquisa_equipe SET aceito_em = now() WHERE id = p_equipe;
  PERFORM _pesq_credenciar(e.pesquisa_id, p_equipe);
  PERFORM _pesq_mudar(e.pesquisa_id, 'em_campo', 'Entrou na equipe: ' || e.nome_completo || '. Credencial emitida.', NULL);
END $$;

-- ── Ida a campo (arts. 13 e 14) ───────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION pesq_ida_pedir(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q pesquisas%ROWTYPE; v_ini date := (p->>'inicio')::date; v_fim date := (p->>'fim')::date; v_min date; v_gente uuid[]; v_id uuid; r record; v_aloj boolean := coalesce((p->>'alojamento')::boolean, false);
BEGIN
  q := _pesq_abrir((p->>'pesquisa_id')::uuid, 'pesquisador', ARRAY['em_campo']);
  IF q.suspensa_em IS NOT NULL THEN RAISE EXCEPTION 'pesquisa: a autorização está suspensa.'; END IF;
  v_min := _pesq_prazo(CASE WHEN v_aloj THEN 'ida_alojamento' ELSE 'ida_campo' END);
  IF v_ini IS NULL OR v_fim IS NULL OR v_fim < v_ini THEN RAISE EXCEPTION 'pesquisa: confira as datas da ida.'; END IF;
  IF v_ini < v_min THEN RAISE EXCEPTION 'pesquisa: a ida pode começar a partir de % (%, art. 14).', to_char(v_min, 'DD/MM/YYYY'), CASE WHEN v_aloj THEN '15 dias antes, com alojamento' ELSE '5 dias úteis antes' END; END IF;
  IF v_fim > q.aap_validade THEN RAISE EXCEPTION 'pesquisa: a autorização vale só até %.', to_char(q.aap_validade, 'DD/MM/YYYY'); END IF;
  SELECT array_agg(c.id) INTO v_gente FROM pesquisa_credenciais c WHERE c.pesquisa_id = q.id AND c.revogada_em IS NULL AND c.id::text IN (SELECT jsonb_array_elements_text(p->'participantes'));
  IF v_gente IS NULL OR cardinality(v_gente) <> jsonb_array_length(p->'participantes') THEN RAISE EXCEPTION 'pesquisa: escolha quem vai, entre as pessoas com credencial.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pesquisa_documentos d WHERE d.pesquisa_id = q.id AND d.tipo = 'seguro_vida' AND d.situacao IN ('enviado','aceito') AND (d.validade IS NULL OR d.validade >= v_fim)) THEN
    RAISE EXCEPTION 'pesquisa: envie o seguro de vida de quem vai a campo, válido até o fim da ida (art. 6º).'; END IF;
  INSERT INTO pesquisa_idas (pesquisa_id, inicio, fim, local, atividades, apoio, alojamento, participantes)
  VALUES (q.id, v_ini, v_fim, _pesq_texto(p->>'local', 3, 'o local'), _pesq_texto(p->>'atividades', 10, 'o que será feito'), nullif(trim(p->>'apoio'), ''), v_aloj, v_gente) RETURNING id INTO v_id;
  INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, observacao) VALUES (q.id, q.etapa, q.etapa, 'Ida a campo pedida: ' || to_char(v_ini, 'DD/MM/YYYY') || ' a ' || to_char(v_fim, 'DD/MM/YYYY') || '.');
  -- cada ida tem aviso próprio (a chave da vez é por etapa e não repetiria)
  FOR r IN SELECT * FROM _pesq_vez(q.id) WHERE tarefa = 'Responder a ida a campo' LOOP PERFORM _pesq_avisar(q.id, r.usuario_id, 'pesquisa_vez', r.tarefa, 'ida:' || v_id, v_ini); END LOOP;
  RETURN v_id;
END $$;
CREATE OR REPLACE FUNCTION _pesq_ida(p_ida uuid, p_papel text, p_situacoes text[]) RETURNS pesquisa_idas LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i pesquisa_idas%ROWTYPE;
BEGIN
  SELECT * INTO i FROM pesquisa_idas WHERE id = p_ida FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: ida a campo não encontrada.'; END IF;
  PERFORM _pesq_abrir(i.pesquisa_id, p_papel, ARRAY['em_campo','relatorios']);
  IF NOT i.situacao = ANY (p_situacoes) THEN RAISE EXCEPTION 'pesquisa: esta ida já mudou de situação. Atualize a tela.'; END IF;
  RETURN i;
END $$;
CREATE OR REPLACE FUNCTION _pesq_ida_gravar(i pesquisa_idas, p_sit text, p_txt text, p_hist text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE pesquisa_idas SET situacao = p_sit, resposta = coalesce(nullif(trim(p_txt), ''), resposta) WHERE id = i.id;
  INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
  SELECT p.id, p.etapa, p.etapa, (SELECT id FROM usuarios WHERE id = auth.uid()), 'Ida de ' || to_char(i.inicio, 'DD/MM/YYYY') || ' ' || p_hist || '.' || coalesce(' ' || nullif(trim(p_txt), ''), '') FROM pesquisas p WHERE p.id = i.pesquisa_id;
  PERFORM _pesq_passar_vez(i.pesquisa_id);
END $$;
CREATE OR REPLACE FUNCTION pesq_ida_responder(p_ida uuid, p_resposta text, p_texto text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i pesquisa_idas%ROWTYPE;
BEGIN
  i := _pesq_ida(p_ida, 'conferir', ARRAY['pedida']);
  IF p_resposta IS NULL OR p_resposta NOT IN ('confirmada','recusada','falta_termo') THEN RAISE EXCEPTION 'pesquisa: resposta inválida.'; END IF;
  IF p_resposta <> 'confirmada' THEN PERFORM _pesq_texto(p_texto, 10, 'o motivo'); END IF;
  IF p_resposta = 'confirmada' AND NOT EXISTS (SELECT 1 FROM pesquisa_documentos d WHERE d.pesquisa_id = i.pesquisa_id AND d.tipo = 'seguro_vida' AND d.situacao = 'aceito' AND (d.validade IS NULL OR d.validade >= i.fim)) THEN
    RAISE EXCEPTION 'pesquisa: confira e aceite antes o seguro de vida.'; END IF;
  UPDATE pesquisa_idas SET respondida_por = auth.uid(), respondida_em = now() WHERE id = p_ida;
  PERFORM _pesq_ida_gravar(i, p_resposta, p_texto, CASE p_resposta WHEN 'confirmada' THEN 'confirmada' WHEN 'recusada' THEN 'recusada' ELSE 'depende do Termo de Assunção de Riscos' END);
  PERFORM _pesq_email(i.pesquisa_id, 'ida_respondida', 'Resposta sobre a ida a campo');
END $$;
CREATE OR REPLACE FUNCTION pesq_ida_termo(p_ida uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i pesquisa_idas%ROWTYPE; r record;
BEGIN
  i := _pesq_ida(p_ida, 'pesquisador', ARRAY['falta_termo']);
  IF NOT EXISTS (SELECT 1 FROM pesquisa_documentos d WHERE d.pesquisa_id = i.pesquisa_id AND d.tipo = 'termo_riscos' AND d.situacao <> 'recusado' AND d.criado_em >= i.respondida_em) THEN
    RAISE EXCEPTION 'pesquisa: envie antes o Termo de Assunção de Riscos assinado.'; END IF;
  PERFORM _pesq_ida_gravar(i, 'pedida', NULL, 'com o termo de riscos enviado');
  FOR r IN SELECT * FROM _pesq_vez(i.pesquisa_id) WHERE tarefa = 'Responder a ida a campo' LOOP PERFORM _pesq_avisar(i.pesquisa_id, r.usuario_id, 'pesquisa_vez', r.tarefa, 'ida:termo:' || i.id, i.inicio); END LOOP;
END $$;
CREATE OR REPLACE FUNCTION pesq_ida_cancelar(p_ida uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i pesquisa_idas%ROWTYPE;
BEGIN
  i := _pesq_ida(p_ida, 'pesquisador', ARRAY['pedida','falta_termo','confirmada']);
  IF i.entrada_em IS NOT NULL THEN RAISE EXCEPTION 'pesquisa: a equipe já entrou na UC. Registre a saída.'; END IF;
  PERFORM _pesq_ida_gravar(i, 'cancelada', _pesq_texto(p_motivo, 5, 'o motivo'), 'cancelada pelo pesquisador');
END $$;
-- entrada e saída: vêm do app, talvez horas depois. Repetir não muda o que já foi gravado.
CREATE OR REPLACE FUNCTION pesq_ida_marcar(p_ida uuid, p_tipo text, p_em timestamptz, p_ponto jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i pesquisa_idas%ROWTYPE; v_ponto jsonb := CASE WHEN p_ponto ? 'lat' THEN jsonb_build_object('lat', (p_ponto->>'lat')::numeric, 'lng', (p_ponto->>'lng')::numeric, 'precisao', (p_ponto->>'precisao')::numeric) END;
BEGIN
  i := _pesq_ida(p_ida, 'pesquisador', ARRAY['confirmada']);
  IF p_em IS NULL OR p_em > now() + interval '10 minutes' THEN RAISE EXCEPTION 'pesquisa: confira a data e a hora do aparelho.'; END IF;
  IF p_tipo = 'entrada' THEN UPDATE pesquisa_idas SET entrada_em = p_em, entrada_ponto = v_ponto WHERE id = p_ida AND entrada_em IS NULL;
  ELSIF p_tipo = 'saida' THEN
    IF i.entrada_em IS NULL OR p_em < i.entrada_em THEN RAISE EXCEPTION 'pesquisa: registre antes a entrada na UC.'; END IF;
    UPDATE pesquisa_idas SET saida_em = p_em, saida_ponto = v_ponto WHERE id = p_ida AND saida_em IS NULL;
  ELSE RAISE EXCEPTION 'pesquisa: registro inválido.'; END IF;
END $$;

-- ── Coletas (art. 17, § 1º) ───────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION pesq_coleta_salvar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q pesquisas%ROWTYPE; v uuid; v_em timestamptz := (p->>'coletado_em')::timestamptz; c pesquisa_coletas%ROWTYPE;
BEGIN
  q := _pesq_abrir((p->>'pesquisa_id')::uuid, 'pesquisador', ARRAY['em_campo','relatorios']);
  IF NOT q.coleta_biologica THEN RAISE EXCEPTION 'pesquisa: esta pesquisa não foi autorizada para coleta.'; END IF;
  IF nullif(p->>'uuid', '') IS NULL THEN RAISE EXCEPTION 'pesquisa: registro sem identificação.'; END IF;
  IF v_em IS NULL OR v_em > now() + interval '10 minutes' OR v_em < q.aap_emitida_em THEN RAISE EXCEPTION 'pesquisa: a data da coleta deve ficar entre a autorização e hoje.'; END IF;
  IF nullif(trim(p->>'nome_comum'), '') IS NULL AND nullif(trim(p->>'nome_cientifico'), '') IS NULL THEN RAISE EXCEPTION 'pesquisa: informe o nome comum ou o científico.'; END IF;
  IF nullif(p->>'lat', '') IS NULL OR nullif(p->>'lng', '') IS NULL THEN RAISE EXCEPTION 'pesquisa: falta o ponto da coleta.'; END IF;
  SELECT * INTO c FROM pesquisa_coletas WHERE uuid_cliente = (p->>'uuid')::uuid FOR UPDATE;
  IF FOUND AND c.pesquisa_id <> q.id THEN RAISE EXCEPTION 'pesquisa: registro de outra pesquisa.'; END IF;
  IF FOUND AND (c.conferida IS NOT NULL OR c.retirada_em IS NOT NULL) THEN RETURN c.id; END IF;    -- já conferida: o reenvio não muda
  INSERT INTO pesquisa_coletas (uuid_cliente, pesquisa_id, ida_id, material, nome_comum, nome_cientifico, taxon, tombamento, quantidade, unidade, coletor, coletado_em, lat, lng, precisao_m, ameacada, observacao, criado_por)
  VALUES ((p->>'uuid')::uuid, q.id, (SELECT id FROM pesquisa_idas WHERE id::text = p->>'ida_id' AND pesquisa_id = q.id), p->>'material', nullif(trim(p->>'nome_comum'), ''), nullif(trim(p->>'nome_cientifico'), ''), nullif(trim(p->>'taxon'), ''),
    nullif(trim(p->>'tombamento'), ''), coalesce(nullif(p->>'quantidade', '')::numeric, 1), coalesce(nullif(trim(p->>'unidade'), ''), 'exemplar'), _pesq_texto(p->>'coletor', 3, 'o nome de quem coletou'), v_em, (p->>'lat')::float8, (p->>'lng')::float8,
    nullif(p->>'precisao', '')::numeric, coalesce((p->>'ameacada')::boolean, false), nullif(trim(p->>'observacao'), ''), auth.uid())
  ON CONFLICT (uuid_cliente) DO UPDATE SET material = excluded.material, nome_comum = excluded.nome_comum, nome_cientifico = excluded.nome_cientifico, taxon = excluded.taxon, tombamento = excluded.tombamento,
    quantidade = excluded.quantidade, unidade = excluded.unidade, coletor = excluded.coletor, ameacada = excluded.ameacada, observacao = excluded.observacao
  RETURNING id INTO v;
  RETURN v;
END $$;
CREATE OR REPLACE FUNCTION pesq_coleta_retirar(p_id uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c pesquisa_coletas%ROWTYPE;
BEGIN
  SELECT * INTO c FROM pesquisa_coletas WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR c.retirada_em IS NOT NULL THEN RAISE EXCEPTION 'pesquisa: coleta não encontrada.'; END IF;
  PERFORM _pesq_abrir(c.pesquisa_id, 'pesquisador', ARRAY['em_campo','relatorios']);
  UPDATE pesquisa_coletas SET retirada_em = now(), retirada_motivo = _pesq_texto(p_motivo, 5, 'o motivo') WHERE id = p_id;
END $$;
CREATE OR REPLACE FUNCTION pesq_coleta_conferir(p_id uuid, p_confere boolean, p_obs text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c pesquisa_coletas%ROWTYPE;
BEGIN
  SELECT * INTO c FROM pesquisa_coletas WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR c.retirada_em IS NOT NULL THEN RAISE EXCEPTION 'pesquisa: coleta não encontrada.'; END IF;
  PERFORM _pesq_abrir(c.pesquisa_id, 'conferir', ARRAY['em_campo','relatorios']);
  IF p_confere IS NULL THEN RAISE EXCEPTION 'pesquisa: diga se confere ou não.'; END IF;
  IF NOT p_confere THEN PERFORM _pesq_texto(p_obs, 10, 'o que está diferente'); END IF;
  UPDATE pesquisa_coletas SET conferida = p_confere, conferida_por = auth.uid(), conferida_em = now(), conferencia_obs = nullif(trim(p_obs), '') WHERE id = p_id;
END $$;
CREATE OR REPLACE FUNCTION pesq_abordagem(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c pesquisa_credenciais%ROWTYPE; v uuid;
BEGIN
  SELECT * INTO c FROM pesquisa_credenciais WHERE id::text = p->>'credencial_id';
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: credencial não encontrada.'; END IF;
  IF NOT coalesce(_pesq_papel(auth.uid(), c.pesquisa_id, 'conferir'), false) THEN RAISE EXCEPTION 'pesquisa: esta UC não é sua.'; END IF;
  SELECT id INTO v FROM pesquisa_abordagens WHERE uuid_cliente = (p->>'uuid')::uuid; IF FOUND THEN RETURN v; END IF;
  IF (p->>'regular')::boolean IS NULL THEN RAISE EXCEPTION 'pesquisa: diga se está regular.'; END IF;
  IF NOT (p->>'regular')::boolean THEN PERFORM _pesq_texto(p->>'observacao', 10, 'o que foi encontrado'); END IF;
  INSERT INTO pesquisa_abordagens (uuid_cliente, pesquisa_id, credencial_id, regular, observacao, em, lat, lng, por)
  VALUES ((p->>'uuid')::uuid, c.pesquisa_id, c.id, (p->>'regular')::boolean, nullif(trim(p->>'observacao'), ''), least((p->>'em')::timestamptz, now()), nullif(p->>'lat', '')::float8, nullif(p->>'lng', '')::float8, auth.uid()) RETURNING id INTO v;
  INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
  SELECT id, etapa, etapa, auth.uid(), 'Conferência em campo de ' || c.nome || ': ' || CASE WHEN (p->>'regular')::boolean THEN 'regular.' ELSE 'irregular. ' || trim(p->>'observacao') END FROM pesquisas WHERE id = c.pesquisa_id;
  IF NOT (p->>'regular')::boolean THEN PERFORM _pesq_avisar(c.pesquisa_id, _pesq_titular('DEUC'), 'pesquisa_ciencia', 'Irregularidade encontrada em campo', 'abord:' || v, NULL); END IF;
  RETURN v;
END $$;

-- ── De quem é a vez: + ida a campo e mudança de equipe ────────────────────────────────────
CREATE OR REPLACE FUNCTION _pesq_vez(p_id uuid) RETURNS TABLE(usuario_id uuid, tarefa text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT x.uid, x.tarefa FROM pesquisas p LEFT JOIN unidades_conservacao uc ON uc.id = p.uc_id CROSS JOIN LATERAL (
    SELECT coalesce(p.analista_id, _pesq_titular('DEUC')) AS uid, 'Conferir os documentos' AS tarefa WHERE p.etapa = 'submetida' AND NOT p.complementacao_solicitada
    UNION ALL SELECT uc.gestor_id, 'Conferir os documentos' WHERE p.etapa = 'submetida' AND NOT p.complementacao_solicitada
    UNION ALL SELECT _pesq_parecerista(p.id, s.setor), 'Dar o parecer ' || s.nome FROM (VALUES ('uc','da UC'), ('biodiversidade','da biodiversidade')) s(setor, nome)
       WHERE p.etapa = 'pareceres' AND NOT p.complementacao_solicitada AND NOT EXISTS (SELECT 1 FROM pesquisa_pareceres r
         WHERE r.pesquisa_id = p.id AND r.setor = s.setor AND r.rodada = p.rodada AND NOT r.superado)
    UNION ALL SELECT coalesce(p.analista_id, _pesq_titular('DEUC')), 'Conferir os documentos novos' WHERE p.etapa = 'pareceres' AND NOT p.complementacao_solicitada
       AND EXISTS (SELECT 1 FROM pesquisa_documentos d WHERE d.pesquisa_id = p.id AND d.situacao = 'enviado')
    UNION ALL SELECT _pesq_titular('DIMA'), 'Decidir o pedido' WHERE p.etapa = 'decisao'
    UNION ALL SELECT coalesce(p.analista_id, _pesq_titular('DEUC')), 'Conferir o termo e emitir a autorização' WHERE p.etapa = 'termos'
       AND EXISTS (SELECT 1 FROM pesquisa_documentos d WHERE d.pesquisa_id = p.id AND d.tipo = 'termo_compromisso' AND d.situacao IN ('enviado','aceito'))
    UNION ALL SELECT coalesce(p.analista_id, _pesq_titular('DEUC')), 'Avaliar o relatório entregue' WHERE p.etapa IN ('em_campo','relatorios')
       AND EXISTS (SELECT 1 FROM pesquisa_relatorios r WHERE r.pesquisa_id = p.id AND r.status = 'entregue')
    UNION ALL SELECT _pesq_titular('DEUC'), 'Encerrar a pesquisa' WHERE p.etapa = 'relatorios'
       AND NOT EXISTS (SELECT 1 FROM pesquisa_relatorios r WHERE r.pesquisa_id = p.id AND r.status <> 'aprovado')
    UNION ALL SELECT v.uid, 'Responder a ida a campo' FROM (VALUES (uc.gestor_id), (coalesce(p.analista_id, _pesq_titular('DEUC')))) v(uid) WHERE p.etapa = 'em_campo'
       AND EXISTS (SELECT 1 FROM pesquisa_idas i WHERE i.pesquisa_id = p.id AND i.situacao = 'pedida')
    UNION ALL SELECT coalesce(p.analista_id, _pesq_titular('DEUC')), 'Conferir a mudança na equipe' WHERE p.etapa = 'em_campo'
       AND EXISTS (SELECT 1 FROM pesquisa_equipe e WHERE e.pesquisa_id = p.id AND e.aceito_em IS NULL AND e.retirado_em IS NULL AND p.aap_numero IS NOT NULL)
  ) x WHERE p.id = p_id AND x.uid IS NOT NULL AND NOT _pesq_eh_dono(x.uid, p.id)
$$;
-- termo de quem entra na equipe depois da autorização também é aceito em campo (resto igual à 400b)
CREATE OR REPLACE FUNCTION pesq_documento_registrar(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q pesquisas%ROWTYPE; t pesquisa_doc_tipos%ROWTYPE; v_dono boolean; v_ant pesquisa_documentos%ROWTYPE; v_id uuid; v_tam bigint; v_mime text; v_cam text := p->>'caminho'; v_sha text := lower(p->>'sha256');
BEGIN
  SELECT * INTO q FROM pesquisas WHERE id = (p->>'pesquisa_id')::uuid FOR UPDATE;
  IF NOT FOUND OR NOT coalesce(pesquisa_pode(q.id, 'enviar'), false) THEN RAISE EXCEPTION 'pesquisa: não encontrada na sua conta.'; END IF;
  v_dono := _pesq_eh_dono(auth.uid(), q.id);
  SELECT * INTO t FROM pesquisa_doc_tipos WHERE tipo::text = p->>'tipo';
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: tipo de documento desconhecido.'; END IF;
  IF v_sha IS NULL OR v_sha !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'pesquisa: o código de integridade do arquivo não veio. Envie de novo.'; END IF;
  IF coalesce(split_part(v_cam, '/', 1), '') <> q.id::text THEN RAISE EXCEPTION 'pesquisa: o arquivo não pertence a este pedido.'; END IF;
  IF q.etapa IN ('encerrada','arquivada') THEN RAISE EXCEPTION 'pesquisa: o processo está fechado.'; END IF;
  IF v_dono AND NOT (q.complementacao_solicitada OR (q.etapa = 'submetida' AND t.quando NOT IN ('termos','relatorios'))
      OR (q.etapa = 'manifestacao' AND t.quando = 'avulso') OR (q.etapa = 'termos' AND (t.quando = 'termos' OR t.tipo = 'seguro_vida'))
      OR (q.etapa IN ('em_campo','relatorios') AND (t.quando IN ('relatorios','avulso') OR (q.etapa = 'em_campo' AND t.tipo = 'termo_compromisso')))) THEN
    RAISE EXCEPTION 'pesquisa: este documento não pode ser enviado nesta etapa.';
  END IF;
  SELECT (o.metadata->>'size')::bigint, o.metadata->>'mimetype' INTO v_tam, v_mime FROM storage.objects o WHERE o.bucket_id = 'pesquisa-documentos' AND o.name = v_cam;
  IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: o arquivo não chegou ao servidor. Envie de novo.'; END IF;
  IF EXISTS (SELECT 1 FROM pesquisa_documentos WHERE storage_path = v_cam) OR v_cam = q.aap_pdf_path THEN RAISE EXCEPTION 'pesquisa: este arquivo já foi registrado.'; END IF;
  IF nullif(p->>'substitui', '') IS NOT NULL THEN
    SELECT * INTO v_ant FROM pesquisa_documentos WHERE id = (p->>'substitui')::uuid AND pesquisa_id = q.id AND tipo = t.tipo AND situacao <> 'substituido';
    IF NOT FOUND THEN RAISE EXCEPTION 'pesquisa: o documento a substituir não foi encontrado.'; END IF;
  ELSIF NOT t.multiplo THEN
    SELECT * INTO v_ant FROM pesquisa_documentos WHERE pesquisa_id = q.id AND tipo = t.tipo AND situacao <> 'substituido' ORDER BY versao DESC LIMIT 1;
  END IF;
  IF v_ant.sha256 = v_sha THEN RAISE EXCEPTION 'pesquisa: este arquivo é igual ao que já foi enviado.'; END IF;
  IF v_ant.id IS NOT NULL THEN UPDATE pesquisa_documentos SET situacao = 'substituido' WHERE id = v_ant.id; END IF;
  INSERT INTO pesquisa_documentos (pesquisa_id, tipo, nome_original, storage_path, tamanho_bytes, mime_type, enviado_por, enviado_por_id, sha256, versao, substitui_id, validade)
  VALUES (q.id, t.tipo, left(coalesce(nullif(trim(p->>'nome'), ''), t.nome), 200), v_cam, v_tam, v_mime,
          CASE WHEN v_dono THEN 'pesquisador' ELSE (SELECT nome_completo FROM usuarios WHERE id = auth.uid()) END, auth.uid(), v_sha,
          coalesce(v_ant.versao, 0) + 1, v_ant.id, nullif(p->>'validade', '')::date) RETURNING id INTO v_id;
  -- projeto novo depois de um parecer: o parecer era sobre outro texto
  IF q.etapa = 'pareceres' AND t.tipo = 'proposta' THEN UPDATE pesquisa_pareceres SET superado = true WHERE pesquisa_id = q.id AND rodada = q.rodada AND NOT superado; END IF;
  IF q.etapa = 'termos' AND t.tipo = 'termo_compromisso' THEN PERFORM _pesq_passar_vez(q.id); END IF;
  RETURN v_id;
END $$;
-- ── Leituras ──────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION pesq_campo(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_abre boolean; v_dono boolean;
BEGIN
  IF NOT coalesce(pesquisa_pode(p_id, 'ver'), false) THEN RETURN NULL; END IF;
  v_dono := _pesq_eh_dono(auth.uid(), p_id); v_abre := v_dono OR coalesce(pesquisa_pode(p_id, 'conferir'), false);
  RETURN jsonb_build_object(
    'primeira_ida', _pesq_prazo('ida_campo'), 'primeira_ida_alojamento', _pesq_prazo('ida_alojamento'),
    'credenciais', (SELECT jsonb_agg(jsonb_build_object('id', c.id, 'numero', c.numero, 'nome', c.nome, 'funcao', c.funcao, 'equipe_id', c.equipe_id, 'situacao', _pesq_situacao_cred(c), 'token', CASE WHEN v_abre THEN c.token END) ORDER BY c.revogada_em IS NOT NULL, c.numero) FROM pesquisa_credenciais c WHERE c.pesquisa_id = p_id),
    'equipe_pendente', (SELECT jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome_completo, 'funcao', e.funcao) ORDER BY e.criado_em) FROM pesquisa_equipe e JOIN pesquisas p ON p.id = e.pesquisa_id AND p.aap_numero IS NOT NULL WHERE e.pesquisa_id = p_id AND e.aceito_em IS NULL AND e.retirado_em IS NULL),
    'idas', (SELECT jsonb_agg(to_jsonb(i) - ARRAY['respondida_por','pesquisa_id'] || jsonb_build_object('quem', (SELECT jsonb_agg(c.nome ORDER BY c.numero) FROM pesquisa_credenciais c WHERE c.id = ANY (i.participantes)), 'respondida_por', (SELECT nome_completo FROM usuarios WHERE id = i.respondida_por)) ORDER BY i.inicio DESC) FROM pesquisa_idas i WHERE i.pesquisa_id = p_id),
    'coletas', (SELECT jsonb_agg(CASE WHEN v_abre OR NOT c.ameacada THEN to_jsonb(c) - ARRAY['criado_por','conferida_por'] ELSE (to_jsonb(c) - ARRAY['criado_por','conferida_por','lat','lng','precisao_m']) END ORDER BY c.coletado_em DESC) FROM pesquisa_coletas c WHERE c.pesquisa_id = p_id AND c.retirada_em IS NULL),
    'abordagens', CASE WHEN v_dono THEN NULL ELSE (SELECT jsonb_agg(jsonb_build_object('em', a.em, 'regular', a.regular, 'observacao', a.observacao, 'nome', c.nome, 'por', u.nome_completo) ORDER BY a.em DESC) FROM pesquisa_abordagens a LEFT JOIN pesquisa_credenciais c ON c.id = a.credencial_id JOIN usuarios u ON u.id = a.por WHERE a.pesquisa_id = p_id) END);
END $$;
-- Tudo o que o app guarda para trabalhar sem sinal. O gestor recebe o resumo (SHA-256) do código do QR, não o código:
-- confere a credencial que lhe mostram, mas não consegue fabricar uma.
CREATE OR REPLACE FUNCTION pesq_app_pacote() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_u uuid := auth.uid();
BEGIN
  RETURN jsonb_build_object('em', now(),
    'minhas', (SELECT jsonb_agg(jsonb_build_object('id', p.id, 'numero', p.numero_processo, 'titulo', p.titulo, 'uc', uc.nome, 'instituicao', p.pesquisador_instituicao, 'responsavel', p.pesquisador_nome, 'aap_numero', p.aap_numero, 'validade', p.aap_validade,
        'suspensa', p.suspensa_em IS NOT NULL, 'coleta', p.coleta_biologica, 'sisbio', p.sisbio_numero, 'condicoes', p.aap_condicionantes, 'campo', pesq_campo(p.id)) ORDER BY p.aap_emitida_em DESC)
      FROM pesquisas p LEFT JOIN unidades_conservacao uc ON uc.id = p.uc_id WHERE p.etapa IN ('em_campo','relatorios') AND _pesq_eh_dono(v_u, p.id)),
    'confiro', (SELECT jsonb_agg(jsonb_build_object('id', p.id, 'numero', p.numero_processo, 'titulo', p.titulo, 'uc', uc.nome, 'responsavel', p.pesquisador_nome, 'instituicao', p.pesquisador_instituicao, 'aap_numero', p.aap_numero, 'validade', p.aap_validade,
        'suspensa', p.suspensa_em IS NOT NULL, 'coleta', p.coleta_biologica, 'sisbio', p.sisbio_numero, 'condicoes', p.aap_condicionantes,
        'credenciais', (SELECT jsonb_agg(jsonb_build_object('id', c.id, 'numero', c.numero, 'nome', c.nome, 'funcao', c.funcao, 'situacao', _pesq_situacao_cred(c), 'resumo', encode(sha256(convert_to(c.token, 'UTF8')), 'hex')) ORDER BY c.numero) FROM pesquisa_credenciais c WHERE c.pesquisa_id = p.id),
        'idas', (SELECT jsonb_agg(jsonb_build_object('id', i.id, 'inicio', i.inicio, 'fim', i.fim, 'local', i.local, 'atividades', i.atividades, 'participantes', i.participantes, 'entrada_em', i.entrada_em, 'saida_em', i.saida_em) ORDER BY i.inicio) FROM pesquisa_idas i WHERE i.pesquisa_id = p.id AND i.situacao = 'confirmada' AND i.fim >= current_date - 7)) ORDER BY uc.nome, p.titulo)
      FROM pesquisas p LEFT JOIN unidades_conservacao uc ON uc.id = p.uc_id WHERE p.etapa = 'em_campo' AND coalesce(_pesq_papel(v_u, p.id, 'conferir'), false)));
END $$;

DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pesq\_%' OR proname LIKE 'pesq\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pesq\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION buscar_credencial_por_token(text) TO anon, authenticated;
REVOKE ALL ON FUNCTION trg_pesq_credenciais() FROM PUBLIC, anon, authenticated;
