-- 457 — Lista de presença no modelo de papel da SEMA (29/12/2026, pedido e decisões do dono).
--
-- As nove colunas do papel: nº, nome, lotação, e-mail, telefone, autorização de compartilhamento, cor ou raça, idade e gênero.
-- MUDA UMA REGRA DA 451, por decisão do dono: cor, idade e gênero ficam ao lado do nome de QUEM AUTORIZOU. De quem não autorizou:
--   · a presença vale e o contato fica só na tela de quem organiza: nunca vai para o arquivo;
--   · o perfil continua SEM ligação com a assinatura (presenca_perfis) e só entra nos totais com a lista fechada e 5 respostas ou mais.
--     Com a lista aberta não: vendo o total mudar a cada assinatura, daria para saber de quem é.
-- Menor de 18 anos não autoriza sozinho: conta como "não", venha o que vier.
-- O perfil passa a vir ligado; quem organiza desliga em reunião interna, antes da primeira assinatura.

-- ── O texto que a pessoa lê ─────────────────────────────────
CREATE TABLE IF NOT EXISTS presenca_autorizacoes (
  versao    integer PRIMARY KEY,
  texto     text NOT NULL CHECK (length(texto) >= 200),
  criado_em timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE presenca_autorizacoes IS 'Texto da autorização de compartilhamento de dados. Vale a maior versão. Mudar o texto = versão nova, por migration: a assinatura guarda a versão que a pessoa leu.';
INSERT INTO presenca_autorizacoes (versao, texto) VALUES (1,
'Autorizo a SEMA a compartilhar os dados que preenchi nesta lista (nome, lotação, e-mail, telefone, cor ou raça, idade e gênero) com os órgãos e projetos que financiam, fiscalizam ou são parceiros desta atividade, para comprovar a participação.

Os dados não serão vendidos nem usados em propaganda.

Se eu não autorizar, a minha presença vale do mesmo jeito.

Posso mudar de ideia quando quiser, sem custo, avisando quem organizou a reunião ou a SEMA. A mudança vale dali em diante.

Lei Geral de Proteção de Dados (Lei nº 13.709/2018), art. 7º, I, e art. 11, I.') ON CONFLICT (versao) DO NOTHING;
ALTER TABLE presenca_autorizacoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON presenca_autorizacoes FROM PUBLIC, anon, authenticated;

-- ── Colunas ─────────────────────────────────────────────────
-- Uma vez só. Não havia nenhum perfil guardado em produção em 29/12/2026: "mulher" não diz se é cis, então resposta antiga não se converte.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'presenca_perfis' AND column_name = 'sexo') THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM presenca_perfis) THEN RAISE EXCEPTION '457: há respostas de perfil no formato antigo. Decidir o que fazer com elas antes.'; END IF;
  ALTER TABLE presenca_perfis DROP CONSTRAINT presenca_perfis_sexo_check, DROP CONSTRAINT presenca_perfis_idade_check;
  ALTER TABLE presenca_perfis RENAME COLUMN sexo TO genero;
  ALTER TABLE presenca_perfis ADD CONSTRAINT presenca_perfis_genero_check CHECK (genero IN ('mulher_cis', 'mulher_trans', 'homem_cis', 'homem_trans', 'outro', 'nao_disse')),
    ADD CONSTRAINT presenca_perfis_idade_check CHECK (idade IN ('menos_18', '18_29', '30_50', 'mais_50', 'nao_disse'));
  -- o campo único de contato vira dois
  ALTER TABLE presenca_assinaturas RENAME COLUMN contato TO telefone;
  ALTER TABLE presenca_assinaturas ADD COLUMN email text CHECK (length(email) <= 120);
  UPDATE presenca_assinaturas SET email = telefone, telefone = NULL WHERE telefone LIKE '%@%';
  ALTER TABLE presenca_assinaturas
    ADD COLUMN compartilha boolean,                -- vazio = não foi perguntado
    ADD COLUMN compartilha_versao integer REFERENCES presenca_autorizacoes(versao),
    ADD COLUMN compartilha_retirada_em timestamptz,
    ADD COLUMN genero text CHECK (genero IN ('mulher_cis', 'mulher_trans', 'homem_cis', 'homem_trans', 'outro', 'nao_disse')),
    ADD COLUMN raca text CHECK (raca IN ('branca', 'preta', 'parda', 'amarela', 'indigena', 'nao_disse')),
    ADD COLUMN idade text CHECK (idade IN ('18_29', '30_50', 'mais_50', 'nao_disse')),
    ADD CONSTRAINT presenca_perfil_so_autorizado CHECK (num_nonnulls(genero, raca, idade) = 0 OR (num_nonnulls(genero, raca, idade) = 3 AND compartilha IS TRUE AND compartilha_retirada_em IS NULL));
  -- vem ligado, menos nas listas que já têm assinatura
  ALTER TABLE presenca_listas ALTER COLUMN perfil SET DEFAULT true;
  UPDATE presenca_listas l SET perfil = true WHERE NOT EXISTS (SELECT 1 FROM presenca_assinaturas a WHERE a.tarefa_id = l.tarefa_id);
