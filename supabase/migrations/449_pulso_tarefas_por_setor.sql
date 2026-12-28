-- 449 — Pulso e Tarefas abertos a todos os setores, cada um com o que é seu (28/12/2026, pedido do dono).
-- "Pode ficar aberto para cada setor, mas ele só ver os dele, somente super admin ver todos."
--
-- PULSO: o questionário passa a ter setor (o de quem criou). Quem é do setor vê e baixa o resultado; mudar, encerrar e chamar
--   gente continua com quem criou, os convidados e o Super Admin. Quem responde lê, antes de começar, quem vai ver o resultado.
-- TAREFAS: o colega do setor vê e comenta, sem mudar. O Super Admin vê todas, também as restritas; aprovar e cancelar
--   continua com quem criou e a chefia (e com ele só nos casos da 448).
-- Setor = departamento, diretoria ou secretaria (_tarefa_setores). A diretoria não lê os questionários dos departamentos abaixo.
-- Sem DROP: as assinaturas são as mesmas da 447 e da 448.

-- ── Pulso: de que setor é ───────────────────────────────────
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'pulso_ciclos'::regclass AND attname = 'setor_id' AND NOT attisdropped) THEN
    ALTER TABLE pulso_ciclos ADD COLUMN setor_id uuid REFERENCES unidades_organizacionais(id) ON DELETE SET NULL;
    UPDATE pulso_ciclos SET setor_id = (_tarefa_setores(criado_por))[1];
  END IF;
END $$;
COMMENT ON COLUMN pulso_ciclos.setor_id IS 'O setor de quem criou, na hora em que criou: é quem vê o resultado. Vazio = só quem criou, os convidados e o Super Admin.';

CREATE OR REPLACE FUNCTION _pulso_papel(c pulso_ciclos) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL OR NOT coalesce(pode_ver('pulso'), false)
      OR NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = auth.uid() AND u.ativo) THEN NULL
    WHEN c.criado_por = auth.uid() THEN 'criador'
    WHEN EXISTS (SELECT 1 FROM pulso_editores e WHERE e.ciclo_id = c.id AND e.usuario_id = auth.uid() AND e.ativo) THEN 'coeditor'
    WHEN is_super_admin() THEN 'admin'
    WHEN c.setor_id = ANY (_tarefa_setores(auth.uid())) THEN 'setor' END
$$;

-- O nome do setor, para a tela e para a página do QR. Nulo quando o questionário não tem setor.
CREATE OR REPLACE FUNCTION _pulso_setor(c pulso_ciclos) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('sigla', sigla, 'nome', nome) FROM unidades_organizacionais WHERE id = c.setor_id
$$;

