-- 483 — Quadro de pessoal, etapa 3: relatórios por vínculo, setor e contrato, e aviso no sino do que vence.
--
-- RELATÓRIO: pessoal_relatorio() manda uma linha por pessoa que a conta pode ver (a mesma regra da lista, _pes_escopo), SEM nome: a tela já tem os nomes e faz as contas.
--   Valor do contrato e vagas, só para quem vê todos. Cada pessoa conta num setor só, para a soma fechar.
-- ARQUIVO: pessoal_exportar() é a única porta da relação nominal e registra quem baixou, quando e quantas pessoas. Não leva CPF nem salário.
-- AVISO: entra na rotina diária que já existe (renovacoes_rotina, migration 480). Contrato de terceirização: 120, 60 e 30 dias antes e quando termina. Prazo de vínculo
--   (cedido, temporário, estagiário, bolsista): 60 e 30 dias antes e quando termina. Vai para quem cuida do pessoal; sem ninguém, para o Super Admin. Renovou ou corrigiu a data: some sozinho.
--   O aviso nunca leva nome de pessoa: gestor e Super Admin conseguem ler os avisos dos outros.

CREATE TABLE IF NOT EXISTS pessoal_exportacoes (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quem     uuid NOT NULL REFERENCES usuarios(id),
  em       timestamptz NOT NULL DEFAULT now(),
  formato  text NOT NULL CHECK (formato IN ('pdf', 'xlsx')),
  setor_id uuid REFERENCES unidades_organizacionais(id),
  tipo     text CHECK (length(tipo) <= 20),
  pessoas  integer NOT NULL
);
CREATE INDEX IF NOT EXISTS pessoal_exportacoes_em ON pessoal_exportacoes (em DESC);
ALTER TABLE pessoal_exportacoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pessoal_exportacoes FROM PUBLIC, anon, authenticated;

-- O setor em que a pessoa é contada: o primeiro dela, entre os que a conta pode ver
CREATE OR REPLACE FUNCTION _pes_setor(e pes_escopo, p pes_pessoa) RETURNS uuid LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT s FROM unnest(p.setores) WITH ORDINALITY z(s, n) WHERE e.tudo OR s = ANY (e.setores) ORDER BY n LIMIT 1
$$;

CREATE OR REPLACE FUNCTION pessoal_relatorio() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE e pes_escopo := _pes_eu(); h date := _pes_hoje();
BEGIN
  RETURN (WITH g AS MATERIALIZED (
      SELECT p.id, _pes_setor(e, p) AS setor, v.tipo, v.previsto_ate, q.id AS posto, q.contrato_id, q.nome AS posto_nome, _pes_falta(p) AS falta
        FROM _pes_pessoas() p LEFT JOIN servidor_vinculos v ON v.servidor_id = p.servidor_id AND v.ate IS NULL LEFT JOIN terc_postos q ON q.id = v.posto_id
       WHERE p.ativo AND _pes_ve(e, p)),
    k AS MATERIALIZED (SELECT q.id, q.contrato_id, q.quantidade, q.ativo, (_terc_valor(q.id, h)).custo AS custo FROM terc_postos q)
    SELECT jsonb_build_object('hoje', h, 'tudo', e.tudo,
      'pessoas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'setor', g.setor, 'tipo', g.tipo, 'prazo', g.previsto_ate, 'contrato', g.contrato_id, 'posto', g.posto_nome, 'custo', k.custo, 'em_dia', g.falta = '[]') ORDER BY g.id), '[]') FROM g LEFT JOIN k ON k.id = g.posto),
      'contratos', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'empresa', c.empresa, 'numero', c.numero, 'fim', least(c.fim, c.encerrado_em), 'encerrado', c.encerrado_em IS NOT NULL)
          || CASE WHEN e.tudo THEN jsonb_build_object('fonte', c.fonte, 'valor_mensal', c.valor_mensal, 'vagas', (SELECT coalesce(sum(k.quantidade), 0) FROM k WHERE k.contrato_id = c.id AND k.ativo),
               'custo_previsto', (SELECT CASE WHEN count(*) = count(k.custo) THEN sum(k.quantidade * k.custo) END FROM k WHERE k.contrato_id = c.id AND k.ativo)) ELSE '{}' END ORDER BY c.empresa, c.numero), '[]')
        FROM terc_contratos c WHERE EXISTS (SELECT 1 FROM g WHERE g.contrato_id = c.id) OR (e.tudo AND (least(c.fim, c.encerrado_em) IS NULL OR least(c.fim, c.encerrado_em) >= h))),
      'baixaram', CASE WHEN e.admin THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('nome', u.nome_completo, 'em', x.em, 'formato', x.formato, 'pessoas', x.pessoas, 'setor', s.sigla) ORDER BY x.em DESC), '[]')
        FROM (SELECT * FROM pessoal_exportacoes ORDER BY em DESC LIMIT 20) x JOIN usuarios u ON u.id = x.quem LEFT JOIN unidades_organizacionais s ON s.id = x.setor_id) END));