END $$;
COMMENT ON COLUMN presenca_assinaturas.genero IS 'Cor, idade e gênero ao lado do nome SÓ de quem autorizou. Os demais ficam em presenca_perfis, sem ligação. O CHECK presenca_perfil_so_autorizado garante.';
COMMENT ON TABLE presenca_perfis IS 'Perfil de quem assinou e NÃO autorizou o compartilhamento, SEM nome, sem ligação com a assinatura e sem hora, de propósito. Não acrescentar coluna que identifique.';

-- ── Peças internas ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION _presenca_autorizacao() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('versao', versao, 'texto', texto) FROM presenca_autorizacoes ORDER BY versao DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION _presenca_autorizacao() FROM PUBLIC, anon, authenticated;

-- Grava uma assinatura. Quem está na lista de participantes é reconhecido pelo nome, para a conta de quem faltou sair certa.
CREATE OR REPLACE FUNCTION _presenca_gravar(t tarefas, p_usuario uuid, p jsonb, p_origem text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l presenca_listas; v_nome text := btrim(regexp_replace(coalesce(p->>'nome', ''), '\s+', ' ', 'g')); v_de text := btrim(regexp_replace(coalesce(p->>'de_onde', ''), '\s+', ' ', 'g'));
        v_email text := nullif(lower(btrim(coalesce(p->>'email', ''))), ''); v_fone text := nullif(btrim(coalesce(p->>'telefone', '')), ''); v_usuario uuid := p_usuario; v_achados uuid[]; v_imagem boolean; v_termo integer;
        v_aut boolean := CASE p->>'compartilha' WHEN 'true' THEN true WHEN 'false' THEN false END; v_aut_versao integer;
        v_genero text := nullif(p->>'genero', ''); v_raca text := nullif(p->>'raca', ''); v_idade text := nullif(p->>'idade', '');
BEGIN
  SELECT * INTO l FROM presenca_listas WHERE tarefa_id = t.id FOR UPDATE;
  IF p_usuario IS NOT NULL THEN
    v_nome := left(_tarefa_nome(p_usuario), 120);
    v_de := coalesce((SELECT string_agg(sigla, ', ' ORDER BY sigla) FROM unidades_organizacionais WHERE id = ANY (_tarefa_setores(p_usuario))), 'SEMA');
  END IF;
  IF length(v_nome) > 120 OR (p_usuario IS NULL AND v_nome !~ '^\S{2,}( \S+)+$') THEN RAISE EXCEPTION 'tarefa: Escreva o nome e o sobrenome.'; END IF;
  IF length(v_de) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'tarefa: Escreva a lotação: setor, instituição ou comunidade.'; END IF;
  IF length(v_email) > 120 OR v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' THEN RAISE EXCEPTION 'tarefa: Confira o e-mail. Se a pessoa não tem, deixe em branco.'; END IF;
  IF length(v_fone) > 40 OR length(regexp_replace(v_fone, '\D', '', 'g')) NOT BETWEEN 8 AND 13 THEN RAISE EXCEPTION 'tarefa: Confira o telefone, com o DDD. Se a pessoa não tem, deixe em branco.'; END IF;
  IF v_usuario IS NULL THEN
    SELECT array_agg(x) INTO v_achados FROM unnest(t.criado_por || _tarefa_participantes(t.id)) x WHERE _presenca_chave(_tarefa_nome(x)) = _presenca_chave(v_nome);
    IF cardinality(v_achados) = 1 THEN v_usuario := v_achados[1]; END IF;
  END IF;
  IF NOT l.perfil THEN v_genero := NULL; v_raca := NULL; v_idade := NULL;
  ELSIF p_origem <> 'manual' OR num_nonnulls(v_genero, v_raca, v_idade) > 0 THEN
    -- quem organiza passa a limpo o que a pessoa disse: o que faltou é "não disse", nunca um palpite
    IF p_origem = 'manual' THEN v_genero := coalesce(v_genero, 'nao_disse'); v_raca := coalesce(v_raca, 'nao_disse'); v_idade := coalesce(v_idade, 'nao_disse'); END IF;
    IF NOT (coalesce(v_genero, '') IN ('mulher_cis', 'mulher_trans', 'homem_cis', 'homem_trans', 'outro', 'nao_disse') AND coalesce(v_raca, '') IN ('branca', 'preta', 'parda', 'amarela', 'indigena', 'nao_disse')
        AND coalesce(v_idade, '') IN ('menos_18', '18_29', '30_50', 'mais_50', 'nao_disse')) THEN RAISE EXCEPTION 'tarefa: Responda cor ou raça, idade e gênero. Pode marcar "Prefiro não dizer".'; END IF;
  END IF;
  -- quem organiza não responde pela pessoa: ela pode não ter lido os textos
  IF p_origem <> 'manual' THEN
    IF coalesce(v_idade, '') <> 'menos_18' THEN
      IF v_aut IS NULL THEN RAISE EXCEPTION 'tarefa: Diga se autoriza ou não compartilhar os seus dados.'; END IF;
      SELECT max(versao) INTO v_aut_versao FROM presenca_autorizacoes;
      IF p->>'autorizacao' IS DISTINCT FROM v_aut_versao::text THEN RAISE EXCEPTION 'tarefa: O texto da autorização mudou. Abra a página de novo.'; END IF;
    END IF;
    IF l.imagem AND coalesce(v_idade, '') <> 'menos_18' THEN
      IF coalesce(p->>'imagem', '') NOT IN ('true', 'false') THEN RAISE EXCEPTION 'tarefa: Diga se autoriza ou não o uso da sua imagem.'; END IF;
      SELECT max(versao) INTO v_termo FROM presenca_termos;
      IF p->>'termo' IS DISTINCT FROM v_termo::text THEN RAISE EXCEPTION 'tarefa: O termo de uso de imagem mudou. Abra a página de novo.'; END IF;
      v_imagem := (p->>'imagem')::boolean;
    END IF;
  END IF;
  -- menor de idade não autoriza sozinho
  IF v_idade = 'menos_18' THEN v_aut := false; IF l.imagem THEN v_imagem := false; END IF; END IF;
  IF EXISTS (SELECT 1 FROM presenca_assinaturas a WHERE a.tarefa_id = t.id AND a.ativo AND (a.usuario_id = v_usuario OR a.chave = _presenca_chave(v_nome))) THEN
    RAISE EXCEPTION 'tarefa: Já há uma presença com esse nome. Se é outra pessoa, escreva o nome completo.' USING HINT = 'ja_assinou';
  END IF;
  IF (SELECT count(*) FROM presenca_assinaturas WHERE tarefa_id = t.id) >= 1000 THEN RAISE EXCEPTION 'tarefa: A lista chegou a 1.000 nomes.'; END IF;
  INSERT INTO presenca_assinaturas (tarefa_id, usuario_id, nome, chave, de_onde, email, telefone, origem, incluida_por, imagem, termo_versao, compartilha, compartilha_versao, genero, raca, idade)
  VALUES (t.id, v_usuario, v_nome, _presenca_chave(v_nome), v_de, v_email, v_fone, p_origem, CASE WHEN p_origem = 'manual' THEN auth.uid() END, v_imagem, v_termo, v_aut, v_aut_versao,
    CASE WHEN v_aut THEN v_genero END, CASE WHEN v_aut THEN v_raca END, CASE WHEN v_aut THEN v_idade END);
  IF v_genero IS NOT NULL AND v_aut IS NOT TRUE THEN INSERT INTO presenca_perfis (tarefa_id, genero, raca, idade) VALUES (t.id, v_genero, v_raca, v_idade); END IF;
END $$;

-- Totais do perfil. n = respostas somadas; fora = respostas sem nome que ainda não podem aparecer.
CREATE OR REPLACE FUNCTION _presenca_perfil(p_tarefa uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH s AS (SELECT (SELECT count(*) FROM presenca_perfis WHERE tarefa_id = p_tarefa) AS n, (SELECT _presenca_estado(l, t) <> 'aberta' FROM presenca_listas l JOIN tarefas t ON t.id = l.tarefa_id WHERE l.tarefa_id = p_tarefa) AS fechada),
  r AS (SELECT genero, raca, idade FROM presenca_assinaturas WHERE tarefa_id = p_tarefa AND ativo AND genero IS NOT NULL
        UNION ALL SELECT p.genero, p.raca, p.idade FROM presenca_perfis p, s WHERE p.tarefa_id = p_tarefa AND s.n >= 5 AND s.fechada)
  SELECT jsonb_build_object('n', (SELECT count(*) FROM r), 'fora', CASE WHEN s.n >= 5 AND s.fechada THEN 0 ELSE s.n END,
      'raca', (SELECT coalesce(jsonb_object_agg(raca, n), '{}') FROM (SELECT raca, count(*) AS n FROM r GROUP BY raca) x),
      'idade', (SELECT coalesce(jsonb_object_agg(idade, n), '{}') FROM (SELECT idade, count(*) AS n FROM r GROUP BY idade) x),
      'genero', (SELECT coalesce(jsonb_object_agg(genero, n), '{}') FROM (SELECT genero, count(*) AS n FROM r GROUP BY genero) x)) FROM s
$$;

-- Com conta, o que já se sabe vem preenchido: o cadastro e a última lista em que a própria pessoa, logada, autorizou.
-- A autorização NÃO vem marcada: vale para aquela atividade, e a pessoa escolhe de novo.
CREATE OR REPLACE FUNCTION _presenca_meu(p uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('email', coalesce(a.email, u.email), 'telefone', coalesce(a.telefone, u.telefone), 'genero', a.genero, 'raca', a.raca, 'idade', a.idade)
    FROM usuarios u LEFT JOIN LATERAL (SELECT * FROM presenca_assinaturas x WHERE x.usuario_id = u.id AND x.ativo AND x.origem = 'painel' AND x.compartilha AND x.compartilha_retirada_em IS NULL ORDER BY x.assinada_em DESC LIMIT 1) a ON true
   WHERE u.id = p
$$;
REVOKE ALL ON FUNCTION _presenca_meu(uuid) FROM PUBLIC, anon, authenticated;

-- O que a ficha da reunião mostra. Nomes e lotação para quem vê a reunião; contato, autorização, QR e totais, só para quem cuida da lista.
-- Cor, idade e gênero de cada um NÃO vêm para a tela: só no arquivo (presenca_exportar).
CREATE OR REPLACE FUNCTION _presenca_resumo(t tarefas, p uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('estado', e.v, 'abre', _tarefa_reuniao_inicio(t.dados) - interval '15 minutes', 'fecha', _presenca_fecha(l, t), 'perfil', l.perfil, 'imagem', l.imagem, 'gere', g.sim,
      'token', CASE WHEN g.sim THEN l.token END, 'autorizacao', _presenca_autorizacao(), 'termo', CASE WHEN l.imagem THEN (SELECT jsonb_build_object('versao', versao, 'texto', texto) FROM presenca_termos ORDER BY versao DESC LIMIT 1) END,
      'assinei', g.assinei, 'posso', g.posso, 'meu', CASE WHEN g.posso AND NOT g.assinei AND e.v = 'aberta' THEN _presenca_meu(p) END,
      'totais', CASE WHEN g.sim AND l.perfil THEN _presenca_perfil(t.id) END,
      'faltaram', (SELECT coalesce(jsonb_agg(_tarefa_nome(x) ORDER BY _tarefa_nome(x)), '[]') FROM unnest(t.criado_por || _tarefa_participantes(t.id)) x WHERE x IS NOT NULL AND NOT EXISTS (SELECT 1 FROM presenca_assinaturas a WHERE a.tarefa_id = t.id AND a.ativo AND a.usuario_id = x)),
      'lista', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'de_onde', a.de_onde, 'origem', a.origem, 'convidado', a.usuario_id IS NOT NULL AND (a.usuario_id = t.criado_por OR a.usuario_id = ANY (_tarefa_participantes(t.id))), 'assinada_em', a.assinada_em)
          || CASE WHEN g.sim THEN jsonb_build_object('email', a.email, 'telefone', a.telefone, 'compartilha', CASE WHEN a.compartilha_retirada_em IS NOT NULL THEN 'retirada' WHEN a.compartilha THEN 'sim' WHEN NOT a.compartilha THEN 'nao' END,
              'imagem', CASE WHEN a.imagem_retirada_em IS NOT NULL THEN 'retirada' WHEN a.imagem THEN 'sim' WHEN NOT a.imagem THEN 'nao' END) ELSE '{}' END ORDER BY a.chave), '[]') FROM presenca_assinaturas a WHERE a.tarefa_id = t.id AND a.ativo))
    FROM presenca_listas l, LATERAL (SELECT _presenca_estado(l, t) AS v) e, LATERAL (SELECT _tarefa_edita(t, p) AS sim, coalesce(p = t.criado_por, false) OR p = ANY (_tarefa_participantes(t.id)) AS posso,
      EXISTS (SELECT 1 FROM presenca_assinaturas a WHERE a.tarefa_id = t.id AND a.ativo AND a.usuario_id = p) AS assinei) g WHERE l.tarefa_id = t.id
