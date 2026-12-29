-- 465 — Organograma com fotos e a função de cada setor (29/12/2026, decisões do dono). Tela: pages/organograma.html.
--
-- QUEM VÊ: todos os perfis de mesa. Só nome, formação ou função, foto e setor; nunca e-mail, telefone ou perfil de acesso.
-- QUEM APARECE: conta ativa com setor (lotação ou chefia). Servidor sem conta fica para a próxima etapa.
-- FUNÇÃO DO SETOR: nasce rascunho. Quem chefia o setor (ou acima) lê, corrige e aprova; o Super Admin também, porque a maioria das chefias está
--   vaga. Texto tirado de documento oficial já aparece, com a fonte. Enquanto é rascunho, só quem pode aprovar vê: para os outros o texto não sai do banco.
-- A tabela não tem policy nem GRANT: leitura por organograma_dados(), escrita por organograma_funcao_salvar(). Erro no formato "organograma: texto".

CREATE TABLE IF NOT EXISTS unidade_funcoes (
  unidade_id     uuid PRIMARY KEY REFERENCES unidades_organizacionais(id),
  texto          text NOT NULL CHECK (length(texto) BETWEEN 10 AND 400),
  fonte          text,          -- o documento de onde o texto saiu; mudou o texto, deixa de valer
  aprovado_em    timestamptz,
  aprovado_por   uuid REFERENCES usuarios(id),
  atualizado_em  timestamptz NOT NULL DEFAULT clock_timestamp(),
  atualizado_por uuid REFERENCES usuarios(id)
);
COMMENT ON TABLE unidade_funcoes IS 'O que cada setor faz, em uma ou duas frases. Aparece para todos com fonte ou aprovação; sem as duas é rascunho.';
ALTER TABLE unidade_funcoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON unidade_funcoes FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER trg_trilha_unidade_funcoes AFTER INSERT OR UPDATE ON unidade_funcoes FOR EACH ROW EXECUTE FUNCTION trilha_auditoria_registrar('unidade_id');

-- ── Módulo e permissões ─────────────────────────────────────
INSERT INTO modulos (chave, nome, grupo, icone, rota, ordem, ativo)
VALUES ('organograma', 'Organograma', 'Principal', 'organograma', '../pages/organograma.html', 55, true) ON CONFLICT (chave) DO NOTHING;
INSERT INTO perfil_permissoes_padrao (perfil, modulo_id, nivel)
SELECT p, m.id, (CASE WHEN p = 'super_admin' THEN 'editar' WHEN p IN ('brigadista', 'pesquisador_externo') THEN 'sem_acesso' ELSE 'visualizar' END)::nivel_acesso
  FROM modulos m, unnest(enum_range(NULL::perfil_usuario)) p WHERE m.chave = 'organograma'
ON CONFLICT (perfil, modulo_id) DO NOTHING;

