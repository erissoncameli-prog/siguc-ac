-- 400: fluxo da pesquisa pela IN SEMAPI nº 1/2021 (Fases 1 e 2 de docs/pesquisa/plano.md).
-- Toda regra mora aqui; a tela só repete rótulo e prazo. Escrita só pelas funções pesq_*; nada se apaga.

-- ── 1. Prazos e lista de documentos: dado, não código ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS pesquisa_prazos_regras (
  chave text PRIMARY KEY, dias int NOT NULL CHECK (dias BETWEEN 1 AND 365), uteis boolean NOT NULL DEFAULT false,
  base text NOT NULL, conferido boolean NOT NULL DEFAULT false);
COMMENT ON COLUMN pesquisa_prazos_regras.conferido IS 'true só depois de comparar com o texto do DOE nº 13.117';
INSERT INTO pesquisa_prazos_regras (chave, dias, uteis, base) VALUES
  ('antecedencia_pedido', 60, false, 'art. 7º'), ('analise', 30, false, 'art. 7º, § 1º'),
  ('entrega_complemento', 15, false, 'prazo de trabalho; a norma não fixa'), ('analise_complemento', 15, false, 'art. 7º, § 3º'),
  ('manifestacao', 15, false, 'art. 7º, § 4º'), ('parecer_definitivo', 15, false, 'art. 7º, § 5º'),
  ('entrega_termos', 30, false, 'prazo de trabalho; a norma não fixa'), ('aviso_campo', 5, true, 'art. 14'),
  ('relatorio_coleta', 30, false, 'art. 17, § 1º'), ('relatorio_final', 60, false, 'Anexo 2, item 2')
ON CONFLICT (chave) DO NOTHING;

CREATE TABLE IF NOT EXISTS pesquisa_doc_tipos (
  tipo tipo_documento_pesquisa PRIMARY KEY, nome text NOT NULL, base text, quando text NOT NULL
    CHECK (quando IN ('sempre','coleta','humanos','animais','imagem','area_particular','termos','relatorios','avulso')),
  nivel text NOT NULL CHECK (nivel IN ('interno','pessoal')), multiplo boolean NOT NULL DEFAULT false, ordem int NOT NULL, ajuda text);
INSERT INTO pesquisa_doc_tipos (tipo, nome, base, quando, nivel, multiplo, ordem, ajuda) VALUES
  ('oficio', 'Ofício', 'art. 6º', 'sempre', 'interno', false, 10, 'Pede a anuência e diz se precisa de apoio da SEMA.'),
  ('formulario', 'Formulário de solicitação', 'art. 6º e Anexo 1', 'sempre', 'pessoal', true, 20, 'Um por participante. Pode juntar todos num só PDF.'),
  ('proposta', 'Projeto de pesquisa', 'art. 6º', 'sempre', 'interno', false, 30, NULL),
  ('sisbio', 'Licença SISBIO', 'art. 6º', 'coleta', 'interno', false, 40, 'Com o nome de quem vai coletar.'),
  ('comite_etica', 'Comitê de ética (animais)', 'art. 6º', 'animais', 'interno', false, 50, NULL),
  ('conep', 'Comitê de ética (pessoas)', 'art. 6º', 'humanos', 'interno', false, 60, 'Parecer do CEP ou da CONEP.'),
  ('uso_imagem', 'Autorização de uso de imagem', 'art. 6º', 'imagem', 'pessoal', true, 70, NULL),
  ('autorizacao_morador', 'Consentimento do morador ou proprietário', 'arts. 6º e 21', 'area_particular', 'pessoal', true, 80, NULL),
  ('termo_compromisso', 'Termo de Compromisso assinado', 'art. 11 e Anexo 2', 'termos', 'pessoal', true, 90, 'De toda a equipe e do responsável pela instituição.'),
  ('seguro_vida', 'Seguro de vida', 'art. 6º', 'avulso', 'pessoal', true, 100, 'Pedido quando a ida a campo é marcada.'),
  ('relatorio_coleta', 'Relatório de coleta', 'art. 17', 'relatorios', 'interno', true, 110, NULL),
  ('relatorio_parcial', 'Relatório parcial', 'Anexo 2', 'relatorios', 'interno', true, 120, NULL),
  ('relatorio_final', 'Relatório final', 'Anexo 2', 'relatorios', 'interno', true, 130, NULL),
  ('declaracao_colecao', 'Declaração da coleção científica', 'art. 18', 'relatorios', 'interno', true, 140, NULL),
  ('complementar', 'Documento complementar', 'art. 6º, § 1º', 'avulso', 'interno', true, 150, NULL),
  ('outro', 'Outro documento', NULL, 'avulso', 'interno', true, 160, NULL)