$$;

-- ── A página do QR ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION presenca_publica(p_token text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE l presenca_listas; t tarefas; v text;
BEGIN
  SELECT * INTO l FROM presenca_listas WHERE token = p_token;
  IF NOT FOUND THEN RETURN jsonb_build_object('estado', 'nao_achou'); END IF;
  SELECT * INTO t FROM tarefas WHERE id = l.tarefa_id;
  v := _presenca_estado(l, t);
  RETURN jsonb_build_object('estado', v, 'titulo', t.titulo, 'quando', _tarefa_reuniao_quando(t.dados), 'local', t.dados->>'local', 'abre', to_char((_tarefa_reuniao_inicio(t.dados) - interval '15 minutes') AT TIME ZONE 'America/Rio_Branco', 'HH24:MI'))
    || CASE WHEN v = 'aberta' THEN jsonb_build_object('perfil', l.perfil, 'imagem', l.imagem, 'autorizacao', _presenca_autorizacao(), 'termo', CASE WHEN l.imagem THEN (SELECT jsonb_build_object('versao', versao, 'texto', texto) FROM presenca_termos ORDER BY versao DESC LIMIT 1) END) ELSE '{}' END;
END $$;

-- ── Corrigir e baixar ───────────────────────────────────────
-- p_acao: tirar (nome errado ou repetido) | imagem | compartilhar (a pessoa retirou a autorização)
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
  ELSIF p_acao = 'compartilhar' AND a.compartilha AND a.compartilha_retirada_em IS NULL THEN
    -- a resposta sai de perto do nome e passa a contar só nos totais
    IF a.genero IS NOT NULL THEN INSERT INTO presenca_perfis (tarefa_id, genero, raca, idade) VALUES (a.tarefa_id, a.genero, a.raca, a.idade); END IF;
    UPDATE presenca_assinaturas SET compartilha_retirada_em = now(), genero = NULL, raca = NULL, idade = NULL WHERE id = a.id;
    PERFORM _tarefa_evento(t.id, 'retirou a autorização de compartilhar os dados de "' || a.nome || '"', p_motivo);
  ELSE RAISE EXCEPTION 'tarefa: Não há autorização para retirar.'; END IF;
END $$;

-- Confere quem pode e registra no histórico antes de devolver o que vai para o arquivo.
-- Contato, cor, idade e gênero saem daqui SÓ de quem autorizou: nenhuma tela precisa lembrar de esconder.
CREATE OR REPLACE FUNCTION presenca_exportar(p_tarefa uuid, p_formato text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tarefas := _presenca_exigir(p_tarefa, true); d jsonb;
BEGIN
  IF coalesce(p_formato, '') NOT IN ('pdf', 'xlsx') THEN RAISE EXCEPTION 'tarefa: Formato desconhecido.'; END IF;
  PERFORM _tarefa_evento(t.id, 'baixou a lista de presença em ' || CASE p_formato WHEN 'pdf' THEN 'PDF' ELSE 'Excel' END);
  d := tarefa_detalhe(t.id);
  RETURN jsonb_set(d, '{presenca,lista}', (SELECT coalesce(jsonb_agg((x.v - 'email' - 'telefone') || CASE WHEN a.compartilha AND a.compartilha_retirada_em IS NULL
        THEN jsonb_build_object('email', a.email, 'telefone', a.telefone, 'genero', a.genero, 'raca', a.raca, 'idade', a.idade) ELSE '{}' END ORDER BY x.k), '[]')
      FROM jsonb_array_elements(d#>'{presenca,lista}') WITH ORDINALITY x(v, k) JOIN presenca_assinaturas a ON a.id = (x.v->>'id')::uuid))
    || jsonb_build_object('exportado_por', _tarefa_nome(auth.uid()), 'exportado_em', now());
END $$;

-- ── LGPD ────────────────────────────────────────────────────
UPDATE lgpd_tratamentos SET
  finalidade = 'Registrar quem participou das reuniões da Secretaria, no modelo de lista da SEMA, e comprovar a participação e o perfil do público a quem financia, fiscaliza ou é parceiro da atividade.',
  base_legal_detalhe = 'Presença (nome e lotação): art. 7º, III, com o art. 23. Compartilhar os dados e ligar cor, idade e gênero ao nome: consentimento, art. 7º, I, e art. 11, I, com o texto lido e a versão guardada, que a pessoa pode retirar. Sem consentimento, o perfil só conta em totais, sem ligação com o nome: art. 11, II, b. Uso de imagem: consentimento, art. 7º, I.',
  categorias_dados = ARRAY['nome e lotação', 'telefone e e-mail, se a pessoa quiser', 'dia e hora da assinatura', 'autorização de compartilhamento de dados', 'autorização de uso de imagem, quando perguntada', 'cor ou raça, idade e gênero, quando perguntados: ao lado do nome só de quem autorizou'],
  tabelas = ARRAY['presenca_listas', 'presenca_assinaturas', 'presenca_perfis', 'presenca_termos', 'presenca_autorizacoes'],
  compartilhamento = 'Uso interno: nomes e lotação para quem vê a reunião; contato e totais só para quem organiza e a chefia do setor. Arquivo: quem financia, fiscaliza ou é parceiro da atividade, com contato e perfil só de quem autorizou. Operadores: Supabase e Vercel.',
  observacoes = 'Migrations 451 e 457. Nenhuma leitura direta das tabelas. De quem não autorizou, e de menor de 18 anos, o perfil é guardado sem nome, sem hora e sem ligação com a assinatura, e só entra nos totais com a lista fechada e 5 respostas ou mais. Cada download fica no histórico da reunião.'
WHERE codigo = 'TRAT-029';