CREATE OR REPLACE FUNCTION pulso_publico_ciclo(p_token text, p_aparelho text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c pulso_ciclos;
BEGIN
  SELECT * INTO c FROM pulso_ciclos WHERE token = p_token AND status <> 'descartado';
  IF NOT FOUND THEN RETURN jsonb_build_object('encontrado', false); END IF;
  IF NOT _pulso_aberto(c) THEN RETURN jsonb_build_object('encontrado', true, 'aberto', false, 'titulo', c.titulo); END IF;
  RETURN jsonb_build_object('encontrado', true, 'aberto', true, 'titulo', c.titulo, 'perguntas', c.perguntas, 'setores', c.setores, 'do_setor', _pulso_setor(c),
    'ja_respondeu', EXISTS (SELECT 1 FROM pulso_aparelhos a WHERE a.ciclo_id = c.id AND a.resumo = encode(sha256(convert_to(c.id::text || ':' || p_aparelho, 'UTF8')), 'hex')));
END $$;

CREATE OR REPLACE FUNCTION _pulso_resumo(c pulso_ciclos) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('id', c.id, 'titulo', c.titulo, 'token', c.token, 'aberto', _pulso_aberto(c), 'liberado', _pulso_liberado(c), 'papel', _pulso_papel(c), 'do_setor', _pulso_setor(c),
    'fecha_em', c.fecha_em, 'encerrado_em', CASE WHEN NOT _pulso_aberto(c) THEN coalesce(c.encerrado_em, c.fecha_em) END, 'criado_em', c.criado_em,
    'esperados', c.esperados, 'pergunta_setor', jsonb_array_length(c.setores) > 0, 'n_perguntas', jsonb_array_length(c.perguntas), 'n', _pulso_n(c.id),
    'autor', (SELECT nome_completo FROM usuarios WHERE id = c.criado_por),
    'indices', CASE WHEN _pulso_liberado(c) THEN _pulso_metricas(c.id, NULL) - 'por_pergunta' - 'n' END)
$$;

CREATE OR REPLACE FUNCTION pulso_criar(p_titulo text, p_setor boolean, p_esperados integer, p_fecha_em timestamptz, p_copiar_de uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid; o pulso_ciclos; v_perg jsonb := _pulso_perguntas_padrao();
BEGIN
  IF NOT coalesce(pode_editar('pulso'), false) OR NOT EXISTS (SELECT 1 FROM usuarios WHERE id = auth.uid() AND ativo) THEN
    RAISE EXCEPTION 'pulso: Seu acesso não permite criar questionário.' USING ERRCODE = '42501';
  END IF;
  IF length(btrim(coalesce(p_titulo, ''))) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'pulso: O título deve ter de 3 a 120 letras.'; END IF;
  IF p_esperados NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'pulso: As pessoas esperadas vão de 1 a 1.000.'; END IF;
  IF p_fecha_em <= now() THEN RAISE EXCEPTION 'pulso: A data para encerrar já passou.'; END IF;
  IF p_copiar_de IS NOT NULL THEN
    SELECT * INTO o FROM pulso_ciclos WHERE id = p_copiar_de;
    IF NOT FOUND OR _pulso_papel(o) IS NULL THEN RAISE EXCEPTION 'pulso: Você não pode copiar esse questionário.' USING ERRCODE = '42501'; END IF;
    v_perg := o.perguntas;
  END IF;
  INSERT INTO pulso_ciclos (titulo, perguntas, setores, esperados, fecha_em, criado_por, setor_id)
  VALUES (btrim(p_titulo), v_perg, CASE WHEN coalesce(p_setor, true) THEN _pulso_setores() ELSE '[]' END, p_esperados, p_fecha_em, auth.uid(), (_tarefa_setores(auth.uid()))[1]) RETURNING id INTO v;
  RETURN v;
END $$;

-- Quem é do setor também baixa o que a tela mostra; fica registrado como os outros.
CREATE OR REPLACE FUNCTION pulso_exportar(p_ciclo uuid, p_formato text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c pulso_ciclos := _pulso_exigir(p_ciclo, ARRAY['criador', 'coeditor', 'admin', 'setor']);
BEGIN
  IF coalesce(p_formato, '') NOT IN ('xlsx', 'pdf', 'pptx') THEN RAISE EXCEPTION 'pulso: Formato desconhecido.'; END IF;
  IF NOT _pulso_liberado(c) THEN RAISE EXCEPTION 'pulso: Não há resultado para exportar. Ele aparece com 5 respostas ou mais, depois de encerrar.'; END IF;
  INSERT INTO pulso_exportacoes (ciclo_id, usuario_id, formato) VALUES (c.id, auth.uid(), p_formato);
  RETURN pulso_detalhe(c.id) || jsonb_build_object('exportado_por', (SELECT nome_completo FROM usuarios WHERE id = auth.uid()), 'exportado_em', now());
END $$;

-- ── Tarefas: o papel, com o setor e o Super Admin ───────────
-- A tarefa é destes setores? Vale o setor dela (o de quem faz primeiro) e o das outras pessoas que fazem.
CREATE OR REPLACE FUNCTION _tarefa_do_setor(t tarefas, p_setores uuid[]) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(t.setor_id = ANY (p_setores), false) OR EXISTS (SELECT 1 FROM tarefa_pessoas x WHERE x.tarefa_id = t.id AND x.ativo AND x.papel = 'responsavel' AND x.ordem > 1 AND _tarefa_setores(x.usuario_id) && p_setores)
$$;

-- Do que dá mais poder ao que dá menos. Os três últimos argumentos dependem só da pessoa: a lista calcula uma vez e passa.
-- Restrita: fora quem está nela, só o Super Admin. setor e super só leem e comentam (_tarefa_edita e _tarefa_gere não os citam).
CREATE OR REPLACE FUNCTION _tarefa_papel_com(t tarefas, p uuid, p_alcance uuid[], p_setores uuid[], p_super boolean) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN t.criado_por = p THEN 'criador'
    WHEN p = ANY (_tarefa_responsaveis(t.id)) THEN 'responsavel'
    WHEN NOT t.restrita AND cardinality(p_alcance) > 0 AND _tarefa_do_setor(t, p_alcance) THEN 'chefia'
    WHEN EXISTS (SELECT 1 FROM tarefa_itens i WHERE i.tarefa_id = t.id AND i.ativo AND i.responsavel_id = p) THEN 'item'
    WHEN EXISTS (SELECT 1 FROM tarefa_pessoas x WHERE x.tarefa_id = t.id AND x.ativo AND x.usuario_id = p) THEN 'observador'
    WHEN _tarefa_aprova(t, p) THEN 'admin'
    WHEN NOT t.restrita AND cardinality(p_setores) > 0 AND _tarefa_do_setor(t, p_setores) THEN 'setor'
    WHEN p_super THEN 'super' END
$$;

CREATE OR REPLACE FUNCTION _tarefa_papel(t tarefas, p uuid, p_alcance uuid[] DEFAULT NULL) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _tarefa_papel_com(t, p, coalesce(p_alcance, _tarefa_alcance(p)), _tarefa_setores(p), EXISTS (SELECT 1 FROM usuarios WHERE id = p AND ativo AND perfil = 'super_admin'))
$$;

-- geral = a pessoa vê por causa do setor (ou por ser Super Admin), sem estar nela
CREATE OR REPLACE FUNCTION _tarefa_vez(t tarefas, p uuid, p_papel text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN t.situacao IN ('concluida', 'cancelada') THEN 'encerrada'
    WHEN t.situacao = 'revisao' AND _tarefa_aprova(t, p) THEN 'conferir'
    WHEN t.situacao = 'bloqueada' AND _tarefa_aprova(t, p) THEN 'sua'
    WHEN t.situacao IN ('a_fazer', 'andamento') AND p = ANY (_tarefa_responsaveis(t.id)) THEN 'sua'
    WHEN t.situacao IN ('a_fazer', 'andamento', 'bloqueada') AND EXISTS (SELECT 1 FROM tarefa_itens i WHERE i.tarefa_id = t.id AND i.ativo AND i.feito_em IS NULL AND i.responsavel_id = p) THEN 'sua'
    WHEN p_papel IN ('criador', 'responsavel', 'item') THEN 'outro'
    WHEN p_papel IN ('chefia', 'setor', 'super') THEN 'geral'
    ELSE 'acompanha' END
$$;

CREATE OR REPLACE FUNCTION tarefas_lista() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := _tarefa_eu(); v_alcance uuid[] := _tarefa_alcance(v); v_setores uuid[] := _tarefa_setores(v); v_super boolean := is_super_admin();
BEGIN
  RETURN (SELECT coalesce(jsonb_agg(_tarefa_linha(x.t, v, x.papel) ORDER BY (x.t).numero DESC), '[]') FROM (
    SELECT t, _tarefa_papel_com(t, v, v_alcance, v_setores, v_super) AS papel FROM tarefas t WHERE t.encerrado_em IS NULL OR t.encerrado_em > now() - interval '1 year') x WHERE x.papel IS NOT NULL);
END $$;

-- O histórico diz quem voltou a ver
DO $$ DECLARE d text := pg_get_functiondef('public.tarefa_editar(uuid,jsonb,text,integer)'::regprocedure); BEGIN
  IF d LIKE '%''o setor voltou a ver''%' THEN RETURN; END IF;
  IF d NOT LIKE '%''a chefia do setor voltou a ver''%' THEN RAISE EXCEPTION '449: tarefa_editar não é a que esta migration conhece'; END IF;
  EXECUTE replace(replace(d, '''a chefia do setor voltou a ver''', '''o setor voltou a ver'''), '''agora só quem está nela vê''', '''agora só quem está nela e o Super Admin veem''');
END $$;

-- ── Aberto a todos os setores ───────────────────────────────
-- Quem trabalha na mesa cria e recebe; o visualizador só vê. Brigadistas, pesquisadores de fora e validadores continuam sem a tela.
INSERT INTO perfil_permissoes_padrao (perfil, modulo_id, nivel)
SELECT p::perfil_usuario, m.id, (CASE WHEN p = 'visualizador' THEN 'visualizar' ELSE 'editar' END)::nivel_acesso
  FROM modulos m, unnest(ARRAY['gestor', 'tecnico', 'financeiro', 'secretario', 'diretor', 'chefe_departamento', 'gestor_uc', 'assistente_admin', 'visualizador']) p
 WHERE m.chave IN ('pulso', 'tarefas')
ON CONFLICT (perfil, modulo_id) DO UPDATE SET nivel = excluded.nivel WHERE perfil_permissoes_padrao.nivel = 'sem_acesso';

-- ── Quem executa o quê ──────────────────────────────────────
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT oid::regprocedure FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND (proname LIKE '\_tarefa\_%' OR proname LIKE '\_pulso\_%') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END $$;

-- ── LGPD ────────────────────────────────────────────────────
UPDATE lgpd_tratamentos SET atualizado_em = now(),
  compartilhamento = 'Uso interno: o setor de quem criou o questionário, até 5 pessoas que essa pessoa convida e o Super Admin. Quem responde lê isso antes de começar. Operadores: Supabase e Vercel.',
  observacoes = 'Migrations 447 e 449. Resultado só com 5 respostas ou mais e depois de encerrar; setor pequeno sai junto com outros; comentários embaralhados e sem setor; nenhuma leitura direta das tabelas; cada exportação fica registrada.'
 WHERE codigo = 'TRAT-027';
UPDATE lgpd_tratamentos SET atualizado_em = now(),
  compartilhamento = 'Uso interno: quem está na tarefa, o setor de quem faz e a chefia dele, e o Super Admin. A tarefa restrita, só quem está nela e o Super Admin. Operadores: Supabase e Vercel.',
  observacoes = 'Migrations 448 e 449. Nenhuma leitura direta das tabelas; arquivos em bucket privado, lidos só por quem vê a tarefa.'
 WHERE codigo = 'TRAT-028';
