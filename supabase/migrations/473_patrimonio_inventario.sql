-- 473 — Patrimônio, etapa 5: inventário.
-- Plano em docs/patrimonio/plano.md. Precisa da 463, da 467 e da 470. Rodar de novo não muda nada.
--
--   O gestor abre (INV-0001): o que entra, até quando e a comissão, de 2 a 10 pessoas; a primeira preside. A lista de bens é congelada na abertura.
--   Só a comissão confere. Quem responde pelo bem não confere o próprio. As leituras chegam em lote e podem repetir: vale a mais nova de cada bem.
--   Quem preside, ou o gestor, manda para assinatura quando não falta nenhum. Cada um assina com a senha o que leu (impressão digital). Reabrir derruba as assinaturas.
--   A última assinatura fecha: lugar e estado vão para a ficha, e o que não foi achado vira ocorrência de bem não encontrado, que segue o caminho da 470.
-- O que já se sabe onde está (conserto, viagem, empréstimo, furto, baixa pedida) não conta como falta: _pat_ausentes, a única conta disso.

CREATE TABLE IF NOT EXISTS pat_inventarios (
  id           uuid PRIMARY KEY,   -- gerado no navegador: enviar de novo não abre dois
  numero       integer GENERATED ALWAYS AS IDENTITY UNIQUE,
  titulo       text NOT NULL CHECK (length(btrim(titulo)) BETWEEN 3 AND 120),
  escopo       text NOT NULL CHECK (escopo IN ('tudo', 'setor', 'local', 'projeto')),
  alvos        text[] NOT NULL DEFAULT '{}',   -- setores ou lugares (id), projetos (código)
  escopo_texto text NOT NULL,                  -- por extenso, como era no dia
  prazo        date NOT NULL,
  ato          text CHECK (length(ato) <= 120),   -- portaria que designou a comissão
  situacao     text NOT NULL DEFAULT 'aberto' CHECK (situacao IN ('aberto', 'assinatura', 'concluido', 'cancelado')),
  hash         text,
  historico    jsonb NOT NULL DEFAULT '[]',
  aberto_por   uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  aberto_em    timestamptz NOT NULL DEFAULT now(),
  enviado_em   timestamptz,
  concluido_em timestamptz,
  CHECK (situacao NOT IN ('assinatura', 'concluido') OR (hash IS NOT NULL AND enviado_em IS NOT NULL)),
  CHECK ((situacao = 'concluido') = (concluido_em IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS pat_inventario_comissao (
  inventario_id uuid NOT NULL REFERENCES pat_inventarios(id),
  pessoa_id     uuid NOT NULL REFERENCES usuarios(id),
  preside       boolean NOT NULL DEFAULT false,
  assinou_em    timestamptz,
  PRIMARY KEY (inventario_id, pessoa_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pat_inventario_preside ON pat_inventario_comissao (inventario_id) WHERE preside;
CREATE INDEX IF NOT EXISTS idx_pat_inventario_comissao_pessoa ON pat_inventario_comissao (pessoa_id);

CREATE TABLE IF NOT EXISTS pat_inventario_itens (
  inventario_id   uuid NOT NULL REFERENCES pat_inventarios(id),
  bem_id          uuid NOT NULL REFERENCES pat_bens(id),
  esperado        boolean NOT NULL DEFAULT true,   -- falso: achado fora da lista
  -- o que o cadastro dizia: na abertura e, depois, no momento da conferência
  local_id        uuid REFERENCES pat_locais(id),
  setor_id        uuid REFERENCES unidades_organizacionais(id),
  responsavel_id  uuid REFERENCES usuarios(id),
  condicao        text NOT NULL,
  -- o que a comissão encontrou
  resultado       text CHECK (resultado IN ('achado', 'nao_achado', 'sem_acesso', 'ausente')),
  achado_local    uuid REFERENCES pat_locais(id),
  achado_condicao text CHECK (achado_condicao IN ('novo', 'bom', 'regular', 'ruim', 'inservivel')),
  com_outra       text CHECK (length(com_outra) <= 120),   -- está com outra pessoa, e não com quem responde por ele
  sem_etiqueta    boolean NOT NULL DEFAULT false,
  observacao      text CHECK (length(observacao) <= 500),
  modo            text CHECK (modo IN ('qr', 'digitado', 'lista')),
  conferido_por   uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  lido_em         timestamptz,   -- hora do aparelho: a leitura pode ter sido feita sem sinal
  PRIMARY KEY (inventario_id, bem_id),
  CHECK (resultado IS DISTINCT FROM 'achado' OR (achado_local IS NOT NULL AND achado_condicao IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_pat_inventario_itens_bem ON pat_inventario_itens (bem_id);

-- Achado sem ficha nenhuma: o gestor cadastra, liga à ficha certa ou diz que não é patrimônio
CREATE TABLE IF NOT EXISTS pat_inventario_achados (
  id            uuid PRIMARY KEY,   -- gerado no aparelho
  inventario_id uuid NOT NULL REFERENCES pat_inventarios(id),
  descricao     text NOT NULL CHECK (length(btrim(descricao)) BETWEEN 3 AND 200),
  local_id      uuid NOT NULL REFERENCES pat_locais(id),
  observacao    text CHECK (length(observacao) <= 500),
  foto          text,
  por           uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  em            timestamptz NOT NULL DEFAULT now(),
  retirado_em   timestamptz,   -- a própria comissão desistiu do registro
  bem_id        uuid REFERENCES pat_bens(id),
  fora          text CHECK (length(fora) <= 300)
);
CREATE INDEX IF NOT EXISTS idx_pat_inventario_achados ON pat_inventario_achados (inventario_id);

ALTER TABLE pat_bens        ADD COLUMN IF NOT EXISTS conferido_em date;   -- último inventário em que foi achado
ALTER TABLE pat_ocorrencias ADD COLUMN IF NOT EXISTS inventario_id uuid REFERENCES pat_inventarios(id);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['pat_inventarios', 'pat_inventario_comissao', 'pat_inventario_itens', 'pat_inventario_achados'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', t);
    IF t IN ('pat_inventarios', 'pat_inventario_achados') THEN EXECUTE format('CREATE OR REPLACE TRIGGER %I AFTER INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar(''id'')', 'trg_trilha_' || t, t); END IF;
  END LOOP;
  REVOKE ALL ON SEQUENCE pat_inventarios_numero_seq FROM PUBLIC, anon, authenticated;
END $$;

-- ── Peças internas ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION _pat_inv_cod(n integer) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT 'INV-' || lpad(n::text, greatest(4, length(n::text)), '0') $$;
CREATE OR REPLACE FUNCTION _pat_inv_membro(p_inv uuid, p uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM pat_inventario_comissao WHERE inventario_id = p_inv AND pessoa_id = p) $$;
CREATE OR REPLACE FUNCTION _pat_local_nome(p uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT nome FROM pat_locais WHERE id = p $$;

-- Bens que já se sabe onde estão, e por quê. Um motivo por bem, na ordem do que mais importa.
CREATE OR REPLACE FUNCTION _pat_ausentes() RETURNS TABLE (bem_id uuid, texto text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT ON (z.bem) z.bem, z.txt FROM (
    SELECT b.id AS bem, 1 AS o, CASE b.situacao WHEN 'baixado' THEN 'Teve baixa depois da abertura' ELSE 'Cadastro anulado depois da abertura' END AS txt FROM pat_bens b WHERE b.situacao IN ('baixado', 'anulado')
    UNION ALL SELECT o.bem_id, 2, 'Já registrado como ' || _pat_ocorrencia_nome(o.tipo) || ' (' || _pat_ocorrencia_cod(o.numero) || ')' FROM pat_ocorrencias o WHERE o.situacao = 'aberta' AND o.tipo IN ('furto', 'extravio')
    UNION ALL SELECT s.bem_id, 3, 'No conserto, em ' || s.oficina || ', até ' || to_char(s.previsto_para, 'DD/MM/YYYY') FROM pat_consertos s WHERE s.voltou_em IS NULL
    UNION ALL SELECT r.bem_id, 4, CASE r.modulo WHEN 'frota' THEN 'Em viagem' ELSE 'Com ' || coalesce(r.com, 'um monitor') || ', pela retirada no aplicativo' END FROM pat_registros r WHERE r.na_rua AND r.bem_id IS NOT NULL
    UNION ALL SELECT b.id, 5, 'Emprestado a ' || _pat_nome(b.responsavel_id) || ' até ' || to_char(b.devolver_ate, 'DD/MM/YYYY') FROM pat_bens b WHERE b.situacao = 'emprestado'
    UNION ALL SELECT i.bem_id, 6, 'Baixa pedida (' || _pat_baixa_cod(x.numero) || ')' FROM pat_baixas x JOIN pat_baixa_itens i ON i.baixa_id = x.id WHERE x.situacao = 'pedida') z ORDER BY z.bem, z.o
$$;
CREATE OR REPLACE FUNCTION _pat_inv_anotar(p_inv uuid, p_texto text, p_motivo text DEFAULT NULL) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE pat_inventarios SET historico = historico || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('em', now(), 'quem', auth.uid(), 'texto', p_texto, 'motivo', _pat_txt(p_motivo)))) WHERE id = p_inv
$$;
-- Sino: leva à tela do inventário
CREATE OR REPLACE FUNCTION _pat_inv_avisar(p_quem uuid[], p_inv uuid, p_titulo text, p_texto text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, remetente_id, meta)
  SELECT 'sistema', left(p_titulo, 200), left(p_texto, 1000), x, auth.uid(), jsonb_build_object('modulo', 'patrimonio', 'subtipo', 'patrimonio_inventario', 'inventario_id', p_inv)
    FROM (SELECT DISTINCT q AS x FROM unnest(p_quem) q WHERE q IS NOT NULL AND q IS DISTINCT FROM auth.uid()) y WHERE _pat_conta(x)
$$;
CREATE OR REPLACE FUNCTION _pat_inv_comissao(p_inv uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT coalesce(array_agg(pessoa_id), '{}') FROM pat_inventario_comissao WHERE inventario_id = p_inv $$;
-- Lê com trava, para gravar. p_quem: comissao | conduz (quem preside ou o gestor) | gestor
CREATE OR REPLACE FUNCTION _pat_inv_exigir(p_inv uuid, e pat_escopo, p_quem text, p_situacoes text[]) RETURNS pat_inventarios LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i pat_inventarios;
BEGIN
  SELECT * INTO i FROM pat_inventarios WHERE id = p_inv FOR UPDATE;
  IF NOT FOUND OR NOT (e.geral OR _pat_inv_membro(p_inv, e.eu)) THEN RAISE EXCEPTION 'patrimonio: Inventário não encontrado ou fora do seu acesso.' USING ERRCODE = '42501'; END IF;
  IF NOT (CASE p_quem WHEN 'comissao' THEN _pat_inv_membro(p_inv, e.eu) WHEN 'gestor' THEN e.gere ELSE e.gere OR EXISTS (SELECT 1 FROM pat_inventario_comissao WHERE inventario_id = p_inv AND pessoa_id = e.eu AND preside) END) THEN
    RAISE EXCEPTION 'patrimonio: %', CASE p_quem WHEN 'comissao' THEN 'Só a comissão deste inventário faz isto.' WHEN 'gestor' THEN 'Só o gestor do patrimônio faz isto.' ELSE 'Só quem preside a comissão ou o gestor faz isto.' END USING ERRCODE = '42501';
  END IF;
  IF NOT i.situacao = ANY (p_situacoes) THEN RAISE EXCEPTION 'patrimonio: O % %.', _pat_inv_cod(i.numero), CASE i.situacao WHEN 'aberto' THEN 'ainda está sendo conferido' WHEN 'assinatura' THEN 'já foi para assinatura. Para mudar, peça a quem preside para reabrir' WHEN 'concluido' THEN 'já foi concluído' ELSE 'foi cancelado' END; END IF;
  RETURN i;
END $$;
-- A comissão: de 2 a 10 contas da mesa, sem repetir. Conferida antes de gravar, para não gastar número à toa.
CREATE OR REPLACE FUNCTION _pat_inv_comissao_ler(p jsonb) RETURNS uuid[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE l uuid[] := ARRAY(SELECT q::uuid FROM jsonb_array_elements_text(coalesce(p, '[]')) WITH ORDINALITY z(q, o) GROUP BY q ORDER BY min(o)); x uuid;
BEGIN
  IF cardinality(l) NOT BETWEEN 2 AND 10 THEN RAISE EXCEPTION 'patrimonio: A comissão tem de 2 a 10 pessoas.'; END IF;
  FOREACH x IN ARRAY l LOOP IF NOT _pat_conta(x) THEN RAISE EXCEPTION 'patrimonio: % não pode participar: a conta está desativada ou não é da mesa.', _pat_nome(x); END IF; END LOOP;
  RETURN l;
END $$;
-- A primeira pessoa preside. Quem sai da comissão deixa as leituras que fez.
CREATE OR REPLACE FUNCTION _pat_inv_comissao_gravar(p_inv uuid, l uuid[]) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM pat_inventario_comissao WHERE inventario_id = p_inv;   -- a troca fica no histórico do inventário
  INSERT INTO pat_inventario_comissao (inventario_id, pessoa_id, preside) SELECT p_inv, x, o = 1 FROM unnest(l) WITH ORDINALITY z(x, o);
$$;
CREATE OR REPLACE FUNCTION _pat_inv_hash(p_inv uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT encode(sha256(convert_to(concat_ws('|', _pat_inv_cod(i.numero), i.titulo, i.escopo_texto, i.ato, extract(epoch FROM i.aberto_em), extract(epoch FROM i.enviado_em),
    (SELECT string_agg(c.pessoa_id::text || c.preside, ',' ORDER BY c.pessoa_id) FROM pat_inventario_comissao c WHERE c.inventario_id = i.id),
    (SELECT string_agg(concat_ws(';', b.codigo, q.esperado, q.local_id, q.condicao, q.responsavel_id, q.resultado, q.achado_local, q.achado_condicao, q.com_outra, q.sem_etiqueta, q.observacao, q.conferido_por), '|' ORDER BY b.codigo) FROM pat_inventario_itens q JOIN pat_bens b ON b.id = q.bem_id WHERE q.inventario_id = i.id AND (q.esperado OR q.resultado IS NOT NULL)),
    (SELECT string_agg(concat_ws(';', a.descricao, a.local_id, a.observacao, a.foto), '|' ORDER BY a.id) FROM pat_inventario_achados a WHERE a.inventario_id = i.id AND a.retirado_em IS NULL)), 'UTF8')), 'hex') FROM pat_inventarios i WHERE i.id = p_inv
$$;

-- ── Leitura ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION _pat_inv_resumo(i pat_inventarios, e pat_escopo) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', i.id, 'codigo', _pat_inv_cod(i.numero), 'titulo', i.titulo, 'escopo_texto', i.escopo_texto, 'situacao', i.situacao, 'prazo', i.prazo, 'aberto_em', i.aberto_em, 'concluido_em', i.concluido_em,
    'membro', _pat_inv_membro(i.id, e.eu), 'assina', i.situacao = 'assinatura' AND EXISTS (SELECT 1 FROM pat_inventario_comissao WHERE inventario_id = i.id AND pessoa_id = e.eu AND assinou_em IS NULL),
    'comissao', (SELECT jsonb_agg(jsonb_build_object('id', c.pessoa_id, 'nome', _pat_nome(c.pessoa_id), 'preside', c.preside, 'assinou_em', c.assinou_em) ORDER BY c.preside DESC, _pat_nome(c.pessoa_id)) FROM pat_inventario_comissao c WHERE c.inventario_id = i.id),
    'sem_ficha', (SELECT count(*) FROM pat_inventario_achados a WHERE a.inventario_id = i.id AND a.retirado_em IS NULL AND a.bem_id IS NULL AND a.fora IS NULL)) || n.j
    FROM (SELECT jsonb_build_object('total', count(*) FILTER (WHERE esperado), 'achados', count(*) FILTER (WHERE esperado AND resultado = 'achado'), 'nao_achados', count(*) FILTER (WHERE resultado = 'nao_achado'), 'sem_acesso', count(*) FILTER (WHERE resultado = 'sem_acesso'), 'ausentes', count(*) FILTER (WHERE resultado = 'ausente' OR (i.situacao = 'aberto' AND esperado AND resultado IS NULL AND x.bem_id IS NOT NULL)),
      'fora_da_lista', count(*) FILTER (WHERE NOT esperado AND resultado IS NOT NULL)) AS j FROM pat_inventario_itens q LEFT JOIN _pat_ausentes() x ON x.bem_id = q.bem_id WHERE q.inventario_id = i.id) n
$$;
-- A lista inteira, para conferir no celular e para o relatório. Sem valor: quem confere não precisa dele.
CREATE OR REPLACE FUNCTION pat_inventario(p_inv uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); i pat_inventarios; v_membro boolean; v_preside boolean;
BEGIN
  SELECT * INTO i FROM pat_inventarios WHERE id = p_inv;
  v_membro := _pat_inv_membro(p_inv, e.eu);
  IF i.id IS NULL OR NOT (e.geral OR v_membro) THEN RETURN NULL; END IF;
  v_preside := EXISTS (SELECT 1 FROM pat_inventario_comissao WHERE inventario_id = p_inv AND pessoa_id = e.eu AND preside);
  RETURN _pat_inv_resumo(i, e) || jsonb_build_object('eu', e.eu, 'eu_nome', _pat_nome(e.eu), 'escopo', i.escopo, 'ato', i.ato, 'aberto_por', _pat_nome(i.aberto_por), 'enviado_em', i.enviado_em, 'hash', coalesce(i.hash, ''), 'integro', i.hash IS NULL OR i.hash = _pat_inv_hash(i.id),
    'pode', jsonb_build_object('conferir', v_membro AND i.situacao = 'aberto', 'enviar', (v_preside OR e.gere) AND i.situacao = 'aberto', 'reabrir', (v_preside OR e.gere) AND i.situacao = 'assinatura', 'editar', e.gere AND i.situacao = 'aberto', 'cancelar', e.gere AND i.situacao IN ('aberto', 'assinatura'), 'resolver', e.gere AND i.situacao <> 'cancelado'),
    'locais', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome) ORDER BY nome), '[]') FROM pat_locais WHERE ativo),
    'historico', (SELECT coalesce(jsonb_agg((h - 'quem') || jsonb_build_object('autor', CASE WHEN h ? 'quem' THEN _pat_nome((h->>'quem')::uuid) ELSE 'Sistema' END) ORDER BY o DESC), '[]') FROM jsonb_array_elements(i.historico) WITH ORDINALITY z(h, o)),
    'itens', (SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('bem', b.id, 'codigo', b.codigo, 'nome', concat_ws(' ', b.descricao, b.marca, b.modelo), 'serie', b.serie, 'tombamento', b.tombamento, 'categoria', c.nome, 'foto', f.caminho, 'esperado', q.esperado, 'situacao', b.situacao, 'local_id', q.local_id, 'local', l.nome,
        'setor', s.sigla, 'com', r.nome_completo, 'com_id', q.responsavel_id, 'condicao', q.condicao, 'resultado', q.resultado, 'achado_local', q.achado_local, 'achado_nome', la.nome, 'achado_condicao', q.achado_condicao, 'com_outra', q.com_outra, 'sem_etiqueta', q.sem_etiqueta, 'observacao', q.observacao, 'modo', q.modo,
        'por', p.nome_completo, 'por_id', q.conferido_por, 'em', q.lido_em, 'novo', NOT q.esperado AND b.criado_em > i.aberto_em, 'ausente', CASE WHEN q.esperado AND q.resultado IS NULL THEN x.texto END, 'ocorrencia', (SELECT _pat_ocorrencia_cod(o.numero) FROM pat_ocorrencias o WHERE o.inventario_id = i.id AND o.bem_id = b.id LIMIT 1),
        'frase', CASE WHEN q.sem_etiqueta THEN (SELECT coalesce(j.frase_etiqueta, 'Adquirido com recursos do projeto ' || j.nome) FROM pat_vinculos v JOIN projetos_institucionais j ON j.codigo = v.projeto WHERE v.bem_id = b.id AND v.papel = 'comprado' AND v.ate IS NULL LIMIT 1) END,
        'agora_com', b.responsavel_id, 'oc_aberta', (SELECT o.tipo FROM pat_ocorrencias o WHERE o.bem_id = b.id AND o.situacao = 'aberta'))) ORDER BY b.codigo), '[]')
      FROM pat_inventario_itens q JOIN pat_bens b ON b.id = q.bem_id LEFT JOIN pat_categorias c ON c.codigo = b.categoria LEFT JOIN pat_arquivos f ON f.bem_id = b.id AND f.tipo = 'frente' AND f.ativo LEFT JOIN pat_locais l ON l.id = q.local_id LEFT JOIN pat_locais la ON la.id = q.achado_local
        LEFT JOIN unidades_organizacionais s ON s.id = q.setor_id LEFT JOIN usuarios r ON r.id = q.responsavel_id LEFT JOIN usuarios p ON p.id = q.conferido_por LEFT JOIN _pat_ausentes() x ON x.bem_id = b.id
     WHERE q.inventario_id = i.id AND (q.esperado OR q.resultado IS NOT NULL)),
    'achados_sem_ficha', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'descricao', a.descricao, 'local_id', a.local_id, 'local', _pat_local_nome(a.local_id), 'observacao', a.observacao, 'foto', a.foto, 'por', _pat_nome(a.por), 'por_id', a.por, 'em', a.em, 'bem', a.bem_id, 'codigo', (SELECT codigo FROM pat_bens WHERE id = a.bem_id), 'fora', a.fora) ORDER BY a.em), '[]')
      FROM pat_inventario_achados a WHERE a.inventario_id = i.id AND a.retirado_em IS NULL));