ON CONFLICT (tipo) DO NOTHING;

-- ── 2. Colunas e tabelas ───────────────────────────────────────────────────────────────────
ALTER TABLE pesquisas
  ADD COLUMN IF NOT EXISTS envolve_animais boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS usa_imagem boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS area_particular boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS exploracao_comercial boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS prazo_etapa date,
  ADD COLUMN IF NOT EXISTS etapa_desde timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS parecerista_uc_id uuid REFERENCES usuarios(id),
  ADD COLUMN IF NOT EXISTS parecerista_bio_id uuid REFERENCES usuarios(id),
  ADD COLUMN IF NOT EXISTS rodada int NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS manifestacao_texto text,
  ADD COLUMN IF NOT EXISTS manifestacao_em timestamptz,
  ADD COLUMN IF NOT EXISTS validade_autorizada date,
  ADD COLUMN IF NOT EXISTS resultado text CHECK (resultado IN ('autorizada','negada','desistencia','sem_resposta','cancelada','concluida','teste')),
  ADD COLUMN IF NOT EXISTS suspensa_em timestamptz,
  ADD COLUMN IF NOT EXISTS suspensa_motivo text,
  ADD COLUMN IF NOT EXISTS sei_processo text CHECK (sei_processo IS NULL OR sei_processo ~ '^[0-9][0-9./-]{6,28}/[0-9]{4}-[0-9]{2}$'),
  ADD COLUMN IF NOT EXISTS sei_documento text CHECK (sei_documento IS NULL OR sei_documento ~ '^[0-9]{5,12}$');

ALTER TABLE pesquisa_documentos
  ADD COLUMN IF NOT EXISTS versao int NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS situacao text NOT NULL DEFAULT 'enviado' CHECK (situacao IN ('enviado','aceito','recusado','substituido')),
  ADD COLUMN IF NOT EXISTS motivo text,
  ADD COLUMN IF NOT EXISTS avaliado_por uuid REFERENCES usuarios(id),
  ADD COLUMN IF NOT EXISTS avaliado_em timestamptz,
  ADD COLUMN IF NOT EXISTS sha256 text CHECK (sha256 IS NULL OR sha256 ~ '^[0-9a-f]{64}$'),
  ADD COLUMN IF NOT EXISTS validade date,
  ADD COLUMN IF NOT EXISTS substitui_id uuid REFERENCES pesquisa_documentos(id),
  ADD COLUMN IF NOT EXISTS enviado_por_id uuid,
  ADD COLUMN IF NOT EXISTS sei_documento text CHECK (sei_documento IS NULL OR sei_documento ~ '^[0-9]{5,12}$');

ALTER TABLE pesquisa_relatorios ADD COLUMN IF NOT EXISTS documento_id uuid REFERENCES pesquisa_documentos(id);

CREATE TABLE IF NOT EXISTS pesquisa_pareceres (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pesquisa_id uuid NOT NULL REFERENCES pesquisas(id),
  setor text NOT NULL CHECK (setor IN ('uc','biodiversidade')), rodada int NOT NULL DEFAULT 1,
  conclusao text NOT NULL CHECK (conclusao IN ('favoravel','favoravel_condicoes','contrario')),
  criterios jsonb NOT NULL, texto text NOT NULL, condicionantes text,
  autor_id uuid NOT NULL REFERENCES usuarios(id), criado_em timestamptz NOT NULL DEFAULT now(), sha256 text NOT NULL,
  superado boolean NOT NULL DEFAULT false);
CREATE UNIQUE INDEX IF NOT EXISTS pesquisa_pareceres_um_por_setor ON pesquisa_pareceres (pesquisa_id, setor, rodada) WHERE NOT superado;

