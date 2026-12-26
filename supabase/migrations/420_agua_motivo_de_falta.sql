-- ═══════════════════════════════════════════════════════════
-- 420 — Qualidade da Água: por que a coleta foi sem GPS, sem foto ou sem medição
-- (entrega 4 da revisão, app novo)
--
-- A coleta nunca é travada por falta de um deles (regra do sistema). O app pergunta o motivo em um
-- toque e a mesa deixa de adivinhar se foi esquecimento, sonda quebrada ou GPS sem sinal.
--   faltas_motivos = { "gps": "sem_sinal", "foto": "chuva", "medicao": "sonda_defeito" }
-- O texto de cada código está em js/agua-campo.js (A_FALTAS). O que não falta não leva motivo.
-- Compatível com o app já publicado: quem não manda o campo segue enviando como antes.
-- ═══════════════════════════════════════════════════════════

ALTER TABLE agua_coletas ADD COLUMN IF NOT EXISTS faltas_motivos jsonb
  CONSTRAINT ck_agua_faltas_motivos CHECK (jsonb_typeof(faltas_motivos) = 'object');
COMMENT ON COLUMN agua_coletas.faltas_motivos IS
  'Por que a coleta de campo foi sem gps, foto ou medicao: {item: código}. Textos em js/agua-campo.js (A_FALTAS).';

-- Guarda só os três itens conhecidos, só código simples e só do que de fato faltou. Nunca recusa a coleta por causa do motivo.
CREATE OR REPLACE FUNCTION _agua_faltas_motivos(p jsonb, c agua_coletas)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT jsonb_object_agg(e.key, e.value)
    FROM jsonb_each_text(CASE WHEN jsonb_typeof(p) = 'object' THEN p ELSE '{}'::jsonb END) e
   WHERE e.value ~ '^[a-z_]{2,30}$'
     AND CASE e.key WHEN 'gps'  THEN c.localizacao IS NULL
                    WHEN 'foto' THEN c.foto_url IS NULL
                    WHEN 'medicao' THEN num_nulls(c.temp_ar, c.temp_amostra, c.ph, c.od, c.turbidez, c.condutividade_eletrica) > 0
                    ELSE false END;
$$;
REVOKE ALL ON FUNCTION _agua_faltas_motivos(jsonb, agua_coletas) FROM PUBLIC, anon, authenticated;