END $$;

-- ── Abrir e mudar ───────────────────────────────────────────
-- p: { id, titulo, escopo, alvos, prazo, ato, comissao: [uuid], avisar }
CREATE OR REPLACE FUNCTION pat_inventario_abrir(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); i pat_inventarios; v_id uuid := nullif(p->>'id', '')::uuid; v_esc text := coalesce(p->>'escopo', ''); v_alvos text[]; v_txt text; v_prazo date := nullif(p->>'prazo', '')::date; v_bens uuid[]; v_outro text; v_n int; v_cod text; v_com uuid[];
BEGIN
  IF v_id IS NULL THEN RAISE EXCEPTION 'patrimonio: Recarregue a página e tente de novo.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('pat_inventario'));   -- dois abertos ao mesmo tempo não dividem um bem
  IF EXISTS (SELECT 1 FROM pat_inventarios WHERE id = v_id) THEN RETURN v_id; END IF;
  IF length(coalesce(_pat_txt(p->>'titulo'), '')) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'patrimonio: Dê um nome ao inventário.'; END IF;
  IF v_prazo IS NULL OR v_prazo < _pat_hoje() OR v_prazo > _pat_hoje() + 366 THEN RAISE EXCEPTION 'patrimonio: O prazo fica entre hoje e um ano.'; END IF;
  v_com := _pat_inv_comissao_ler(p->'comissao');
  IF v_esc NOT IN ('tudo', 'setor', 'local', 'projeto') THEN RAISE EXCEPTION 'patrimonio: Diga o que entra no inventário.'; END IF;
  v_alvos := CASE WHEN v_esc = 'tudo' THEN '{}' ELSE ARRAY(SELECT DISTINCT q FROM jsonb_array_elements_text(coalesce(p->'alvos', '[]')) q ORDER BY 1) END;
  v_txt := CASE v_esc WHEN 'tudo' THEN 'Todos os bens' WHEN 'setor' THEN (SELECT 'Setor: ' || string_agg(sigla, ', ' ORDER BY sigla) FROM unidades_organizacionais WHERE id::text = ANY (v_alvos))
    WHEN 'local' THEN (SELECT 'Lugar: ' || string_agg(nome, ', ' ORDER BY nome) FROM pat_locais WHERE id::text = ANY (v_alvos)) ELSE (SELECT 'Projeto: ' || string_agg(nome, ', ' ORDER BY nome) FROM projetos_institucionais WHERE codigo = ANY (v_alvos)) END;
  IF v_txt IS NULL THEN RAISE EXCEPTION 'patrimonio: Escolha %.', CASE v_esc WHEN 'setor' THEN 'os setores' WHEN 'local' THEN 'os lugares' ELSE 'os projetos' END; END IF;
  v_bens := ARRAY(SELECT b.id FROM pat_bens b WHERE b.situacao NOT IN ('anulado', 'baixado') AND CASE v_esc WHEN 'tudo' THEN true WHEN 'setor' THEN b.setor_id::text = ANY (v_alvos) WHEN 'local' THEN b.local_id::text = ANY (v_alvos)
    ELSE EXISTS (SELECT 1 FROM pat_vinculos v WHERE v.bem_id = b.id AND v.ate IS NULL AND v.projeto = ANY (v_alvos)) END);
  IF cardinality(v_bens) = 0 THEN RAISE EXCEPTION 'patrimonio: Não há nenhum bem para conferir com essa escolha.'; END IF;
  SELECT string_agg(DISTINCT _pat_inv_cod(o.numero), ', '), count(DISTINCT q.bem_id) INTO v_outro, v_n FROM pat_inventario_itens q JOIN pat_inventarios o ON o.id = q.inventario_id WHERE o.situacao IN ('aberto', 'assinatura') AND q.esperado AND q.bem_id = ANY (v_bens);
  IF v_n > 0 THEN RAISE EXCEPTION 'patrimonio: % % em outro inventário que ainda não terminou (%). Conclua ou cancele antes.', v_n, CASE v_n WHEN 1 THEN 'destes bens já está' ELSE 'destes bens já estão' END, v_outro; END IF;
  INSERT INTO pat_inventarios (id, titulo, escopo, alvos, escopo_texto, prazo, ato, aberto_por) VALUES (v_id, _pat_txt(p->>'titulo'), v_esc, v_alvos, left(v_txt, 1000), v_prazo, left(_pat_txt(p->>'ato'), 120), e.eu) RETURNING * INTO i;
  v_cod := _pat_inv_cod(i.numero);
  PERFORM _pat_inv_comissao_gravar(i.id, v_com);
  INSERT INTO pat_inventario_itens (inventario_id, bem_id, local_id, setor_id, responsavel_id, condicao) SELECT i.id, b.id, b.local_id, b.setor_id, b.responsavel_id, b.condicao FROM pat_bens b WHERE b.id = ANY (v_bens);
  PERFORM _pat_inv_anotar(i.id, 'abriu o inventário, com ' || cardinality(v_bens) || CASE cardinality(v_bens) WHEN 1 THEN ' bem' ELSE ' bens' END);
  PERFORM _pat_inv_avisar(_pat_inv_comissao(i.id), i.id, 'Você está na comissão do inventário ' || v_cod, i.titulo || ': ' || cardinality(v_bens) || CASE cardinality(v_bens) WHEN 1 THEN ' bem' ELSE ' bens' END || ' para conferir até ' || to_char(v_prazo, 'DD/MM/YYYY') || '. A conferência é pelo celular, lendo a etiqueta.');
  IF coalesce((p->>'avisar')::boolean, false) THEN
    PERFORM _pat_avisar(ARRAY(SELECT DISTINCT b.responsavel_id FROM pat_bens b WHERE b.id = ANY (v_bens) AND b.responsavel_id IS NOT NULL AND NOT _pat_inv_membro(i.id, b.responsavel_id)), 'patrimonio_resposta', 'Vai haver conferência dos bens que estão com você',
      'A comissão do inventário ' || v_cod || ' passa até ' || to_char(v_prazo, 'DD/MM/YYYY') || '. Deixe os bens à mão, com a etiqueta à vista.', NULL);
  END IF;
  RETURN i.id;