CREATE TABLE IF NOT EXISTS pesquisa_decisoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pesquisa_id uuid NOT NULL REFERENCES pesquisas(id), rodada int NOT NULL,
  autorizada boolean NOT NULL, texto text NOT NULL, condicionantes text, validade date,
  autor_id uuid NOT NULL REFERENCES usuarios(id), criado_em timestamptz NOT NULL DEFAULT now(), sha256 text NOT NULL,
  UNIQUE (pesquisa_id, rodada));

CREATE TABLE IF NOT EXISTS pesquisa_senha_tentativas (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, usuario_id uuid NOT NULL, ok boolean NOT NULL, criado_em timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE INDEX IF NOT EXISTS pesquisa_senha_tentativas_idx ON pesquisa_senha_tentativas (usuario_id, criado_em);

ALTER TABLE pesquisa_prazos_regras ENABLE ROW LEVEL SECURITY;
ALTER TABLE pesquisa_doc_tipos ENABLE ROW LEVEL SECURITY;
ALTER TABLE pesquisa_pareceres ENABLE ROW LEVEL SECURITY;
ALTER TABLE pesquisa_decisoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE pesquisa_senha_tentativas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pesquisa_prazos_regras, pesquisa_doc_tipos, pesquisa_pareceres, pesquisa_decisoes, pesquisa_senha_tentativas FROM anon, authenticated;
GRANT SELECT ON pesquisa_prazos_regras, pesquisa_doc_tipos TO authenticated;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'pesq_prazos_ler') THEN
    CREATE POLICY pesq_prazos_ler ON pesquisa_prazos_regras FOR SELECT TO authenticated USING (true);
    CREATE POLICY pesq_tipos_ler ON pesquisa_doc_tipos FOR SELECT TO authenticated USING (true);
  END IF;
END $$;

-- ── 3. Quem é quem. Pela UNIDADE do cargo: no cadastro todo chefe de departamento tem o nível chefe_deuc ───
CREATE OR REPLACE FUNCTION _pesq_titular(p_sigla text) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id FROM cargos_atuais c JOIN usuarios u ON u.id = c.responsavel_atual_id AND u.ativo
   WHERE c.unidade_sigla = p_sigla ORDER BY c.cargo_id LIMIT 1