END $$;

-- p_setor: o setor e tudo abaixo dele. p_tipo: um vínculo, ou 'nenhum' para quem está sem. O PDF não leva nomes, então só recebe a conta; a planilha recebe a relação.
CREATE OR REPLACE FUNCTION pessoal_exportar(p_formato text, p_setor uuid DEFAULT NULL, p_tipo text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e pes_escopo := _pes_eu(); r jsonb; n integer;
BEGIN
  IF p_formato IS NULL OR p_formato NOT IN ('pdf', 'xlsx') THEN RAISE EXCEPTION 'pessoal: Escolha PDF ou Excel.'; END IF;
  IF p_tipo IS NOT NULL AND p_tipo <> 'nenhum' AND NOT EXISTS (SELECT 1 FROM servidor_vinculo_tipos WHERE codigo = p_tipo) THEN RAISE EXCEPTION 'pessoal: Este vínculo não existe.'; END IF;
  WITH RECURSIVE s AS (SELECT p_setor AS id, 0 AS nivel WHERE p_setor IS NOT NULL UNION SELECT u.id, s.nivel + 1 FROM unidades_organizacionais u JOIN s ON u.pai_id = s.id WHERE s.nivel < 20),
  g AS (SELECT p, v, _pes_setor(e, p) AS setor FROM _pes_pessoas() p LEFT JOIN servidor_vinculos v ON v.servidor_id = p.servidor_id AND v.ate IS NULL WHERE p.ativo AND _pes_ve(e, p))
  SELECT count(*), CASE WHEN p_formato = 'xlsx' THEN coalesce(jsonb_agg(jsonb_build_object('nome', (g.p).nome, 'funcao', (g.p).funcao, 'setor', u.sigla, 'setor_nome', u.nome, 'vinculo', t.nome,
      'cargo', (g.v).dados->>'cargo', 'simbolo', coalesce((g.v).dados->>'simbolo', (SELECT string_agg(f.simbolo, ', ' ORDER BY f.simbolo) FROM servidor_funcoes f WHERE f.servidor_id = (g.p).servidor_id AND f.especie = 'comissao' AND (f.ate IS NULL OR f.ate >= _pes_hoje()))),
      'matricula', (g.v).dados->>'matricula', 'empresa', c.empresa, 'contrato', c.numero, 'posto', q.nome, 'orgao', coalesce((g.v).dados->>'orgao', (g.v).dados->>'instituicao', (g.v).dados->>'qual'), 'municipio', (g.v).dados->>'municipio',
      'desde', (g.v).desde, 'prazo', coalesce((g.v).previsto_ate, least(c.fim, c.encerrado_em)),
      'chefia', (SELECT string_agg(y.sigla, ', ' ORDER BY y.sigla) FROM _pes_chefias(g.p) h JOIN unidades_organizacionais y ON y.id = h.unidade_id),
      'portaria', (SELECT string_agg((_pes_funcao_da_chefia((g.p).servidor_id, h.unidade_id, h.ocupacao_id)).portaria, ', ') FROM _pes_chefias(g.p) h),
      'gratificacao', (SELECT string_agg(f.nome, ', ' ORDER BY f.nome) FROM servidor_funcoes f WHERE f.servidor_id = (g.p).servidor_id AND f.especie = 'gratificacao' AND (f.ate IS NULL OR f.ate >= _pes_hoje())),
      'conta', (g.p).conta_ativa, 'falta', (SELECT string_agg(z->>'t', '; ' ORDER BY o) FROM jsonb_array_elements(_pes_falta(g.p)) WITH ORDINALITY w(z, o))) ORDER BY (g.p).nome, (g.p).id), '[]') END
    INTO n, r FROM g LEFT JOIN unidades_organizacionais u ON u.id = g.setor LEFT JOIN servidor_vinculo_tipos t ON t.codigo = (g.v).tipo LEFT JOIN terc_postos q ON q.id = (g.v).posto_id LEFT JOIN terc_contratos c ON c.id = q.contrato_id
   WHERE (p_setor IS NULL OR g.setor IN (SELECT id FROM s)) AND (p_tipo IS NULL OR coalesce((g.v).tipo, 'nenhum') = p_tipo);
  IF n = 0 THEN RAISE EXCEPTION 'pessoal: Não há ninguém com estes filtros.'; END IF;
  INSERT INTO pessoal_exportacoes (quem, formato, setor_id, tipo, pessoas) VALUES (e.eu, p_formato, p_setor, p_tipo, n);
  RETURN jsonb_build_object('pessoas', n, 'linhas', r);
END $$;

-- ── O que vence, para a rotina diária de avisos ─────────────
-- Cada data e cada marco têm a própria chave: passou do marco, o aviso velho se resolve e nasce o novo; contrato renovado avisa de novo na data nova.
CREATE OR REPLACE FUNCTION _pes_renova(h date) RETURNS TABLE (item text, quem text, chave text, ate date, o_que text, fazer text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT 'contrato-terceirizado', 'pessoal', c.id || ':' || c.fim || ':' || CASE WHEN c.fim > h + 60 THEN 120 WHEN c.fim > h + 30 THEN 60 ELSE 30 END, c.fim, 'contrato ' || c.numero || ', ' || c.empresa,
      CASE WHEN g.n = 0 THEN 'Ninguém está ligado a ele. ' WHEN g.n = 1 THEN 'Uma pessoa trabalha por ele. ' ELSE g.n || ' pessoas trabalham por ele. ' END || CASE WHEN c.fim < h THEN 'Passe a equipe para o novo contrato, ou corrija a data se houve aditivo.' ELSE 'Se foi renovado, corrija a data em Contratos.' END
    FROM terc_contratos c CROSS JOIN LATERAL (SELECT count(*) AS n FROM servidor_vinculos v JOIN terc_postos q ON q.id = v.posto_id WHERE q.contrato_id = c.id AND v.ate IS NULL) g
   WHERE c.encerrado_em IS NULL AND c.fim BETWEEN h - 30 AND h + 120 AND (c.fim >= h OR g.n > 0)
  UNION ALL SELECT 'prazo-vinculo', 'pessoal', concat_ws(':', v.tipo, v.previsto_ate, CASE WHEN v.previsto_ate > h + 30 THEN 60 ELSE 30 END), v.previsto_ate,
      'prazo de ' || count(*) || CASE count(*) WHEN 1 THEN ' pessoa' ELSE ' pessoas' END || ' (' || lower(t.nome) || ')', 'Quem continua: corrija o prazo na ficha. Quem não continua: registre a saída.'
    FROM servidor_vinculos v JOIN servidores s ON s.id = v.servidor_id AND s.ativo JOIN servidor_vinculo_tipos t ON t.codigo = v.tipo
   WHERE v.ate IS NULL AND v.previsto_ate BETWEEN h - 30 AND h + 60 GROUP BY v.tipo, v.previsto_ate, t.nome
$$;

-- Duas peças da rotina de avisos (480) são ajustadas no lugar, a partir do que está no banco
DO $$ DECLARE r record; d text; n int; BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('_renova_itens(date)', '_pes_renova', E'\n$function$\n', E'\n  UNION ALL SELECT * FROM _pes_renova(h)\n$function$\n'),
    ('_rot_pode(text,uuid)', '_pes_escopo', 'WHEN ''super'' THEN u.perfil = ''super_admin''', E'WHEN ''super'' THEN u.perfil = ''super_admin''\n     WHEN ''pessoal'' THEN (_pes_escopo(u.id)).cadastra')) z(funcao, marca, de, para) LOOP
    d := pg_get_functiondef(('public.' || r.funcao)::regprocedure);
    CONTINUE WHEN position(r.marca IN d) > 0;
    n := (length(d) - length(replace(d, r.de, ''))) / length(r.de);
    IF n <> 1 THEN RAISE EXCEPTION '483: esperava achar o trecho uma vez em %, achei %', r.funcao, n; END IF;
    EXECUTE replace(d, r.de, r.para);
  END LOOP;
END $$;

-- ── Permissões e LGPD ───────────────────────────────────────
DO $$ DECLARE f record; BEGIN
  FOR f IN SELECT p.oid::regprocedure AS nome, p.proname LIKE 'pessoal\_%' AS aberta FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('_pes_setor', '_pes_renova', 'pessoal_relatorio', 'pessoal_exportar') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.nome);
    IF f.aberta THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.nome); END IF;
  END LOOP;
END $$;
UPDATE lgpd_tratamentos SET tabelas = tabelas || ARRAY['pessoal_exportacoes'], atualizado_em = now(),
    compartilhamento = replace(compartilhamento, 'Cada ficha aberta fica registrada.', 'Cada ficha aberta e cada relatório baixado ficam registrados; a planilha não leva CPF nem salário.')
 WHERE codigo = 'TRAT-035' AND NOT ('pessoal_exportacoes' = ANY (tabelas));