END $$;
-- p: { titulo, prazo, ato, comissao }. O que entrou na lista não muda.
CREATE OR REPLACE FUNCTION pat_inventario_editar(p_inv uuid, p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); i pat_inventarios := _pat_inv_exigir(p_inv, e, 'gestor', '{aberto}'); v_prazo date := nullif(p->>'prazo', '')::date; v_com uuid[] := _pat_inv_comissao_ler(p->'comissao'); v_antes uuid[] := _pat_inv_comissao(p_inv); antes text; depois text;
BEGIN
  IF length(coalesce(_pat_txt(p->>'titulo'), '')) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'patrimonio: Dê um nome ao inventário.'; END IF;
  IF v_prazo IS NULL OR (v_prazo <> i.prazo AND v_prazo < _pat_hoje()) OR v_prazo > _pat_hoje() + 366 THEN RAISE EXCEPTION 'patrimonio: O prazo fica entre hoje e um ano.'; END IF;
  -- a ordem não importa, só quem preside, que vem primeiro
  SELECT string_agg(_pat_nome(c.pessoa_id), ', ' ORDER BY c.preside DESC, _pat_nome(c.pessoa_id)) INTO antes FROM pat_inventario_comissao c WHERE c.inventario_id = p_inv;
  PERFORM _pat_inv_comissao_gravar(p_inv, v_com);
  SELECT string_agg(_pat_nome(c.pessoa_id), ', ' ORDER BY c.preside DESC, _pat_nome(c.pessoa_id)) INTO depois FROM pat_inventario_comissao c WHERE c.inventario_id = p_inv;
  UPDATE pat_inventarios SET titulo = _pat_txt(p->>'titulo'), prazo = v_prazo, ato = left(_pat_txt(p->>'ato'), 120) WHERE id = p_inv;
  PERFORM _pat_inv_anotar(p_inv, 'mudou o inventário', concat_ws('. ', CASE WHEN v_prazo <> i.prazo THEN 'Prazo: de ' || to_char(i.prazo, 'DD/MM/YYYY') || ' para ' || to_char(v_prazo, 'DD/MM/YYYY') END, CASE WHEN antes <> depois THEN 'Comissão: ' || depois END));
  PERFORM _pat_inv_avisar(ARRAY(SELECT q FROM unnest(v_com) q WHERE NOT q = ANY (v_antes)), p_inv, 'Você está na comissão do inventário ' || _pat_inv_cod(i.numero), _pat_txt(p->>'titulo') || ', com prazo até ' || to_char(v_prazo, 'DD/MM/YYYY') || '. A conferência é pelo celular, lendo a etiqueta.');