-- ── Quem aprova ─────────────────────────────────────────────
-- Tudo o que está sob a chefia da pessoa, de qualquer tamanho (divisão e núcleo também): titular do cargo ou substituto de hoje.
CREATE OR REPLACE FUNCTION _org_chefia(p uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE hoje AS (SELECT (now() AT TIME ZONE 'America/Rio_Branco')::date AS d), s AS (
    SELECT c.unidade_org_id AS id, 0 AS n FROM cargos c, hoje WHERE c.ativo AND (
      EXISTS (SELECT 1 FROM cargo_ocupacoes o WHERE o.cargo_id = c.id AND o.usuario_id = p AND o.data_inicio <= d AND (o.data_fim IS NULL OR o.data_fim >= d))
      OR EXISTS (SELECT 1 FROM delegacoes_temporarias t WHERE t.cargo_id = c.id AND t.delegado_id = p AND t.ativa AND t.data_inicio <= d AND t.data_fim >= d))
    UNION SELECT u.id, s.n + 1 FROM unidades_organizacionais u JOIN s ON u.pai_id = s.id WHERE s.n < 20)
  SELECT coalesce(array_agg(DISTINCT id), '{}') FROM s
$$;

-- ── A tela inteira numa chamada ─────────────────────────────
CREATE OR REPLACE FUNCTION organograma_dados() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_adm boolean := is_super_admin(); v_alc uuid[] := _org_chefia(auth.uid()); v_hoje date := (now() AT TIME ZONE 'America/Rio_Branco')::date;
BEGIN
  IF NOT coalesce(pode_ver('organograma'), false) THEN RAISE EXCEPTION 'organograma: Seu acesso não inclui o organograma.' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object('pode_editar', v_adm,
    'setores', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'sigla', u.sigla, 'nome', u.nome, 'tipo', u.tipo, 'pai', u.pai_id, 'agrupa', c.id IS NULL,
        'titular', t.usuario_id, 'substituto', d.delegado_id, 'ate', d.data_fim, 'aprova', x.aprova,
        'funcao', CASE WHEN x.vale OR x.aprova THEN f.texto END, 'fonte', f.fonte,
        'rascunho', x.aprova AND f.texto IS NOT NULL AND NOT x.vale, 'versao', CASE WHEN x.aprova THEN f.atualizado_em END) ORDER BY u.sigla), '[]'::jsonb)
      FROM unidades_organizacionais u
      LEFT JOIN LATERAL (SELECT id FROM cargos WHERE unidade_org_id = u.id AND ativo LIMIT 1) c ON true
      LEFT JOIN LATERAL (SELECT o.usuario_id FROM cargo_ocupacoes o JOIN usuarios p ON p.id = o.usuario_id AND p.ativo
                          WHERE o.cargo_id = c.id AND o.data_inicio <= v_hoje AND (o.data_fim IS NULL OR o.data_fim >= v_hoje) ORDER BY o.data_inicio DESC LIMIT 1) t ON true
      LEFT JOIN LATERAL (SELECT z.delegado_id, z.data_fim FROM delegacoes_temporarias z JOIN usuarios p ON p.id = z.delegado_id AND p.ativo
                          WHERE z.cargo_id = c.id AND z.ativa AND z.data_inicio <= v_hoje AND z.data_fim >= v_hoje ORDER BY z.data_inicio DESC LIMIT 1) d ON true
      LEFT JOIN unidade_funcoes f ON f.unidade_id = u.id
      CROSS JOIN LATERAL (SELECT v_adm OR u.id = ANY (v_alc) AS aprova, coalesce(f.fonte IS NOT NULL OR f.aprovado_em IS NOT NULL, false) AS vale) x
     WHERE u.ativo),
    'pessoas', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome_completo, 'cargo', nullif(btrim(p.cargo), ''), 'foto', p.foto_url, 'setores', to_jsonb(s.ids)) ORDER BY p.nome_completo), '[]'::jsonb)
      FROM usuarios p CROSS JOIN LATERAL (
        SELECT array_agg(y.id ORDER BY y.pri DESC, y.id) AS ids FROM (
          SELECT w.unidade_org_id AS id, max(w.principal::int) AS pri FROM usuario_unidades(p.id) w JOIN unidades_organizacionais u ON u.id = w.unidade_org_id AND u.ativo GROUP BY 1) y) s
     WHERE p.ativo AND (s.ids IS NOT NULL OR EXISTS (SELECT 1 FROM delegacoes_temporarias z WHERE z.delegado_id = p.id AND z.ativa AND z.data_inicio <= v_hoje AND z.data_fim >= v_hoje))),
    'sem_setor', CASE WHEN v_adm THEN (SELECT count(*) FROM usuarios p WHERE p.ativo AND p.perfil NOT IN ('brigadista', 'pesquisador_externo') AND NOT EXISTS (SELECT 1 FROM usuario_unidades(p.id))) END);
END $$;