-- Envio do app: igual à 410, com os motivos.
CREATE OR REPLACE FUNCTION agua_coleta_enviar(p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_eu       uuid := auth.uid();
  v_uuid     uuid := (p->>'uuid_cliente')::uuid;
  v_corrige  boolean := COALESCE((p->>'corrigida')::boolean, false);
  v_ano      smallint := (p->>'campanha_ano')::smallint;
  v_ordem    ordem_campanha_agua := (p->>'campanha_ordem')::ordem_campanha_agua;
  v_lat      double precision := (p->>'lat')::double precision;
  v_lng      double precision := (p->>'lng')::double precision;
  v_atual    agua_coletas;
  v          agua_coletas;
BEGIN
  IF v_eu IS NULL OR NOT COALESCE(pode_editar('agua'), false) THEN
    RAISE EXCEPTION 'agua: Sua conta não tem permissão para enviar coletas. Fale com a gestão do módulo.' USING ERRCODE = '42501';
  END IF;
  IF v_uuid IS NULL THEN RAISE EXCEPTION 'agua: A coleta veio sem a identificação do aparelho.'; END IF;

  -- Dois envios da mesma coleta ao mesmo tempo: o segundo espera e vê o primeiro.
  PERFORM pg_advisory_xact_lock(hashtext('agua_coleta:' || v_uuid));
  SELECT * INTO v_atual FROM agua_coletas WHERE uuid_cliente = v_uuid FOR UPDATE;
  IF v_atual.id IS NOT NULL AND NOT v_corrige THEN
    RETURN jsonb_build_object('id', v_atual.id, 'codigo', v_atual.codigo_amostra, 'situacao', 'ja_recebida');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM agua_pontos_coleta WHERE id = (p->>'ponto_id')::uuid) THEN
    RAISE EXCEPTION 'agua: O ponto escolhido não existe mais no sistema. Atualize a lista de pontos e corrija a coleta.';
  END IF;
  IF p->>'data_coleta' IS NULL OR v_ano IS NULL OR v_ordem IS NULL THEN
    RAISE EXCEPTION 'agua: Faltou a data da coleta. Toque em Corrigir e informe.';
  END IF;
  IF v_lat NOT BETWEEN -90 AND 90 OR v_lng NOT BETWEEN -180 AND 180 THEN v_lat := NULL; END IF;

  v := v_atual;
  INSERT INTO agua_campanhas (ano, ordem) VALUES (v_ano, v_ordem) ON CONFLICT (ano, ordem) DO NOTHING;
  SELECT id INTO v.campanha_id FROM agua_campanhas WHERE ano = v_ano AND ordem = v_ordem;
  IF v_atual.id IS NULL THEN   -- quem coletou não muda numa correção
    SELECT id INTO v.coletor_id FROM usuarios WHERE id IN ((p->>'coletor_id')::uuid, v_eu) ORDER BY id = v_eu LIMIT 1;
  END IF;
  SELECT id INTO v.equipamento_id FROM agua_equipamentos WHERE id = (p->>'equipamento_id')::uuid;
  v.ponto_id       := (p->>'ponto_id')::uuid;
  v.data_coleta    := (p->>'data_coleta')::date;
  v.hora_coleta    := (p->>'hora_coleta')::time;
  v.temp_ar        := (p->>'temp_ar')::numeric;
  v.temp_amostra   := (p->>'temp_amostra')::numeric;
  v.ph             := (p->>'ph')::numeric;
  v.od             := (p->>'od')::numeric;
  v.turbidez       := (p->>'turbidez')::numeric;
  v.condutividade_eletrica := (p->>'condutividade_eletrica')::numeric;
  v.observacoes    := NULLIF(btrim(p->>'observacoes'), '');
  v.localizacao    := CASE WHEN v_lat IS NOT NULL AND v_lng IS NOT NULL THEN ST_SetSRID(ST_MakePoint(v_lng, v_lat), 4326) END;
  v.foto_url       := NULLIF(p->>'foto_url', '');
  v.codigo_amostra := COALESCE(NULLIF(btrim(p->>'codigo_amostra'), ''), v_atual.codigo_amostra);

  v.faltas_motivos := _agua_faltas_motivos(p->'faltas_motivos', v);

  IF v.foto_url IS NOT NULL AND strpos(v.foto_url, '/agua-fotos-campo/' || v_uuid || '/') = 0 THEN
    RAISE EXCEPTION 'agua: A foto enviada não é desta coleta.';
  END IF;
  IF EXISTS (SELECT 1 FROM agua_coletas WHERE codigo_amostra = v.codigo_amostra AND id IS DISTINCT FROM v_atual.id) THEN
    RAISE EXCEPTION 'agua: O código % já foi usado em outra coleta. Toque em Corrigir e confira o código do frasco.', v.codigo_amostra;
  END IF;

  IF v_atual.id IS NULL THEN
    INSERT INTO agua_coletas (uuid_cliente, ponto_id, campanha_id, data_coleta, hora_coleta, coletor_id, criado_por, equipamento_id,
        temp_ar, temp_amostra, ph, od, turbidez, condutividade_eletrica, codigo_amostra, observacoes, localizacao, foto_url,
        faltas_motivos)
      VALUES (v_uuid, v.ponto_id, v.campanha_id, v.data_coleta, v.hora_coleta, v.coletor_id, v_eu, v.equipamento_id,
        v.temp_ar, v.temp_amostra, v.ph, v.od, v.turbidez, v.condutividade_eletrica, v.codigo_amostra, v.observacoes, v.localizacao, v.foto_url,
        v.faltas_motivos)
      RETURNING id, codigo_amostra INTO v.id, v.codigo_amostra;
    RETURN jsonb_build_object('id', v.id, 'codigo', v.codigo_amostra, 'situacao', 'gravada');
  END IF;

  -- Correção que já tinha entrado (a resposta se perdeu no caminho): nada a fazer.
  IF v IS NOT DISTINCT FROM v_atual THEN
    RETURN jsonb_build_object('id', v.id, 'codigo', v.codigo_amostra, 'situacao', 'corrigida');
  END IF;
  IF NOT _agua_aberta_ao_app(v_atual) OR (v_eu = v_atual.coletor_id OR v_eu = v_atual.criado_por) IS NOT TRUE THEN
    RAISE EXCEPTION 'agua: Esta coleta já está no sistema e não pode mais ser corrigida pelo app. Peça a correção a quem cuida dos laudos e descarte esta cópia.';
  END IF;
  UPDATE agua_coletas SET ponto_id = v.ponto_id, campanha_id = v.campanha_id, data_coleta = v.data_coleta, hora_coleta = v.hora_coleta,
      equipamento_id = v.equipamento_id, temp_ar = v.temp_ar, temp_amostra = v.temp_amostra, ph = v.ph, od = v.od, turbidez = v.turbidez,
      condutividade_eletrica = v.condutividade_eletrica, codigo_amostra = v.codigo_amostra, observacoes = v.observacoes,
      localizacao = v.localizacao, foto_url = v.foto_url, faltas_motivos = v.faltas_motivos
    WHERE id = v.id;
  RETURN jsonb_build_object('id', v.id, 'codigo', v.codigo_amostra, 'situacao', 'corrigida');