END $$;

-- ── Conferir ────────────────────────────────────────────────
-- p: [{ codigo, resultado, local_id, condicao, com_outra, sem_etiqueta, observacao, modo, em }], até 500 por vez. codigo é o da etiqueta: serve também para bem fora da lista, que o aparelho não conhece.
-- resultado vazio desfaz. Devolve só o que não entrou: [{ codigo, erro }]. Uma leitura recusada não segura as outras.
CREATE OR REPLACE FUNCTION pat_inventario_conferir(p_inv uuid, p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); i pat_inventarios := _pat_inv_exigir(p_inv, e, 'comissao', '{aberto}'); x jsonb; b pat_bens; q pat_inventario_itens; v_em timestamptz; v_res text; v_loc uuid; v_erro text; fora jsonb := '[]';
BEGIN
  IF jsonb_typeof(p) IS DISTINCT FROM 'array' OR jsonb_array_length(p) > 500 THEN RAISE EXCEPTION 'patrimonio: Envie até 500 leituras por vez.'; END IF;
  FOR x IN SELECT z FROM jsonb_array_elements(p) z LOOP
    v_erro := NULL; v_res := nullif(x->>'resultado', ''); v_loc := nullif(x->>'local_id', '')::uuid;
    v_em := greatest(i.aberto_em, least(now(), coalesce(nullif(x->>'em', '')::timestamptz, now())));   -- relógio do celular errado não vale
    SELECT * INTO b FROM pat_bens WHERE codigo = x->>'codigo';
    SELECT * INTO q FROM pat_inventario_itens WHERE inventario_id = i.id AND bem_id = b.id;
    IF b.id IS NULL THEN v_erro := 'Não há bem com este número.';
    ELSIF q.lido_em > v_em THEN CONTINUE;   -- já há leitura mais nova deste bem
    ELSIF v_res IS NOT NULL AND v_res NOT IN ('achado', 'nao_achado', 'sem_acesso') THEN v_erro := 'Resultado desconhecido.';
    ELSIF v_res IS NOT NULL AND b.responsavel_id = e.eu THEN v_erro := 'Você responde por este bem. Outra pessoa da comissão precisa conferir.';
    ELSIF v_res = 'achado' AND NOT EXISTS (SELECT 1 FROM pat_locais WHERE id = v_loc AND ativo) THEN v_erro := 'Diga em que lugar ele está.';
    ELSIF v_res = 'achado' AND coalesce(x->>'condicao', '') NOT IN ('novo', 'bom', 'regular', 'ruim', 'inservivel') THEN v_erro := 'Diga em que estado ele está.';
    ELSIF v_res IN ('nao_achado', 'sem_acesso') AND NOT coalesce(q.esperado, false) THEN v_erro := 'Este bem não está na lista deste inventário.';
    ELSIF v_res = 'sem_acesso' AND length(coalesce(_pat_txt(x->>'observacao'), '')) < 5 THEN v_erro := 'Diga por que não deu para conferir.'; END IF;
    IF v_erro IS NOT NULL THEN fora := fora || jsonb_build_array(jsonb_build_object('codigo', x->>'codigo', 'erro', v_erro)); CONTINUE; END IF;
    IF v_res IS NULL AND q.bem_id IS NULL THEN CONTINUE; END IF;
    INSERT INTO pat_inventario_itens AS y (inventario_id, bem_id, esperado, local_id, setor_id, responsavel_id, condicao, resultado, achado_local, achado_condicao, com_outra, sem_etiqueta, observacao, modo, conferido_por, lido_em)
    VALUES (i.id, b.id, false, b.local_id, b.setor_id, b.responsavel_id, b.condicao, v_res, CASE WHEN v_res = 'achado' THEN v_loc END, CASE WHEN v_res = 'achado' THEN x->>'condicao' END, CASE WHEN v_res = 'achado' THEN left(_pat_txt(x->>'com_outra'), 120) END,
      v_res = 'achado' AND coalesce((x->>'sem_etiqueta')::boolean, false), CASE WHEN v_res IS NOT NULL THEN left(_pat_txt(x->>'observacao'), 500) END, CASE WHEN x->>'modo' IN ('qr', 'digitado', 'lista') THEN x->>'modo' ELSE 'lista' END, CASE WHEN v_res IS NOT NULL THEN e.eu END, v_em)
    ON CONFLICT (inventario_id, bem_id) DO UPDATE SET local_id = excluded.local_id, setor_id = excluded.setor_id, responsavel_id = excluded.responsavel_id, condicao = excluded.condicao, resultado = excluded.resultado, achado_local = excluded.achado_local, achado_condicao = excluded.achado_condicao,
      com_outra = excluded.com_outra, sem_etiqueta = excluded.sem_etiqueta, observacao = excluded.observacao, modo = excluded.modo, conferido_por = excluded.conferido_por, lido_em = excluded.lido_em;
  END LOOP;
  RETURN fora;