$$;
CREATE OR REPLACE FUNCTION _pesq_no_setor(p_uid uuid, p_sigla text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE arvore AS (
    SELECT id FROM unidades_organizacionais WHERE sigla = p_sigla
    UNION ALL SELECT u.id FROM unidades_organizacionais u JOIN arvore a ON u.pai_id = a.id)
  SELECT p_uid IS NOT NULL AND EXISTS (SELECT 1 FROM usuario_unidades(p_uid) x WHERE x.unidade_org_id IN (SELECT id FROM arvore))
$$;
CREATE OR REPLACE FUNCTION _pesq_eh_dono(p_uid uuid, p_pesquisa uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM pesquisas p LEFT JOIN pesquisadores r ON r.id = p.pesquisador_conta_id
                  WHERE p.id = p_pesquisa AND p_uid IS NOT NULL AND (r.user_id = p_uid OR p.pesquisador_id = p_uid))
$$;
-- Quem dá o parecer de cada setor. O pesquisador nunca avalia o próprio pedido: cai para a chefia da DEUC.
CREATE OR REPLACE FUNCTION _pesq_parecerista(p_pesquisa uuid, p_setor text) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id FROM pesquisas p LEFT JOIN unidades_conservacao uc ON uc.id = p.uc_id
    CROSS JOIN LATERAL unnest(CASE p_setor WHEN 'uc' THEN ARRAY[p.parecerista_uc_id, uc.gestor_id, _pesq_titular('DEUC')]
                              ELSE ARRAY[p.parecerista_bio_id, _pesq_titular('DEBIO')] END) WITH ORDINALITY AS c(id, n)
    JOIN usuarios u ON u.id = c.id AND u.ativo
   WHERE p.id = p_pesquisa AND NOT _pesq_eh_dono(u.id, p.id) ORDER BY c.n LIMIT 1
$$;
CREATE OR REPLACE FUNCTION _pesq_papel(p_uid uuid, p_pesquisa uuid, p_papel text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM pesquisas p JOIN usuarios u ON u.id = p_uid AND u.ativo LEFT JOIN unidades_conservacao uc ON uc.id = p.uc_id
     WHERE p.id = p_pesquisa AND NOT _pesq_eh_dono(p_uid, p.id) AND CASE p_papel
       WHEN 'conferir' THEN u.perfil = 'super_admin' OR u.id IN (p.analista_id, uc.gestor_id) OR _pesq_no_setor(u.id, 'DEUC')
       WHEN 'parecer_uc' THEN u.id = _pesq_parecerista(p.id, 'uc')
       WHEN 'parecer_bio' THEN u.id = _pesq_parecerista(p.id, 'biodiversidade')
       WHEN 'decidir' THEN u.id = _pesq_titular('DIMA')
       WHEN 'designar_uc' THEN u.perfil = 'super_admin' OR u.id = _pesq_titular('DEUC')
       WHEN 'designar_bio' THEN u.perfil = 'super_admin' OR u.id = _pesq_titular('DEBIO')
       WHEN 'emitir' THEN u.perfil = 'super_admin' OR u.id = _pesq_titular('DEUC')
       WHEN 'suspender' THEN u.perfil = 'super_admin' OR u.id IN (_pesq_titular('DEUC'), _pesq_titular('DIMA'))
       ELSE false END)
$$;

-- pesquisa_pode continua a fonte única do acesso; ganha 'pessoal' e passa a olhar a unidade do cargo.
CREATE OR REPLACE FUNCTION pesquisa_pode(p_pesquisa uuid, p_acao text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM pesquisas p WHERE p.id = p_pesquisa AND CASE
    WHEN _pesq_eh_dono(auth.uid(), p.id) THEN p_acao IN ('ver','pessoal') OR (p_acao = 'enviar' AND p.etapa NOT IN ('encerrada','arquivada'))
    WHEN p_acao IN ('conferir','enviar') THEN _pesq_papel(auth.uid(), p.id, 'conferir')
    WHEN p_acao = 'pessoal' THEN _pesq_papel(auth.uid(), p.id, 'conferir') OR _pesq_papel(auth.uid(), p.id, 'parecer_uc')
      OR _pesq_papel(auth.uid(), p.id, 'parecer_bio') OR _pesq_papel(auth.uid(), p.id, 'decidir')
    WHEN p_acao = 'ver' THEN EXISTS (SELECT 1 FROM usuarios u WHERE u.id = auth.uid() AND u.ativo AND (
        u.perfil::text IN ('tecnico','gestor','super_admin','financeiro')
        OR u.id IN (p.analista_id, p.gestor_uc_id, p.triagem_responsavel, p.parecerista_uc_id, p.parecerista_bio_id)
        OR u.id IN (_pesq_titular('SECRETARIA'), _pesq_titular('DIMA')) OR _pesq_no_setor(u.id, 'DEUC') OR _pesq_no_setor(u.id, 'DEBIO')))
    ELSE false END)
$$;
CREATE OR REPLACE FUNCTION pesquisa_arquivo_pode(p_caminho text, p_acao text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN p_caminho ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$' THEN
    pesquisa_pode(split_part(p_caminho, '/', 1)::uuid, CASE WHEN p_acao = 'ver' AND EXISTS (
      SELECT 1 FROM pesquisa_documentos d JOIN pesquisa_doc_tipos t ON t.tipo = d.tipo
       WHERE d.storage_path = p_caminho AND t.nivel = 'pessoal') THEN 'pessoal' ELSE p_acao END) ELSE false END
$$;

-- ── 4. Peças internas ──────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION _pesq_prazo(p_chave text, p_de date DEFAULT current_date) RETURNS date LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE r pesquisa_prazos_regras%ROWTYPE; d date := p_de; n int := 0;
BEGIN
  SELECT * INTO STRICT r FROM pesquisa_prazos_regras WHERE chave = p_chave;
  IF NOT r.uteis THEN RETURN p_de + r.dias; END IF;
  WHILE n < r.dias LOOP d := d + 1; IF extract(isodow FROM d) < 6 THEN n := n + 1; END IF; END LOOP;
  RETURN d;
END $$;

CREATE OR REPLACE FUNCTION _pesq_texto(p_txt text, p_min int, p_o_que text) RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
BEGIN
  IF length(trim(coalesce(p_txt, ''))) < p_min THEN RAISE EXCEPTION 'pesquisa: escreva % (mínimo de % letras).', p_o_que, p_min; END IF;
  RETURN trim(p_txt);
END $$;

-- Senha conferida no banco. Devolve NULL quando certa e o texto do erro quando errada: erro com RAISE desfaria o registro.
CREATE OR REPLACE FUNCTION _pesq_senha(p_senha text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_hash text; v_ok boolean; n int;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('pesq_senha' || auth.uid()::text, 0));
  SELECT count(*) INTO n FROM pesquisa_senha_tentativas t WHERE t.usuario_id = auth.uid() AND NOT t.ok AND t.criado_em > now() - interval '30 minutes'
     AND t.criado_em > coalesce((SELECT max(criado_em) FROM pesquisa_senha_tentativas x WHERE x.usuario_id = auth.uid() AND x.ok), '-infinity');
  IF n >= 5 THEN RETURN 'Muitas senhas erradas. Tente de novo em 30 minutos.'; END IF;
  SELECT encrypted_password INTO v_hash FROM auth.users WHERE id = auth.uid();
  v_hash := regexp_replace(coalesce(v_hash, ''), '^\$2[by]\$', '$2a$');
  v_ok := v_hash <> '' AND coalesce(p_senha, '') <> '' AND crypt(p_senha, v_hash) = v_hash;
  INSERT INTO pesquisa_senha_tentativas (usuario_id, ok) VALUES (auth.uid(), v_ok);
  RETURN CASE WHEN v_ok THEN NULL ELSE 'Senha incorreta.' END;
END $$;

CREATE OR REPLACE FUNCTION _pesq_email(p_id uuid, p_evento text, p_assunto text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO pesquisa_emails (pesquisa_id, evento, destinatario, assunto)
  SELECT p.id, p_evento, p.pesquisador_email, '[SIGUC] ' || coalesce(p.numero_processo, 'Pesquisa') || ' — ' || p_assunto
    FROM pesquisas p WHERE p.id = p_id AND nullif(trim(p.pesquisador_email), '') IS NOT NULL
$$;

-- Um aviso por pessoa e por assunto (ref). Os da etapa anterior são resolvidos quando a vez muda.
CREATE OR REPLACE FUNCTION _pesq_avisar(p_id uuid, p_uid uuid, p_subtipo text, p_titulo text, p_ref text, p_prazo date DEFAULT NULL) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO notificacoes (tipo, titulo, mensagem, destinatario_id, remetente_id, uc_id, sla_prazo, meta)
  SELECT 'sistema', p_titulo, coalesce(p.numero_processo, 'Pesquisa') || ': ' || left(p.titulo, 160)
           || coalesce('. Prazo: ' || to_char(p_prazo, 'DD/MM/YYYY'), ''), u.id, (SELECT id FROM usuarios WHERE id = auth.uid()), p.uc_id, p_prazo,
         jsonb_build_object('modulo', 'pesquisa', 'subtipo', p_subtipo, 'pesquisa_id', p.id, 'ref', p_ref)
    FROM pesquisas p JOIN usuarios u ON u.id = p_uid AND u.ativo
   WHERE p.id = p_id AND NOT EXISTS (SELECT 1 FROM notificacoes n WHERE n.destinatario_id = p_uid AND n.meta->>'ref' = p_ref
                                       AND n.meta->>'pesquisa_id' = p_id::text)
$$;

-- De quem é a vez AGORA na SEMA (vazio = a vez é do pesquisador ou não há o que fazer).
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
  ) x WHERE p.id = p_id AND x.uid IS NOT NULL AND NOT _pesq_eh_dono(x.uid, p.id)
$$;

CREATE OR REPLACE FUNCTION _pesq_passar_vez(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p pesquisas%ROWTYPE; r record; v_ref text;
BEGIN
  SELECT * INTO p FROM pesquisas WHERE id = p_id;
  UPDATE notificacoes n SET status = 'resolvida', resolvido_em = now()
   WHERE n.meta->>'pesquisa_id' = p_id::text AND n.meta->>'subtipo' = 'pesquisa_vez' AND n.status <> 'resolvida'
     AND NOT EXISTS (SELECT 1 FROM _pesq_vez(p_id) v WHERE v.usuario_id = n.destinatario_id AND n.titulo = v.tarefa);
  FOR r IN SELECT * FROM _pesq_vez(p_id) LOOP
    v_ref := 'vez:' || p.etapa || ':' || to_char(p.etapa_desde, 'YYYYMMDDHH24MISS') || ':' || p.rodada || ':' || coalesce(p.prazo_etapa::text, '') || ':' || r.tarefa;
    PERFORM _pesq_avisar(p_id, r.usuario_id, 'pesquisa_vez', r.tarefa, v_ref, p.prazo_etapa);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION _pesq_mudar(p_id uuid, p_etapa etapa_pesquisa, p_texto text, p_prazo date) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_antes etapa_pesquisa;
BEGIN
  SELECT etapa INTO v_antes FROM pesquisas WHERE id = p_id FOR UPDATE;
  UPDATE pesquisas SET etapa = p_etapa, prazo_etapa = p_prazo,
    etapa_desde = CASE WHEN v_antes IS DISTINCT FROM p_etapa THEN clock_timestamp() ELSE etapa_desde END WHERE id = p_id;
  INSERT INTO pesquisa_historico (pesquisa_id, etapa_anterior, etapa_nova, usuario_id, observacao)
  VALUES (p_id, v_antes, p_etapa, (SELECT id FROM usuarios WHERE id = auth.uid()), p_texto);
  PERFORM _pesq_passar_vez(p_id);
END $$;

-- Carrega travando e confere papel e etapa. Quem não vê a pesquisa recebe a mesma resposta de "não existe".
CREATE OR REPLACE FUNCTION _pesq_abrir(p_id uuid, p_papel text, p_etapas text[]) RETURNS pesquisas LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p pesquisas%ROWTYPE;
BEGIN
  SELECT * INTO p FROM pesquisas WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR NOT coalesce(pesquisa_pode(p_id, 'ver'), false) THEN RAISE EXCEPTION 'pesquisa: não encontrada.'; END IF;
  IF p_papel = 'pesquisador' THEN
    -- pedido lançado pela SEMA, sem conta no portal: quem confere responde pelo pesquisador
    IF NOT (_pesq_eh_dono(auth.uid(), p_id) OR (p.pesquisador_conta_id IS NULL AND p.pesquisador_id IS NULL AND coalesce(_pesq_papel(auth.uid(), p_id, 'conferir'), false))) THEN RAISE EXCEPTION 'pesquisa: só o pesquisador responsável faz isso.'; END IF;
  ELSIF NOT coalesce(_pesq_papel(auth.uid(), p_id, p_papel), false) THEN RAISE EXCEPTION 'pesquisa: esta ação não é sua neste pedido.'; END IF;
  IF NOT p.etapa::text = ANY (p_etapas) THEN RAISE EXCEPTION 'pesquisa: o pedido já mudou de etapa. Atualize a tela.'; END IF;
  RETURN p;
END $$;

-- Documentos exigidos neste pedido e em que pé estão.
CREATE OR REPLACE FUNCTION _pesq_exigidos(p_id uuid, p_momento text DEFAULT 'pedido') RETURNS TABLE(tipo tipo_documento_pesquisa, nome text, situacao text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.tipo, t.nome, CASE
      WHEN count(d.id) = 0 THEN 'falta' WHEN bool_or(d.situacao = 'recusado') THEN 'recusado'
      WHEN bool_or(d.situacao = 'enviado') THEN 'enviado' ELSE 'aceito' END
    FROM pesquisas p JOIN pesquisa_doc_tipos t ON CASE p_momento WHEN 'termos' THEN t.quando = 'termos' ELSE
         t.quando = 'sempre' OR (t.quando = 'coleta' AND p.coleta_biologica) OR (t.quando = 'humanos' AND p.pesquisa_humanos)
         OR (t.quando = 'animais' AND p.envolve_animais) OR (t.quando = 'imagem' AND p.usa_imagem) OR (t.quando = 'area_particular' AND p.area_particular) END
    LEFT JOIN pesquisa_documentos d ON d.pesquisa_id = p.id AND d.tipo = t.tipo AND d.situacao <> 'substituido'
   WHERE p.id = p_id GROUP BY t.tipo, t.nome, t.ordem ORDER BY t.ordem
$$;

-- ── 14. Só as pesq_* são chamáveis; peças com "_" nunca ────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_pesq\_%' OR proname LIKE 'pesq\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'pesq\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
