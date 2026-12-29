-- 451 — Lista de presença das reuniões, por QR Code, como no DIMA (29/12/2026, pedido do dono).
--
-- Toda reunião do Painel de Tarefas (450) ganha UMA lista. Abre 15 minutos antes, fecha 2 horas depois do término; quem organiza
--   pode reabrir por 2 horas ou encerrar. A pessoa assina de três jeitos: pelo QR projetado (pages/presenca.html, sem conta), pelo
--   botão da própria reunião (com conta), ou quem organiza escreve o nome de quem está sem celular.
-- MÍNIMO DE DADOS: nome e de onde a pessoa é. Telefone ou e-mail, só se ela quiser. Duas partes começam DESLIGADAS e quem organiza
--   liga antes da primeira assinatura:
--   · perfil (sexo, cor ou raça, idade): guardado SEM ligação com a assinatura e sem hora, e só aparece em totais, com 5 respostas ou mais;
--   · uso de imagem: cada um autoriza ou não, com a versão do termo que leu, e pode retirar depois.
-- Tudo por função: as tabelas não têm policy nem GRANT. O visitante só executa presenca_publica e presenca_publica_assinar.

-- ── Tabelas ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS presenca_termos (
  versao    integer PRIMARY KEY,
  texto     text NOT NULL CHECK (length(texto) >= 200),
  criado_em timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE presenca_termos IS 'Termo de uso de imagem. Vale a maior versão. Mudar o texto = versão nova, por migration: a assinatura guarda a versão que a pessoa leu.';
INSERT INTO presenca_termos (versao, texto) VALUES (1,
'Autorizo a Secretaria de Estado do Meio Ambiente do Acre (SEMA) a usar, sem pagamento, fotos e vídeos desta reunião em que eu apareço.

Para quê: relatórios e prestação de contas da Secretaria, e divulgação do trabalho no site, nas redes sociais e em materiais da SEMA.

O que não será feito: venda, propaganda comercial ou de partido, nem uso que prejudique a minha honra ou a minha imagem.

Se eu não autorizar, a minha presença é registrada do mesmo jeito.

Posso mudar de ideia quando quiser, sem custo, avisando quem organizou a reunião ou a SEMA. A mudança vale dali em diante.

Meus dados são tratados conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018, art. 7º, I).') ON CONFLICT (versao) DO NOTHING;

CREATE TABLE IF NOT EXISTS presenca_listas (
  tarefa_id     uuid PRIMARY KEY REFERENCES tarefas(id),
  token         text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text, '-', ''),
  perfil        boolean NOT NULL DEFAULT false,
  imagem        boolean NOT NULL DEFAULT false,
  reaberta_ate  timestamptz,
  encerrada_em  timestamptz
);