END $$;
-- Lugar que ainda não está na lista: a comissão cria no caminho. Se já existe, devolve o que há.
CREATE OR REPLACE FUNCTION pat_inventario_lugar(p_inv uuid, p_nome text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); i pat_inventarios := _pat_inv_exigir(p_inv, e, 'comissao', '{aberto}'); v text := _pat_txt(p_nome); v_id uuid;
BEGIN
  IF length(coalesce(v, '')) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'patrimonio: Escreva o nome do lugar.'; END IF;
  SELECT id INTO v_id FROM pat_locais WHERE lower(btrim(nome)) = lower(v);
  IF v_id IS NULL THEN INSERT INTO pat_locais (nome) VALUES (v) RETURNING id INTO v_id; PERFORM _pat_inv_anotar(p_inv, 'criou o lugar ' || v);
  ELSE UPDATE pat_locais SET ativo = true WHERE id = v_id AND NOT ativo; END IF;
  RETURN v_id;
END $$;
-- p: { id, descricao, local_id, observacao, foto, em, retirar }
CREATE OR REPLACE FUNCTION pat_inventario_achado(p_inv uuid, p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); i pat_inventarios := _pat_inv_exigir(p_inv, e, 'comissao', '{aberto}'); v_id uuid := nullif(p->>'id', '')::uuid; v_foto text := nullif(p->>'foto', '');
BEGIN
  IF coalesce((p->>'retirar')::boolean, false) THEN UPDATE pat_inventario_achados SET retirado_em = now() WHERE id = v_id AND inventario_id = p_inv AND bem_id IS NULL AND retirado_em IS NULL; RETURN; END IF;
  IF v_id IS NULL THEN RAISE EXCEPTION 'patrimonio: Recarregue a página e tente de novo.'; END IF;
  IF length(coalesce(_pat_txt(p->>'descricao'), '')) NOT BETWEEN 3 AND 200 THEN RAISE EXCEPTION 'patrimonio: Diga o que é.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pat_locais WHERE id = nullif(p->>'local_id', '')::uuid AND ativo) THEN RAISE EXCEPTION 'patrimonio: Diga em que lugar está.'; END IF;
  IF v_foto IS NOT NULL AND NOT _pat_arquivo_chegou(v_foto, p_inv) THEN RAISE EXCEPTION 'patrimonio: A foto não chegou. Envie de novo.'; END IF;
  INSERT INTO pat_inventario_achados (id, inventario_id, descricao, local_id, observacao, foto, por, em)
  VALUES (v_id, p_inv, _pat_txt(p->>'descricao'), (p->>'local_id')::uuid, left(_pat_txt(p->>'observacao'), 500), v_foto, e.eu, greatest(i.aberto_em, least(now(), coalesce(nullif(p->>'em', '')::timestamptz, now())))) ON CONFLICT (id) DO NOTHING;