-- p_aprovar falso guarda rascunho (só o Super Admin). p_versao = a versão que a pessoa leu: quem chega depois é avisado, não apaga o texto do outro.
CREATE OR REPLACE FUNCTION organograma_funcao_salvar(p_unidade uuid, p_texto text, p_aprovar boolean, p_versao timestamptz) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_adm boolean := is_super_admin(); v_txt text := btrim(regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g')); f unidade_funcoes; v_aprova boolean := coalesce(p_aprovar, true);
BEGIN
  IF NOT coalesce(pode_ver('organograma'), false) OR NOT (v_adm OR p_unidade = ANY (_org_chefia(auth.uid()))) THEN
    RAISE EXCEPTION 'organograma: Só quem chefia o setor e o Super Admin podem mudar este texto.' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM unidades_organizacionais WHERE id = p_unidade AND ativo) THEN RAISE EXCEPTION 'organograma: Este setor não está mais no organograma.'; END IF;
  IF NOT v_aprova AND NOT v_adm THEN RAISE EXCEPTION 'organograma: Só o Super Admin guarda rascunho.' USING ERRCODE = '42501'; END IF;
  IF length(v_txt) NOT BETWEEN 10 AND 400 THEN RAISE EXCEPTION 'organograma: Escreva de 10 a 400 letras.'; END IF;
  SELECT * INTO f FROM unidade_funcoes WHERE unidade_id = p_unidade FOR UPDATE;
  IF f.atualizado_em IS DISTINCT FROM p_versao THEN RAISE EXCEPTION 'organograma: Outra pessoa mudou este texto agora há pouco. Atualize a página e leia de novo.'; END IF;
  INSERT INTO unidade_funcoes AS a (unidade_id, texto, aprovado_em, aprovado_por, atualizado_por)
  VALUES (p_unidade, v_txt, CASE WHEN v_aprova THEN now() END, CASE WHEN v_aprova THEN auth.uid() END, auth.uid())
  ON CONFLICT (unidade_id) DO UPDATE SET texto = EXCLUDED.texto, fonte = CASE WHEN a.texto = EXCLUDED.texto THEN a.fonte END, aprovado_em = EXCLUDED.aprovado_em, aprovado_por = EXCLUDED.aprovado_por,
    atualizado_em = clock_timestamp(), atualizado_por = EXCLUDED.atualizado_por;
END $$;

