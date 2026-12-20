-- 373b — Mapa das UCs, etapa 3 do WebGIS: dados (separado da 373 porque o apply_migration
-- do MCP costuma expirar quando a migration de estrutura também altera linhas).
-- Projetos que já existiam ganham o setor de quem criou e a área antiga como 1º item;
-- ROPA ganha o TRAT-023.

-- ── 1. Projetos que já existiam: setor de quem criou e a área como 1º item ──────
UPDATE projetos_analise p
   SET unidade_org_id = (SELECT x.unidade_org_id FROM usuario_unidades(p.criado_por) x ORDER BY x.principal DESC, x.origem LIMIT 1)
 WHERE p.unidade_org_id IS NULL AND p.criado_por IS NOT NULL;

INSERT INTO projeto_itens (projeto_id, tipo, nome, cor, geom, criado_por, criado_em, atualizado_por, atualizado_em)
SELECT p.id, 'area', 'Área do projeto', '#2563EB', ST_SetSRID(p.geom, 4326), p.criado_por, p.criado_em, p.criado_por, p.criado_em
  FROM projetos_analise p
 WHERE p.geom IS NOT NULL
   AND GeometryType(p.geom) IN ('POLYGON','MULTIPOLYGON')
   AND NOT EXISTS (SELECT 1 FROM projeto_itens i WHERE i.projeto_id = p.id);

-- ── 2. ROPA ──────────────────────────────────────────────────────────────────
INSERT INTO lgpd_tratamentos (codigo, nome, modulo, origem, origem_detalhe, tabelas, base_legal, base_legal_detalhe,
  finalidade, categorias_dados, categorias_titulares, compartilhamento, retencao_criterio, dado_sensivel, dado_de_menor,
  alto_risco, transferencia_internacional, observacoes, ativo)
SELECT 'TRAT-023', 'Projetos de acompanhamento do Mapa das UCs', 'territorial', 'coleta_direta',
  'Servidores que criam, editam, anotam e acompanham projetos no Mapa das UCs.',
  ARRAY['projetos_analise','projeto_itens','projeto_pessoas','projeto_seguidores','projeto_diario','projeto_eventos'],
  'politica_publica', 'Art. 7º, III — execução de política pública ambiental e de gestão de unidades de conservação.',
  'Organizar o acompanhamento de áreas, alertas e imóveis pela equipe: quem participa, quem anotou e o que mudou.',
  ARRAY['nome do servidor (autor, participante, seguidor)','anotações em texto livre (podem citar pessoas)','histórico de alterações'],
  ARRAY['servidores da SEMA','pessoas eventualmente citadas nas anotações'],
  'Uso interno: o projeto é visto por quem o criou, pelas pessoas escolhidas e, se assim marcado, pelo setor de quem criou.',
  'Enquanto o projeto existir; anotações e histórico são só inclusão (registro do acompanhamento).',
  false, false, false, false,
  'Migration 373 (etapa 3 do WebGIS). Fotos no diário entram na etapa 4, com revisão deste registro.', true
WHERE NOT EXISTS (SELECT 1 FROM lgpd_tratamentos WHERE codigo = 'TRAT-023');