END $$;

-- ── Assinar e fechar ────────────────────────────────────────
CREATE OR REPLACE FUNCTION pat_inventario_enviar(p_inv uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); i pat_inventarios := _pat_inv_exigir(p_inv, e, 'conduz', '{aberto}'); n int; x uuid;
BEGIN
  FOREACH x IN ARRAY _pat_inv_comissao(p_inv) LOOP IF NOT _pat_conta(x) THEN RAISE EXCEPTION 'patrimonio: A conta de % foi desativada. O gestor precisa trocar essa pessoa na comissão antes.', _pat_nome(x); END IF; END LOOP;
  UPDATE pat_inventario_itens q SET resultado = 'ausente', observacao = left(a.texto, 500), conferido_por = NULL, lido_em = now(), local_id = b.local_id, setor_id = b.setor_id, responsavel_id = b.responsavel_id, condicao = b.condicao
    FROM _pat_ausentes() a JOIN pat_bens b ON b.id = a.bem_id WHERE q.inventario_id = p_inv AND q.esperado AND q.resultado IS NULL AND a.bem_id = q.bem_id;
  SELECT count(*) INTO n FROM pat_inventario_itens WHERE inventario_id = p_inv AND esperado AND resultado IS NULL;
  IF n > 0 THEN RAISE EXCEPTION 'patrimonio: % sem conferir. Diga de cada um se não foi encontrado ou se não deu para conferir.', CASE n WHEN 1 THEN 'Ainda há 1 bem' ELSE 'Ainda há ' || n || ' bens' END; END IF;
  UPDATE pat_inventario_comissao SET assinou_em = NULL WHERE inventario_id = p_inv;
  UPDATE pat_inventarios SET enviado_em = now() WHERE id = p_inv;
  UPDATE pat_inventarios SET situacao = 'assinatura', hash = _pat_inv_hash(p_inv) WHERE id = p_inv;
  PERFORM _pat_inv_anotar(p_inv, 'mandou para assinatura');
  PERFORM _pat_inv_avisar(_pat_inv_comissao(p_inv), p_inv, 'Inventário ' || _pat_inv_cod(i.numero) || ' para assinar', i.titulo || ': a conferência terminou. Leia o resultado e assine com a sua senha.');