END;
$$;

-- A mesa lê o motivo pela view (coluna nova sempre ao final). O painel público não recebe esta coluna.
CREATE OR REPLACE VIEW vw_agua_coletas_detalhe WITH (security_invoker = true) AS
 SELECT c.id, c.ponto_id, c.campanha_id, c.laboratorio_id, c.data_coleta, c.hora_coleta, c.coletor_id,
    COALESCE(c.coletor_nome, u.nome_completo) AS coletor_nome,
    c.localizacao, c.foto_url, c.laudo_url, c.temp_ar, c.temp_amostra, c.ph, c.od, c.turbidez, c.condutividade_eletrica, c.dbo,
    c.nitrogenio_total, c.nitrogenio_amoniacal, c.nitratos, c.fosforo_total, c.ortofosfato_dissolvido, c.solidos_dissolvidos_totais,
    c.solidos_suspensao_totais, c.coliformes_termotolerantes, c.coliformes_totais, c.escherichia_coli, c.alcalinidade_total,
    c.carbono_organico_total, c.cloreto, c.condutividade_especifica, c.descarga_liquida, c.censurados, c.status, c.quarentena_motivo,
    c.observacoes, c.linha_origem_planilha, c.criado_por, c.criado_em, c.atualizado_em,
    p.codigo_ana, p.nome AS ponto_nome, p.municipio AS ponto_municipio, p.rio AS ponto_rio, p.bacia AS ponto_bacia, p.classe_enquadramento,
    p.uc_id, st_y(p.geom) AS ponto_lat, st_x(p.geom) AS ponto_lng, ca.ano AS campanha_ano, ca.ordem AS campanha_ordem,
    l.nome AS laboratorio_nome, st_y(c.localizacao) AS lat, st_x(c.localizacao) AS lng,
    d.delta AS delta_temperatura, (c.temp_ar IS NULL OR c.temp_amostra IS NULL) AS delta_temperatura_neutro,
    d.od_sat AS od_saturacao, d.solidos AS solidos_totais, q.iqa, agua_iqa_faixa(q.iqa) AS iqa_faixa, k.fora AS conama_violacoes,
    CASE WHEN k.fora IS NULL THEN NULL WHEN cardinality(k.fora) > 0 THEN false WHEN n.avaliados = n.limites THEN true END AS conama_conforme,
    c.codigo_amostra, c.excluido_em, c.excluido_por, c.exclusao_justificativa, d.dist AS distancia_ponto_metros,
    agua_gps_faixa(d.dist) AS gps_confirmacao, c.origem_dados, c.data_recebimento_laboratorio, c.equipamento_id, eq.nome AS equipamento_nome,
    ca.mes AS campanha_mes, ca.nome AS campanha_nome, ca.rotulo AS campanha_rotulo, n.avaliados AS conama_avaliados, n.limites AS conama_limites,
    c.faltas_motivos
   FROM agua_coletas c
   JOIN agua_pontos_coleta p ON p.id = c.ponto_id
   JOIN agua_campanhas ca ON ca.id = c.campanha_id
   LEFT JOIN agua_laboratorios l ON l.id = c.laboratorio_id
   LEFT JOIN agua_equipamentos eq ON eq.id = c.equipamento_id
   LEFT JOIN usuarios u ON u.id = c.coletor_id
  CROSS JOIN LATERAL (SELECT abs(c.temp_amostra - c.temp_ar) AS delta, agua_od_saturacao(c.od, c.temp_amostra) AS od_sat,
      CASE WHEN c.solidos_dissolvidos_totais IS NOT NULL OR c.solidos_suspensao_totais IS NOT NULL
           THEN COALESCE(c.solidos_dissolvidos_totais, 0) + COALESCE(c.solidos_suspensao_totais, 0) END AS solidos,
      st_distance(c.localizacao::geography, p.geom::geography)::numeric AS dist) d
  CROSS JOIN LATERAL (SELECT agua_calcular_iqa(d.od_sat, c.coliformes_termotolerantes, c.ph, c.dbo, c.nitrogenio_total, c.fosforo_total,
      d.delta, c.turbidez, d.solidos) AS iqa) q
  CROSS JOIN LATERAL (SELECT agua_conama_violacoes(p.classe_enquadramento, c.od, c.dbo, c.turbidez, c.coliformes_termotolerantes, c.ph,
      c.fosforo_total) AS fora) k
  CROSS JOIN LATERAL agua_conama_avaliados(p.classe_enquadramento, c.od, c.dbo, c.turbidez, c.coliformes_termotolerantes, c.ph, c.fosforo_total) n
  WHERE c.excluido_em IS NULL;