CREATE TABLE IF NOT EXISTS presenca_assinaturas (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tarefa_id    uuid NOT NULL REFERENCES presenca_listas(tarefa_id),
  usuario_id   uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  nome         text NOT NULL CHECK (length(nome) BETWEEN 5 AND 120),
  chave        text NOT NULL,                 -- o nome sem acento e sem maiúscula: a mesma pessoa não assina duas vezes
  de_onde      text NOT NULL CHECK (length(de_onde) BETWEEN 2 AND 120),
  contato      text CHECK (length(contato) <= 120),
  origem       text NOT NULL CHECK (origem IN ('qr', 'painel', 'manual')),
  incluida_por uuid REFERENCES usuarios(id) ON DELETE SET NULL,
  imagem       boolean,                       -- vazio = não foi perguntado
  termo_versao integer REFERENCES presenca_termos(versao),
  imagem_retirada_em timestamptz,
  assinada_em  timestamptz NOT NULL DEFAULT clock_timestamp(),
  ativo        boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_presenca_chave ON presenca_assinaturas (tarefa_id, chave) WHERE ativo;
CREATE UNIQUE INDEX IF NOT EXISTS uq_presenca_usuario ON presenca_assinaturas (tarefa_id, usuario_id) WHERE ativo AND usuario_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS presenca_perfis (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tarefa_id uuid NOT NULL REFERENCES presenca_listas(tarefa_id),
  sexo      text NOT NULL CHECK (sexo IN ('mulher', 'homem', 'outro', 'nao_disse')),
  raca      text NOT NULL CHECK (raca IN ('branca', 'preta', 'parda', 'amarela', 'indigena', 'nao_disse')),
  idade     text NOT NULL CHECK (idade IN ('ate_17', '18_29', '30_44', '45_59', '60_mais', 'nao_disse'))
);
COMMENT ON TABLE presenca_perfis IS 'Perfil de quem assinou, SEM nome, sem ligação com a assinatura e sem hora, de propósito. Não acrescentar coluna que identifique.';
CREATE INDEX IF NOT EXISTS idx_presenca_perfis ON presenca_perfis (tarefa_id);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['presenca_termos', 'presenca_listas', 'presenca_assinaturas', 'presenca_perfis'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
END $$;

-- Toda reunião nasce com a lista
CREATE OR REPLACE FUNCTION _presenca_criar() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO presenca_listas (tarefa_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER trg_presenca_criar AFTER INSERT ON tarefas FOR EACH ROW WHEN (NEW.tipo = 'reuniao') EXECUTE FUNCTION _presenca_criar();
INSERT INTO presenca_listas (tarefa_id) SELECT id FROM tarefas WHERE tipo = 'reuniao' ON CONFLICT DO NOTHING;

-- ── Peças internas ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION _presenca_chave(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT btrim(regexp_replace(translate(lower(p), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]+', ' ', 'g'))
$$;
CREATE OR REPLACE FUNCTION _presenca_fecha(l presenca_listas, t tarefas) RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT greatest(_tarefa_reuniao_fim(t.dados) + interval '2 hours', l.reaberta_ate)
$$;
-- aberta | antes | encerrada
CREATE OR REPLACE FUNCTION _presenca_estado(l presenca_listas, t tarefas) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN t.situacao = 'cancelada' OR l.encerrada_em IS NOT NULL THEN 'encerrada' WHEN coalesce(l.reaberta_ate > now(), false) THEN 'aberta'
    WHEN now() < _tarefa_reuniao_inicio(t.dados) - interval '15 minutes' THEN 'antes' WHEN now() > _presenca_fecha(l, t) THEN 'encerrada' ELSE 'aberta' END
$$;

-- Lê a reunião e a lista, com trava. p_gerir: só quem organiza ou a chefia do setor.
CREATE OR REPLACE FUNCTION _presenca_exigir(p_tarefa uuid, p_gerir boolean) RETURNS tarefas LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _tarefa_exigir(p_tarefa);
BEGIN
  IF t.tipo <> 'reuniao' THEN RAISE EXCEPTION 'tarefa: Só reunião tem lista de presença.'; END IF;
  IF p_gerir AND NOT _tarefa_edita(t, auth.uid()) THEN RAISE EXCEPTION 'tarefa: Quem cuida da lista é quem organiza a reunião ou a chefia do setor.' USING ERRCODE = '42501'; END IF;
  RETURN t;
END $$;

-- Grava uma assinatura. Quem está na lista de participantes é reconhecido pelo nome, para a conta de quem faltou sair certa.
CREATE OR REPLACE FUNCTION _presenca_gravar(t tarefas, p_usuario uuid, p jsonb, p_origem text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l presenca_listas; v_nome text := btrim(regexp_replace(coalesce(p->>'nome', ''), '\s+', ' ', 'g')); v_de text := btrim(regexp_replace(coalesce(p->>'de_onde', ''), '\s+', ' ', 'g'));
        v_contato text := nullif(btrim(coalesce(p->>'contato', '')), ''); v_usuario uuid := p_usuario; v_achados uuid[]; v_imagem boolean; v_termo integer;
BEGIN
  SELECT * INTO l FROM presenca_listas WHERE tarefa_id = t.id FOR UPDATE;
  IF p_usuario IS NOT NULL THEN
    v_nome := left(_tarefa_nome(p_usuario), 120);
    v_de := coalesce((SELECT string_agg(sigla, ', ' ORDER BY sigla) FROM unidades_organizacionais WHERE id = ANY (_tarefa_setores(p_usuario))), 'SEMA'); v_contato := NULL;
  END IF;
  IF length(v_nome) > 120 OR (p_usuario IS NULL AND v_nome !~ '^\S{2,}( \S+)+$') THEN RAISE EXCEPTION 'tarefa: Escreva o nome e o sobrenome.'; END IF;
  IF length(v_de) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'tarefa: Diga de onde a pessoa é: setor, instituição ou comunidade.'; END IF;
  IF length(v_contato) > 120 THEN RAISE EXCEPTION 'tarefa: O contato passa de 120 letras.'; END IF;
  IF v_usuario IS NULL THEN
    SELECT array_agg(x) INTO v_achados FROM unnest(t.criado_por || _tarefa_participantes(t.id)) x WHERE _presenca_chave(_tarefa_nome(x)) = _presenca_chave(v_nome);
    IF cardinality(v_achados) = 1 THEN v_usuario := v_achados[1]; END IF;
  END IF;
  -- a lista escrita por quem organiza não pergunta: essa pessoa não leu o termo
  IF p_origem <> 'manual' THEN
    IF l.imagem THEN
      IF coalesce(p->>'imagem', '') NOT IN ('true', 'false') THEN RAISE EXCEPTION 'tarefa: Diga se autoriza ou não o uso da sua imagem.'; END IF;
      SELECT max(versao) INTO v_termo FROM presenca_termos;
      IF p->>'termo' IS DISTINCT FROM v_termo::text THEN RAISE EXCEPTION 'tarefa: O termo de uso de imagem mudou. Abra a página de novo.'; END IF;
      v_imagem := (p->>'imagem')::boolean;
    END IF;
    IF l.perfil AND NOT (coalesce(p->>'sexo', '') IN ('mulher', 'homem', 'outro', 'nao_disse') AND coalesce(p->>'raca', '') IN ('branca', 'preta', 'parda', 'amarela', 'indigena', 'nao_disse')
        AND coalesce(p->>'idade', '') IN ('ate_17', '18_29', '30_44', '45_59', '60_mais', 'nao_disse')) THEN RAISE EXCEPTION 'tarefa: Responda sexo, cor ou raça e idade. Pode marcar "Prefiro não dizer".'; END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM presenca_assinaturas a WHERE a.tarefa_id = t.id AND a.ativo AND (a.usuario_id = v_usuario OR a.chave = _presenca_chave(v_nome))) THEN
    RAISE EXCEPTION 'tarefa: Já há uma presença com esse nome. Se é outra pessoa, escreva o nome completo.' USING HINT = 'ja_assinou';
  END IF;
  IF (SELECT count(*) FROM presenca_assinaturas WHERE tarefa_id = t.id) >= 1000 THEN RAISE EXCEPTION 'tarefa: A lista chegou a 1.000 nomes.'; END IF;
  INSERT INTO presenca_assinaturas (tarefa_id, usuario_id, nome, chave, de_onde, contato, origem, incluida_por, imagem, termo_versao)
  VALUES (t.id, v_usuario, v_nome, _presenca_chave(v_nome), v_de, v_contato, p_origem, CASE WHEN p_origem = 'manual' THEN auth.uid() END, v_imagem, v_termo);
  IF l.perfil AND p_origem <> 'manual' THEN INSERT INTO presenca_perfis (tarefa_id, sexo, raca, idade) VALUES (t.id, p->>'sexo', p->>'raca', p->>'idade'); END IF;
END $$;

-- Totais do perfil: só com 5 respostas ou mais
CREATE OR REPLACE FUNCTION _presenca_perfil(p_tarefa uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('n', count(*)) || CASE WHEN count(*) < 5 THEN '{}' ELSE jsonb_build_object(
      'sexo', (SELECT jsonb_object_agg(sexo, n) FROM (SELECT sexo, count(*) AS n FROM presenca_perfis WHERE tarefa_id = p_tarefa GROUP BY sexo) x),
      'raca', (SELECT jsonb_object_agg(raca, n) FROM (SELECT raca, count(*) AS n FROM presenca_perfis WHERE tarefa_id = p_tarefa GROUP BY raca) x),
      'idade', (SELECT jsonb_object_agg(idade, n) FROM (SELECT idade, count(*) AS n FROM presenca_perfis WHERE tarefa_id = p_tarefa GROUP BY idade) x)) END
    FROM presenca_perfis WHERE tarefa_id = p_tarefa
$$;

-- O que a ficha da reunião mostra. Nomes para quem vê a reunião; o contato, o QR e os totais do perfil, só para quem cuida da lista.
CREATE OR REPLACE FUNCTION _presenca_resumo(t tarefas, p uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('estado', _presenca_estado(l, t), 'abre', _tarefa_reuniao_inicio(t.dados) - interval '15 minutes', 'fecha', _presenca_fecha(l, t), 'perfil', l.perfil, 'imagem', l.imagem, 'gere', g.sim,
      'token', CASE WHEN g.sim THEN l.token END, 'termo', CASE WHEN l.imagem THEN (SELECT jsonb_build_object('versao', versao, 'texto', texto) FROM presenca_termos ORDER BY versao DESC LIMIT 1) END,
      'assinei', EXISTS (SELECT 1 FROM presenca_assinaturas a WHERE a.tarefa_id = t.id AND a.ativo AND a.usuario_id = p), 'posso', p = t.criado_por OR p = ANY (_tarefa_participantes(t.id)),
      'totais', CASE WHEN g.sim AND l.perfil THEN _presenca_perfil(t.id) END,
      'faltaram', (SELECT coalesce(jsonb_agg(_tarefa_nome(x) ORDER BY _tarefa_nome(x)), '[]') FROM unnest(t.criado_por || _tarefa_participantes(t.id)) x WHERE x IS NOT NULL AND NOT EXISTS (SELECT 1 FROM presenca_assinaturas a WHERE a.tarefa_id = t.id AND a.ativo AND a.usuario_id = x)),
      'lista', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'de_onde', a.de_onde, 'origem', a.origem, 'convidado', a.usuario_id IS NOT NULL AND (a.usuario_id = t.criado_por OR a.usuario_id = ANY (_tarefa_participantes(t.id))), 'assinada_em', a.assinada_em)
          || CASE WHEN g.sim THEN jsonb_build_object('contato', a.contato, 'imagem', CASE WHEN a.imagem_retirada_em IS NOT NULL THEN 'retirada' WHEN a.imagem THEN 'sim' WHEN NOT a.imagem THEN 'nao' END) ELSE '{}' END ORDER BY a.chave), '[]') FROM presenca_assinaturas a WHERE a.tarefa_id = t.id AND a.ativo))
    FROM presenca_listas l, LATERAL (SELECT _tarefa_edita(t, p) AS sim) g WHERE l.tarefa_id = t.id
$$;

-- ── A página do QR, sem conta ───────────────────────────────
CREATE OR REPLACE FUNCTION presenca_publica(p_token text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE l presenca_listas; t tarefas; v text;
BEGIN
  SELECT * INTO l FROM presenca_listas WHERE token = p_token;
  IF NOT FOUND THEN RETURN jsonb_build_object('estado', 'nao_achou'); END IF;
  SELECT * INTO t FROM tarefas WHERE id = l.tarefa_id;
  v := _presenca_estado(l, t);
  RETURN jsonb_build_object('estado', v, 'titulo', t.titulo, 'quando', _tarefa_reuniao_quando(t.dados), 'local', t.dados->>'local', 'abre', to_char((_tarefa_reuniao_inicio(t.dados) - interval '15 minutes') AT TIME ZONE 'America/Rio_Branco', 'HH24:MI'))
    || CASE WHEN v = 'aberta' THEN jsonb_build_object('perfil', l.perfil, 'imagem', l.imagem, 'termo', CASE WHEN l.imagem THEN (SELECT jsonb_build_object('versao', versao, 'texto', texto) FROM presenca_termos ORDER BY versao DESC LIMIT 1) END) ELSE '{}' END;
END $$;
CREATE OR REPLACE FUNCTION presenca_publica_assinar(p_token text, p_dados jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l presenca_listas; t tarefas;
BEGIN
  SELECT * INTO l FROM presenca_listas WHERE token = p_token;
  IF NOT FOUND THEN RAISE EXCEPTION 'tarefa: Lista não encontrada.' USING HINT = 'nao_achou'; END IF;
  SELECT * INTO t FROM tarefas WHERE id = l.tarefa_id;
  IF _presenca_estado(l, t) <> 'aberta' THEN RAISE EXCEPTION 'tarefa: A lista está fechada.' USING HINT = 'fechada'; END IF;
  PERFORM _presenca_gravar(t, NULL, coalesce(p_dados, '{}'), 'qr');
END $$;

-- ── A ficha da reunião ──────────────────────────────────────
CREATE OR REPLACE FUNCTION presenca_assinar(p_tarefa uuid, p_dados jsonb DEFAULT '{}') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _presenca_exigir(p_tarefa, false); l presenca_listas;
BEGIN
  SELECT * INTO l FROM presenca_listas WHERE tarefa_id = t.id;
  IF NOT (coalesce(t.criado_por = auth.uid(), false) OR auth.uid() = ANY (_tarefa_participantes(t.id))) THEN RAISE EXCEPTION 'tarefa: Você não está na lista desta reunião. Se participou, assine pelo QR Code.' USING ERRCODE = '42501'; END IF;
  IF _presenca_estado(l, t) <> 'aberta' THEN RAISE EXCEPTION 'tarefa: A lista está fechada.'; END IF;
  PERFORM _presenca_gravar(t, auth.uid(), coalesce(p_dados, '{}'), 'painel');
END $$;

-- p_acao: reabrir | encerrar
CREATE OR REPLACE FUNCTION presenca_lista(p_tarefa uuid, p_acao text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _presenca_exigir(p_tarefa, true); l presenca_listas; v text;
BEGIN
  SELECT * INTO l FROM presenca_listas WHERE tarefa_id = t.id;
  v := _presenca_estado(l, t);
  IF t.situacao = 'cancelada' THEN RAISE EXCEPTION 'tarefa: A reunião foi cancelada.'; END IF;
  IF p_acao = 'reabrir' AND v <> 'aberta' THEN
    UPDATE presenca_listas SET encerrada_em = NULL, reaberta_ate = now() + interval '2 hours' WHERE tarefa_id = t.id;
    PERFORM _tarefa_evento(t.id, 'abriu a lista de presença por 2 horas');
  ELSIF p_acao = 'encerrar' AND v = 'aberta' THEN
    UPDATE presenca_listas SET encerrada_em = now(), reaberta_ate = NULL WHERE tarefa_id = t.id;
    PERFORM _tarefa_evento(t.id, 'encerrou a lista de presença');
  ELSE RAISE EXCEPTION 'tarefa: A lista já mudou. Abra a reunião de novo.'; END IF;
END $$;

CREATE OR REPLACE FUNCTION presenca_perguntas(p_tarefa uuid, p_perfil boolean, p_imagem boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _presenca_exigir(p_tarefa, true);
BEGIN
  IF EXISTS (SELECT 1 FROM presenca_assinaturas WHERE tarefa_id = t.id) THEN RAISE EXCEPTION 'tarefa: Alguém já assinou. As perguntas não mudam mais.'; END IF;
  UPDATE presenca_listas SET perfil = coalesce(p_perfil, false), imagem = coalesce(p_imagem, false) WHERE tarefa_id = t.id;
END $$;

-- Quem está sem celular. Vale também depois, para passar a lista de papel a limpo.
CREATE OR REPLACE FUNCTION presenca_incluir(p_tarefa uuid, p_dados jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _presenca_exigir(p_tarefa, true);
BEGIN
  IF t.situacao = 'cancelada' THEN RAISE EXCEPTION 'tarefa: A reunião foi cancelada.'; END IF;
  IF now() < _tarefa_reuniao_inicio(t.dados) - interval '15 minutes' THEN RAISE EXCEPTION 'tarefa: A lista abre 15 minutos antes da reunião.'; END IF;
  PERFORM _presenca_gravar(t, NULL, coalesce(p_dados, '{}'), 'manual');
END $$;

-- p_acao: tirar (nome errado ou repetido) | imagem (a pessoa retirou a autorização)
CREATE OR REPLACE FUNCTION presenca_corrigir(p_assinatura uuid, p_acao text, p_motivo text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a presenca_assinaturas; t tarefas;
BEGIN
  SELECT * INTO a FROM presenca_assinaturas WHERE id = p_assinatura AND ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'tarefa: Assinatura não encontrada.'; END IF;
  t := _presenca_exigir(a.tarefa_id, true);
  IF length(btrim(coalesce(p_motivo, ''))) < 5 THEN RAISE EXCEPTION 'tarefa: Diga o motivo.'; END IF;
  IF p_acao = 'tirar' THEN
    UPDATE presenca_assinaturas SET ativo = false WHERE id = a.id;
    PERFORM _tarefa_evento(t.id, 'tirou "' || a.nome || '" da lista de presença', p_motivo);
  ELSIF p_acao = 'imagem' AND a.imagem AND a.imagem_retirada_em IS NULL THEN
    UPDATE presenca_assinaturas SET imagem_retirada_em = now() WHERE id = a.id;
    PERFORM _tarefa_evento(t.id, 'retirou a autorização de imagem de "' || a.nome || '"', p_motivo);
  ELSE RAISE EXCEPTION 'tarefa: Não há autorização para retirar.'; END IF;
END $$;

-- Para o QR projetado: quantos já assinaram
CREATE OR REPLACE FUNCTION presenca_contagem(p_tarefa uuid) RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas;
BEGIN
  SELECT * INTO t FROM tarefas WHERE id = p_tarefa;
  IF NOT FOUND OR NOT _tarefa_edita(t, _tarefa_eu()) THEN RETURN NULL; END IF;
  RETURN (SELECT count(*) FROM presenca_assinaturas WHERE tarefa_id = p_tarefa AND ativo);
END $$;

-- Confere quem pode e registra no histórico antes de devolver o que vai para o arquivo
CREATE OR REPLACE FUNCTION presenca_exportar(p_tarefa uuid, p_formato text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _presenca_exigir(p_tarefa, true);
BEGIN
  IF coalesce(p_formato, '') NOT IN ('pdf', 'xlsx') THEN RAISE EXCEPTION 'tarefa: Formato desconhecido.'; END IF;
  PERFORM _tarefa_evento(t.id, 'baixou a lista de presença em ' || CASE p_formato WHEN 'pdf' THEN 'PDF' ELSE 'Excel' END);
  RETURN tarefa_detalhe(t.id) || jsonb_build_object('exportado_por', _tarefa_nome(auth.uid()), 'exportado_em', now());
END $$;

-- A ficha da reunião leva a lista junto
DO $mudar$ DECLARE d text := pg_get_functiondef('public.tarefa_detalhe(uuid)'::regprocedure); a text := $a$'versao', t.versao,$a$; BEGIN
  IF d LIKE '%_presenca_resumo%' THEN RETURN; END IF;
  IF position(a IN d) = 0 THEN RAISE EXCEPTION '451: tarefa_detalhe não é a que esta migration conhece'; END IF;
  EXECUTE replace(d, a, a || $b$ 'presenca', CASE WHEN t.tipo = 'reuniao' THEN _presenca_resumo(t, v) END,$b$);
END $mudar$;

-- ── Quem executa o quê ──────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_presenca\_%' OR proname LIKE 'presenca\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE 'presenca\_%' LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION presenca_publica(text), presenca_publica_assinar(text, jsonb) TO anon;

-- ── LGPD ────────────────────────────────────────────────────
INSERT INTO lgpd_tratamentos (codigo, nome, modulo, tabelas, finalidade, base_legal, base_legal_detalhe, categorias_titulares, categorias_dados, origem, origem_detalhe,
  dado_sensivel, dado_de_menor, alto_risco, compartilhamento, transferencia_internacional, retencao_criterio, observacoes)
SELECT 'TRAT-029', 'Lista de presença das reuniões', 'nucleo', ARRAY['presenca_listas', 'presenca_assinaturas', 'presenca_perfis', 'presenca_termos'],
  'Registrar quem participou das reuniões da Secretaria e, quando preciso, o perfil do público em totais.', 'politica_publica',
  'Art. 7º, III, com o art. 23: registro dos atos da administração. Cor ou raça: art. 11, II, b, sem ligação com o nome. Uso de imagem: consentimento, art. 7º, I, que a pessoa pode retirar.',
  ARRAY['servidores e colaboradores da Secretaria', 'convidados e moradores que participam das reuniões'],
  ARRAY['nome e de onde a pessoa é', 'telefone ou e-mail, se a pessoa quiser', 'dia e hora da assinatura', 'autorização de uso de imagem, quando perguntada', 'sexo, cor ou raça e idade, quando perguntados, sem ligação com o nome'],
  'coleta_direta', 'A própria pessoa assina pelo QR Code ou na reunião; quem está sem celular é incluído por quem organiza.', true, true, false,
  'Uso interno: nomes para quem vê a reunião; contato e totais do perfil só para quem organiza e a chefia do setor. Operadores: Supabase e Vercel.', true,
  'Enquanto o registro da reunião for guardado.',
  'Migration 451. Nenhuma leitura direta das tabelas. Perfil guardado sem nome, sem hora e sem ligação com a assinatura; só aparece com 5 respostas ou mais. Cada download fica no histórico da reunião.'
WHERE NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-029');