END $$;
CREATE OR REPLACE FUNCTION _pat_inv_concluir(p_inv uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i pat_inventarios; q pat_inventario_itens; b pat_bens; cod text; o int; v_rel text; n_nao int := 0; n_div int := 0; n_sem int;
BEGIN
  SELECT * INTO i FROM pat_inventarios WHERE id = p_inv; cod := _pat_inv_cod(i.numero);
  FOR q IN SELECT * FROM pat_inventario_itens WHERE inventario_id = p_inv AND resultado IN ('achado', 'nao_achado', 'sem_acesso') ORDER BY bem_id LOOP
    SELECT * INTO b FROM pat_bens WHERE id = q.bem_id FOR UPDATE;
    IF q.resultado = 'achado' THEN
      IF q.com_outra IS NOT NULL OR q.sem_etiqueta OR b.situacao IN ('anulado', 'baixado') OR (_pat_ocorrencia_de(b.id)).tipo IN ('furto', 'extravio') THEN n_div := n_div + 1; END IF;   -- lugar e estado se acertam sozinhos
      -- lugar e estado só mudam se o cadastro ainda diz o que dizia na hora da conferência: entrega ou devolução feita depois vale mais
      UPDATE pat_bens SET conferido_em = (q.lido_em AT TIME ZONE 'America/Rio_Branco')::date, local_id = CASE WHEN local_id IS NOT DISTINCT FROM q.local_id THEN q.achado_local ELSE local_id END, condicao = CASE WHEN condicao = q.condicao THEN q.achado_condicao ELSE condicao END, versao = versao + 1, atualizado_em = now()
       WHERE id = b.id AND situacao NOT IN ('anulado', 'baixado');
      INSERT INTO pat_eventos (bem_id, autor_id, texto, motivo) VALUES (b.id, q.conferido_por, 'conferiu no inventário ' || cod || ': em ' || _pat_local_nome(q.achado_local) || ', estado ' || CASE q.achado_condicao WHEN 'inservivel' THEN 'sem uso possível' ELSE q.achado_condicao END || coalesce(', com ' || q.com_outra, '') || CASE WHEN q.sem_etiqueta THEN ', sem etiqueta' ELSE '' END, q.observacao);
    ELSIF q.resultado = 'sem_acesso' THEN
      INSERT INTO pat_eventos (bem_id, autor_id, texto, motivo) VALUES (b.id, q.conferido_por, 'não conseguiu conferir no inventário ' || cod, q.observacao);
    ELSE
      n_nao := n_nao + 1;
      INSERT INTO pat_eventos (bem_id, autor_id, texto, motivo) VALUES (b.id, q.conferido_por, 'não encontrou no inventário ' || cod, q.observacao);
      CONTINUE WHEN b.situacao IN ('anulado', 'baixado') OR EXISTS (SELECT 1 FROM _pat_ausentes() a WHERE a.bem_id = b.id);
      v_rel := 'Não foi encontrado no inventário ' || cod || ' (' || i.titulo || ').' || coalesce(' ' || q.observacao, '');
      -- só há uma ocorrência aberta por bem: se já estava com defeito, é ela que passa a ser de extravio, com o relato antigo guardado
      UPDATE pat_ocorrencias SET tipo = 'extravio', inventario_id = p_inv, relato = left(relato || E'\n\nEm ' || to_char(_pat_hoje(), 'DD/MM/YYYY') || ', inventário: ' || v_rel, 8000) WHERE bem_id = b.id AND situacao = 'aberta' RETURNING numero INTO o;
      IF FOUND THEN INSERT INTO pat_eventos (bem_id, texto) VALUES (b.id, 'passou a ocorrência ' || _pat_ocorrencia_cod(o) || ' para extravio pelo inventário ' || cod);
      ELSE
        INSERT INTO pat_ocorrencias (id, bem_id, tipo, ocorrido_em, relato, responsavel_id, inventario_id) VALUES (gen_random_uuid(), b.id, 'extravio', _pat_hoje(), v_rel, b.responsavel_id, p_inv) RETURNING numero INTO o;
        INSERT INTO pat_eventos (bem_id, texto) VALUES (b.id, 'abriu a ocorrência ' || _pat_ocorrencia_cod(o) || ' pelo inventário ' || cod);
      END IF;
      PERFORM _pat_avisar(ARRAY[b.responsavel_id], 'patrimonio_resposta', 'Não foi encontrado: ' || b.descricao || ' (' || b.codigo || ')', 'A comissão do inventário ' || cod || ' não achou este bem, que está no seu nome. Se está com você, avise o gestor do patrimônio.', b.id);
    END IF;
  END LOOP;
  UPDATE pat_inventarios SET situacao = 'concluido', concluido_em = now() WHERE id = p_inv;
  SELECT count(*) INTO n_sem FROM pat_inventario_achados WHERE inventario_id = p_inv AND retirado_em IS NULL AND bem_id IS NULL AND fora IS NULL;
  PERFORM _pat_inv_avisar(_pat_gestores() || i.aberto_por, p_inv, 'Inventário ' || cod || ' concluído', i.titulo || ': ' || CASE WHEN n_nao + n_div + n_sem = 0 THEN 'tudo conferido, nada para regularizar.' ELSE 'para regularizar, ' || concat_ws(', ', CASE WHEN n_nao > 0 THEN n_nao || CASE n_nao WHEN 1 THEN ' não encontrado' ELSE ' não encontrados' END END,
    CASE WHEN n_sem > 0 THEN n_sem || ' sem ficha' END, CASE WHEN n_div > 0 THEN n_div || ' com outra pendência' END) || '.' END);
END $$;
CREATE OR REPLACE FUNCTION pat_inventario_assinar(p_inv uuid, p_hash text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); i pat_inventarios := _pat_inv_exigir(p_inv, e, 'comissao', '{assinatura}');
BEGIN
  IF EXISTS (SELECT 1 FROM pat_inventario_comissao WHERE inventario_id = p_inv AND pessoa_id = e.eu AND assinou_em IS NOT NULL) THEN RETURN false; END IF;
  IF p_hash IS DISTINCT FROM i.hash OR i.hash IS DISTINCT FROM _pat_inv_hash(p_inv) THEN RAISE EXCEPTION 'patrimonio: O resultado mudou depois que você abriu. Confira de novo antes de assinar.'; END IF;
  PERFORM _pat_senha();
  UPDATE pat_inventario_comissao SET assinou_em = now() WHERE inventario_id = p_inv AND pessoa_id = e.eu;
  PERFORM _pat_inv_anotar(p_inv, 'assinou com a senha');
  IF EXISTS (SELECT 1 FROM pat_inventario_comissao WHERE inventario_id = p_inv AND assinou_em IS NULL) THEN RETURN false; END IF;
  PERFORM _pat_inv_concluir(p_inv);
  RETURN true;
END $$;
CREATE OR REPLACE FUNCTION pat_inventario_reabrir(p_inv uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(); i pat_inventarios := _pat_inv_exigir(p_inv, e, 'conduz', '{assinatura}');
BEGIN
  IF length(coalesce(_pat_txt(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'patrimonio: Diga por que está reabrindo.'; END IF;
  UPDATE pat_inventario_comissao SET assinou_em = NULL WHERE inventario_id = p_inv;
  UPDATE pat_inventario_itens SET resultado = NULL, observacao = NULL, lido_em = NULL WHERE inventario_id = p_inv AND resultado = 'ausente';
  UPDATE pat_inventarios SET situacao = 'aberto', hash = NULL, enviado_em = NULL WHERE id = p_inv;
  PERFORM _pat_inv_anotar(p_inv, 'reabriu a conferência; as assinaturas perderam o valor', p_motivo);
  PERFORM _pat_inv_avisar(_pat_inv_comissao(p_inv), p_inv, 'Inventário ' || _pat_inv_cod(i.numero) || ' reaberto', _pat_nome(e.eu) || ': ' || _pat_txt(p_motivo) || '. Quem já assinou assina de novo no fim.');
END $$;
CREATE OR REPLACE FUNCTION pat_inventario_cancelar(p_inv uuid, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); i pat_inventarios := _pat_inv_exigir(p_inv, e, 'gestor', '{aberto,assinatura}');
BEGIN
  IF length(coalesce(_pat_txt(p_motivo), '')) < 5 THEN RAISE EXCEPTION 'patrimonio: Diga por que está cancelando.'; END IF;
  UPDATE pat_inventarios SET situacao = 'cancelado' WHERE id = p_inv;
  PERFORM _pat_inv_anotar(p_inv, 'cancelou o inventário', p_motivo);
  PERFORM _pat_inv_avisar(_pat_inv_comissao(p_inv), p_inv, 'Inventário ' || _pat_inv_cod(i.numero) || ' cancelado', _pat_nome(e.eu) || ': ' || _pat_txt(p_motivo));
END $$;
-- Achado sem ficha que já tinha ficha (p_codigo) ou não é patrimônio (p_fora). Cadastrar pela tela liga sozinho (pat_entrada, linha.achado).
CREATE OR REPLACE FUNCTION pat_inventario_achado_resolver(p_achado uuid, p_codigo text, p_fora text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pat_escopo := _pat_eu(true); a pat_inventario_achados; b pat_bens;
BEGIN
  SELECT * INTO a FROM pat_inventario_achados WHERE id = p_achado AND retirado_em IS NULL FOR UPDATE;
  IF NOT FOUND OR a.bem_id IS NOT NULL OR a.fora IS NOT NULL THEN RAISE EXCEPTION 'patrimonio: Este achado já foi resolvido.'; END IF;
  IF nullif(p_codigo, '') IS NOT NULL THEN
    SELECT * INTO b FROM pat_bens WHERE codigo = p_codigo;
    IF NOT FOUND THEN RAISE EXCEPTION 'patrimonio: Não há bem com o número %.', p_codigo; END IF;
    b := _pat_exigir(b.id, e);
    UPDATE pat_inventario_achados SET bem_id = b.id WHERE id = a.id;
    PERFORM _pat_evento(b.id, 'reconheceu como este bem o que a comissão achou sem etiqueta em ' || _pat_local_nome(a.local_id), a.descricao);
  ELSE
    IF length(coalesce(_pat_txt(p_fora), '')) < 5 THEN RAISE EXCEPTION 'patrimonio: Diga por que não é patrimônio.'; END IF;
    UPDATE pat_inventario_achados SET fora = left(_pat_txt(p_fora), 300) WHERE id = a.id;
  END IF;
END $$;

-- ── As funções de antes que passam a saber do inventário ────
CREATE OR REPLACE FUNCTION pg_temp.trocar(f regprocedure, de text, para text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE d text := pg_get_functiondef(f); n int;
BEGIN
  IF position(para IN d) > 0 THEN RETURN; END IF;
  n := (length(d) - length(replace(d, de, ''))) / length(de);
  IF n <> 1 THEN RAISE EXCEPTION '473: % não é a que esta migration conhece (trecho achado % vezes)', f, n; END IF;
  EXECUTE replace(d, de, para);
END $$;
SELECT pg_temp.trocar('_pat_linha(pat_bens, text)', $a$'pedido', b.pedido,$a$, $a$'conferido_em', b.conferido_em, 'pedido', b.pedido,$a$);
SELECT pg_temp.trocar('_pat_ocorrencia_json(pat_ocorrencias, boolean)', $a$CASE WHEN o.registrado_por IS NULL THEN 'Aplicativo do Biomonitor'$a$, $a$CASE WHEN o.inventario_id IS NOT NULL AND o.registrado_por IS NULL THEN 'Inventário ' || (SELECT _pat_inv_cod(numero) FROM pat_inventarios WHERE id = o.inventario_id) WHEN o.registrado_por IS NULL THEN 'Aplicativo do Biomonitor'$a$);
SELECT pg_temp.trocar('pat_dados()', $a$    'oficinas', CASE$a$, $a$    'inventarios', CASE WHEN e.geral THEN (SELECT coalesce(jsonb_agg(_pat_inv_resumo(i, e) ORDER BY i.numero DESC), '[]') FROM pat_inventarios i) ELSE '[]' END,
    'setores', CASE WHEN e.gere THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'sigla', s.sigla, 'nome', s.nome) ORDER BY s.sigla), '[]') FROM unidades_organizacionais s WHERE EXISTS (SELECT 1 FROM pat_bens b WHERE b.setor_id = s.id AND b.situacao NOT IN ('anulado', 'baixado'))) ELSE '[]' END,
    'oficinas', CASE$a$);
SELECT pg_temp.trocar('pat_meus()', $a$    'baixas', (SELECT$a$, $a$    'inventarios', (SELECT coalesce(jsonb_agg(_pat_inv_resumo(i, e) ORDER BY i.prazo), '[]') FROM pat_inventarios i WHERE i.situacao IN ('aberto', 'assinatura') AND _pat_inv_membro(i.id, e.eu)),
    'baixas', (SELECT$a$);
SELECT pg_temp.trocar('pat_entrada(jsonb)', $a$    v_ids := '{}';$a$, $a$    v_ids := '{}'; IF nullif(l->>'achado', '') IS NOT NULL AND v_n <> 1 THEN RAISE EXCEPTION 'patrimonio: O bem achado no inventário é uma unidade só.'; END IF;$a$);
SELECT pg_temp.trocar('pat_entrada(jsonb)', $a$v_ids := v_ids || v_bem;$a$, $a$v_ids := v_ids || v_bem;
      UPDATE pat_inventario_achados SET bem_id = v_bem WHERE id = nullif(l->>'achado', '')::uuid AND bem_id IS NULL AND retirado_em IS NULL;$a$);
SELECT pg_temp.trocar('sino_resumo(integer)', $a$'termo_id', m.meta->>'termo_id'$a$, $a$'termo_id', m.meta->>'termo_id', 'inventario_id', m.meta->>'inventario_id'$a$);
-- Arquivos: quem confere vê a foto dos bens da lista e a dos achados, e só manda foto para a pasta do inventário aberto
SELECT pg_temp.trocar('pat_arquivo_pode(text, text)', $a$AND _pat_avisa(b, e)); END IF;$a$, $a$AND _pat_avisa(b, e)) OR EXISTS (SELECT 1 FROM pat_inventarios i WHERE i.id = split_part(p_caminho, '/', 1)::uuid AND i.situacao = 'aberto' AND _pat_inv_membro(i.id, e.eu)); END IF;
  IF EXISTS (SELECT 1 FROM pat_inventario_achados a WHERE a.foto = p_caminho AND (e.geral OR _pat_inv_membro(a.inventario_id, e.eu)))
    OR EXISTS (SELECT 1 FROM pat_arquivos a JOIN pat_inventario_itens q ON q.bem_id = a.bem_id JOIN pat_inventarios i ON i.id = q.inventario_id WHERE a.caminho = p_caminho AND a.ativo AND a.tipo <> 'documento' AND i.situacao IN ('aberto', 'assinatura') AND _pat_inv_membro(i.id, e.eu)) THEN RETURN true; END IF;$a$);
-- Lembretes: prazo da conferência e assinatura que falta
SELECT pg_temp.trocar('pat_lembretes()', $a$  RETURN n;$a$, $a$  FOR r IN SELECT i.*, (SELECT count(*) FROM pat_inventario_itens q WHERE q.inventario_id = i.id AND q.esperado AND q.resultado IS NULL) AS faltam FROM pat_inventarios i WHERE i.situacao = 'aberto' AND (i.prazo IN (h, h + 3) OR (i.prazo < h AND (h - i.prazo) % 7 = 1)) LOOP
    PERFORM _pat_inv_avisar(_pat_inv_comissao(r.id), r.id, 'Inventário ' || _pat_inv_cod(r.numero) || CASE WHEN r.prazo < h THEN ': prazo vencido' WHEN r.prazo = h THEN ': termina hoje' ELSE ': termina em 3 dias' END, r.titulo || ': ' || CASE r.faltam WHEN 0 THEN 'tudo conferido. Falta mandar para assinatura.' WHEN 1 THEN 'falta 1 bem.' ELSE 'faltam ' || r.faltam || ' bens.' END);
    n := n + 1;
  END LOOP;
  FOR r IN SELECT * FROM pat_inventarios WHERE situacao = 'assinatura' AND h - (enviado_em AT TIME ZONE 'America/Rio_Branco')::date IN (3, 7, 14, 30) LOOP
    PERFORM _pat_inv_avisar(ARRAY(SELECT pessoa_id FROM pat_inventario_comissao WHERE inventario_id = r.id AND assinou_em IS NULL), r.id, 'Falta a sua assinatura: inventário ' || _pat_inv_cod(r.numero), r.titulo || ': leia o resultado e assine com a sua senha.');
    n := n + 1;
  END LOOP;
  RETURN n;$a$);

-- ── Quem executa o quê (mesma regra da 463) ─────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pat\_%' OR proname LIKE 'pat\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pat\_%' AND proname <> 'pat_lembretes' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;

-- ── LGPD ────────────────────────────────────────────────────
UPDATE lgpd_tratamentos SET tabelas = tabelas || ARRAY['pat_inventarios', 'pat_inventario_comissao', 'pat_inventario_itens', 'pat_inventario_achados'],
  categorias_dados = categorias_dados || ARRAY['inventário: quem estava na comissão, quem conferiu cada bem e quando, e com quem o bem foi achado'],
  observacoes = observacoes || ' Migration 473: a comissão do inventário lê, enquanto ele está aberto, o nome de quem responde por cada bem da lista, sem valor. A posição do celular não é lida nem gravada.'
WHERE codigo = 'TRAT-031' AND NOT 'pat_inventarios' = ANY (tabelas);