-- ── LGPD: o app passa a mostrar o ponto mais perto ─────────────────────────
-- O aviso 1.0 dizia que a localização só é lida ao salvar. Versão nova = o app pede a ciência de novo.
INSERT INTO lgpd_documento_versoes (documento_id, versao, vigente_desde, resumo_mudancas, conteudo_md)
SELECT d.id, '1.1', CURRENT_DATE,
  'O app passa a mostrar o ponto de coleta mais perto: a leitura do GPS nessa tela fica só no aparelho. Registra também o motivo quando falta localização, foto ou medição.',
$MD$
# Sobre seus dados no app Qualidade da Água

Este aplicativo é da **SEMA-AC**, usado por servidores e colaboradores que fazem a coleta de amostras de água nas estações
de monitoramento do Estado. Para a coleta ser registrada e comprovada, ele guarda algumas informações suas. Em resumo:

## O que é registrado

- **Sua localização na coleta.** O app lê o GPS enquanto você preenche a coleta do dia e guarda uma posição, junto com ela.
  Essa posição é comparada com a coordenada já cadastrada da estação, só para conferência da coleta.
- **A foto** do ponto de coleta, com data, hora e marca d'água.
- **Seu cadastro**: nome e vínculo com sua conta de usuário do SIGUC.
- **Datas e horários** de uso do aplicativo.
- **O motivo**, quando uma coleta vai sem localização, sem foto ou sem alguma medição.

## O que fica só no seu aparelho

- **Sua posição na tela Campanha.** Para dizer qual ponto está mais perto, o app lê o GPS quando você abre essa tela. Essa
  leitura é usada na hora, não é gravada e não é enviada a ninguém. A primeira leitura só acontece se você tocar no botão que
  mostra o ponto mais perto.

## O que NÃO é feito

- **Você não é rastreado.** O app não acompanha o seu deslocamento nem lê a localização com a tela fechada.
- **Sua foto não é usada para reconhecimento facial.** Ela serve para comprovar o estado do ponto de coleta no momento da
  amostra, e nada além disso.
- **Se o GPS não pegar, o trabalho continua.** A coleta é salva do mesmo jeito, sem a localização do aparelho.

## Para que serve

Para comprovar **onde e quando** cada amostra foi coletada, compondo a série histórica de qualidade da água do Estado, que é
atribuição da SEMA-AC como órgão ambiental estadual. **Não serve para vigiar o seu deslocamento** fora de uma coleta.

## Seus direitos

Você pode pedir para ver, corrigir ou saber com quem seus dados são compartilhados. Fale com a coordenação do seu setor ou com
o Encarregado de Dados da SEMA-AC. O prazo de resposta é de 15 dias.
$MD$
  FROM lgpd_documentos d
 WHERE d.tipo = 'aviso_campo' AND d.app = 'agua'
   AND NOT EXISTS (SELECT 1 FROM lgpd_documento_versoes v WHERE v.documento_id = d.id AND v.versao = '1.1');

UPDATE lgpd_tratamentos SET observacoes = observacoes ||
  ' Migration 420: a tela Campanha do app lê a posição para dizer qual ponto está mais perto; essa leitura não é gravada nem enviada.'
 WHERE codigo = 'TRAT-018' AND strpos(observacoes, 'Migration 420') = 0;