REVOKE ALL ON FUNCTION _org_chefia(uuid), organograma_dados(), organograma_funcao_salvar(uuid, text, boolean, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION organograma_dados(), organograma_funcao_salvar(uuid, text, boolean, timestamptz) TO authenticated;

-- ── Textos iniciais ─────────────────────────────────────────
-- Com fonte: tirados do documento citado. Sem fonte: rascunho escrito a partir do nome do setor na Portaria SEMA nº 287/2026, sem valor oficial até ser aprovado.
INSERT INTO unidade_funcoes (unidade_id, texto, fonte)
SELECT u.id, v.texto, v.fonte FROM (VALUES
  ('SEMA', 'Formula e conduz a política ambiental do Estado: águas, florestas, biodiversidade, áreas protegidas, educação ambiental e clima.', NULL),
  ('GABIN', 'Reúne a chefia de gabinete, as assessorias e o controle que apoiam as decisões do Secretário.', NULL),
  ('CHGAB', 'Organiza a agenda, os despachos e a correspondência do Secretário.', NULL),
  ('ASPLAC', 'Planeja metas, capta recursos e acompanha convênios e projetos da Secretaria.', NULL),
  ('ASPEX', 'Assessora o Secretário em assuntos estratégicos e na relação com outros órgãos.', NULL),
  ('ASCOM', 'Divulga o trabalho da Secretaria e atende a imprensa.', NULL),
  ('ASSIN', 'Cuida do programa de integridade, da ética e da prevenção de irregularidades.', NULL),
  ('ASGOP', 'Articula conselhos, comunidades e parceiros nas decisões ambientais.', NULL),
  ('ASBM', 'Liga a Secretaria ao Corpo de Bombeiros nas ações de prevenção e combate ao fogo.', NULL),
  ('CONJUR', 'Dá parecer sobre contratos, portarias e processos da Secretaria.', NULL),
  ('CI', 'Confere a legalidade das despesas e acompanha as recomendações dos órgãos de controle.', NULL),
  ('OUV', 'Reúne os dois canais que recebem pedidos, queixas e sugestões do público.', NULL),
  ('OUVSEMA', 'Recebe e responde às manifestações da população sobre a Secretaria.', NULL),
  ('OUVSISA', 'Recebe manifestações sobre os programas de incentivo a serviços ambientais.', NULL),
  ('GABIN/ADJ', 'Apoia o Secretário Adjunto, que substitui o Secretário, e coordena os centros integrados nos municípios.', NULL),
  ('ASGAB/ADJ', 'Apoia a agenda e os processos do Secretário Adjunto.', NULL),
  ('CIMAS', 'Coordena os centros que atendem o interior do Estado.', NULL),
  ('CIMAF', 'Atende em Feijó os serviços da Secretaria.', NULL),
  ('CIMAB', 'Atende em Brasiléia os serviços da Secretaria.', NULL),
  ('CIMAC', 'Atende em Cruzeiro do Sul os serviços da Secretaria.', NULL),
  ('CIGMA', 'Centro técnico e operacional responsável pela implementação da política estratégica de geoprocessamento e georreferenciamento no âmbito do SIMAMC.', 'Diagnóstico setorial da SEMA, novembro de 2026 (Lei nº 4.749/2025)'),
  ('COORD/CIGMA', 'Coordena as equipes e a rotina do CIGMA.', NULL),
  ('DITINF', 'Mantém os sistemas, bancos de dados e painéis do CIGMA.', NULL),
  ('SISMA', 'Responsável pelo monitoramento hidrometeorológico, com o objetivo de identificar, acompanhar e subsidiar a prevenção e a resposta a eventos extremos em todo o território acreano.', 'Diagnóstico setorial da SEMA, novembro de 2026'),
  ('UCGEO', 'Responsável pelo monitoramento da degradação florestal decorrente do desmatamento e das queimadas no estado do Acre.', 'Diagnóstico setorial da SEMA, novembro de 2026'),
  ('NUGECC', 'Apoia as operações contra crimes ambientais com alertas e mapas.', NULL),
  ('NUGZEE', 'Mantém e atualiza o Zoneamento Ecológico-Econômico do Acre.', NULL),
  ('NUPPCDQ', 'Acompanha as metas do plano estadual contra o desmatamento e as queimadas.', NULL),
  ('NUGMIF', 'Orienta o uso do fogo e a prevenção de incêndios florestais.', NULL),
  ('DAF', 'Cuida de pessoas, orçamento, compras, patrimônio e logística da Secretaria.', NULL),
  ('ASDAF', 'Presta assessoria à Diretoria de Administração e Finanças sobre o planejamento da gestão administrativa, financeira, orçamentária, recursos humanos, compras e licitações, contratos e convênios, transporte e logística, material e patrimônio, recepção e protocolo.', 'Relatório de Gestão da SEMA, 2024'),
  ('DILIC', 'Responsável pela formalização e pelo acompanhamento dos processos administrativos e licitatórios das despesas públicas no âmbito da Secretaria.', 'Relatório de Gestão da SEMA, 2024'),
  ('DIOF', 'Executa o orçamento, empenha e paga as despesas.', NULL),
  ('DIGEP', 'Responsável pela promoção da gestão da área de recursos humanos e pela gestão administrativa dos servidores.', 'Relatório de Gestão da SEMA, 2024'),
  ('DITEC', 'Mantém computadores, rede e suporte aos servidores.', NULL),
  ('DIREP', 'Recebe o público, os documentos e os processos.', NULL),
  ('DIMAL', 'Cuida dos prédios, dos veículos, dos materiais e dos serviços gerais.', NULL),
  ('SETLOG', 'Organiza veículos, motoristas e viagens.', NULL),
  ('SEPA', 'Controla os bens e o estoque de materiais.', NULL),
  ('SSG', 'Coordena limpeza, vigilância e pequenos reparos.', NULL),
  ('SAGD', 'Guarda e organiza os documentos da Secretaria.', NULL),
  ('SCC', 'Atende a copa das unidades e dos eventos.', NULL),
  ('DIMA', 'Conduz as políticas de água, unidades de conservação, florestas, biodiversidade e educação ambiental.', NULL),
  ('ASDIMA', 'Assessora a Diretoria nos processos técnicos e administrativos.', NULL),
  ('DERHQA', 'Cuida da gestão das águas, dos resíduos e da qualidade ambiental no Estado.', NULL),
  ('DIVRH', 'Aplica a política estadual de recursos hídricos.', NULL),
  ('NUMQA', 'Coleta e analisa a água dos rios e calcula o índice de qualidade.', NULL),
  ('NUHIDRO', 'Acompanha chuva e nível dos rios nas plataformas de coleta.', NULL),
  ('DIVRS', 'Apoia os municípios na gestão do lixo e na coleta seletiva.', NULL),
  ('DIVCS', 'Apoia projetos de cidades mais verdes e resilientes.', NULL),
  ('DITER', 'Promove o uso de energia limpa em projetos do Estado.', NULL),
  ('DEUC', 'Setor responsável pela implementação da política pública ambiental de conservação e gestão de áreas protegidas.', 'Relatório de Gestão da SEMA, 2024'),
  ('DIVGUC', 'Apoia os núcleos no planejamento e na gestão das unidades.', NULL),
  ('NUPEC', 'Administra o Parque Estadual Chandless.', NULL),
  ('NUGAP', 'Administra a Área de Relevante Interesse Ecológico Japiim Pentecoste.', NULL),
  ('NUGASF', 'Administra a Área de Proteção Ambiental São Francisco.', NULL),
  ('NUGALA', 'Administra a Área de Proteção Ambiental Lago do Amapá.', NULL),
  ('NUFEA', 'Administra a Floresta Estadual do Antimary.', NULL),
  ('NUFEAF', 'Administra a Floresta Estadual do Afluente.', NULL),
  ('NUFERG', 'Administra as florestas estaduais do Mogno, do Rio Liberdade e do Rio Gregório.', NULL),
  ('DIGAIS', 'Coordena as bases que dão apoio às equipes dentro das unidades.', NULL),
  ('UGAI - ANTIMARY', 'Mantém a base de apoio na Floresta Estadual do Antimary.', NULL),
  ('DEFBIO', 'Cuida das concessões florestais, da reposição e dos produtos da sociobiodiversidade.', NULL),
  ('DICOF', 'Prepara e acompanha as concessões de florestas públicas.', NULL),
  ('DIPBIO', 'Desenvolve ações ligadas à subvenção econômica de organizações sociais que fomentam cadeias de valor de produtos florestais.', 'Relatório de Gestão da SEMA, 2024'),
  ('DIRF', 'Acompanha a reposição florestal obrigatória e a restauração.', NULL),
  ('DESIL', 'Produz mudas para restauração, arborização e programas de fomento.', NULL),
  ('DIVFLOR', 'Produz e distribui mudas nos viveiros do Estado.', NULL),
  ('DIBCLO', 'Multiplica plantas em laboratório.', NULL),
  ('CEA', 'Promove a mobilização, a participação, a sensibilização e a formação de educadores, gestores, técnicos, estudantes, comunidades e instituições públicas.', 'Diagnóstico setorial da SEMA, novembro de 2026'),
  ('DIPA', 'Leva oficinas e ações práticas a escolas e comunidades.', NULL),
  ('DIPEEA', 'Coordena o Programa Estadual de Educação Ambiental.', NULL),
  ('DIA3P', 'Incentiva o consumo consciente nos órgãos públicos.', NULL),
  ('CBIO', 'Coordena a conservação da fauna, da flora e dos ativos ambientais do Estado.', NULL),
  ('DIESP', 'Monitora espécies da fauna e da flora, como os quelônios, e analisa pedidos de pesquisa.', NULL),
  ('DIAA', 'Estrutura projetos de carbono e de serviços ambientais.', NULL),
  ('REGAR', 'Reúne os órgãos ambientais do Estado para agir em conjunto.', NULL),
  ('SECEX/REGAR', 'Organiza as reuniões e os encaminhamentos da rede.', NULL),
  ('SIMAMC', 'Integra as políticas de meio ambiente e de clima.', NULL),
  ('PRES/SIMAMC', 'Dirige o sistema.', NULL),
  ('SECEX/SIMAMC', 'Executa as decisões do comitê.', NULL),
  ('FEMAF', 'Financia projetos ambientais e florestais.', NULL),
  ('SECEX/FEMAF', 'Prepara o plano de aplicação e as contas do fundo.', NULL),
  ('CEMAF', 'Formula, aprova, supervisiona e avalia políticas de meio ambiente.', 'Decreto nº 8.920/2021'),
  ('PRES/CEMAF', 'Convoca e dirige as reuniões do conselho.', NULL),
  ('SECEX/CEMAF', 'Prepara as pautas e guarda as atas do conselho.', NULL)
) v(sigla, texto, fonte) JOIN unidades_organizacionais u ON u.sigla = v.sigla AND u.ativo
ON CONFLICT (unidade_id) DO NOTHING;

-- ── LGPD: a foto e o nome passam a aparecer para os colegas ─
UPDATE lgpd_tratamentos SET atualizado_em = now(),
  finalidade = finalidade || ' Mostrar, no organograma interno, quem chefia e quem trabalha em cada setor.',
  tabelas = tabelas || ARRAY['usuario_lotacoes', 'cargo_ocupacoes', 'unidade_funcoes'],
  observacoes = coalesce(observacoes || ' ', '') || 'Desde a migration 465 o nome, a formação ou função, o setor e a foto (se a pessoa pôs uma) aparecem no organograma, para quem usa o sistema de mesa; e-mail e telefone não.'
WHERE codigo = 'TRAT-001' AND NOT 'unidade_funcoes' = ANY (tabelas);
