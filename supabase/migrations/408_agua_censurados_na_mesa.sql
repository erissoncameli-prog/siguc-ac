-- 408 — Água: a mesa grava o "<1" do laudo como valor abaixo do limite
--
-- `agua_coletas.censurados` (248) guarda de qual limite veio a metade gravada na coluna numérica,
-- mas agua_atualizar_coleta recusava o campo ("Campo não permitido"): a leitura do PDF gravava a
-- metade do limite sem marca nenhuma, como se fosse resultado medido.
--
-- Muda só a lista de colunas (mais 'censurados'). Assinatura, permissões e o resto do corpo são os
-- de produção; cliente que não envia o campo continua como estava.

CREATE OR REPLACE FUNCTION public.agua_atualizar_coleta(p_id uuid, p_campos jsonb, p_justificativa text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_permitidas text[] := ARRAY[
    'observacoes','data_coleta','hora_coleta','status','quarentena_motivo',
    'laboratorio_id','laudo_url',
    'temp_ar','temp_amostra','ph','od','turbidez','condutividade_eletrica',
    'dbo','nitrogenio_total','nitrogenio_amoniacal','nitratos','fosforo_total',
    'ortofosfato_dissolvido','solidos_dissolvidos_totais','solidos_suspensao_totais',
    'coliformes_termotolerantes','coliformes_totais','escherichia_coli',
    'alcalinidade_total','carbono_organico_total','cloreto',
    'condutividade_especifica','descarga_liquida',
    'origem_dados','data_recebimento_laboratorio','equipamento_id','censurados'
  ];
  v_col text;
BEGIN
  IF NOT pode_editar('agua') THEN
    RAISE EXCEPTION 'Sem permissão para editar dados de Qualidade da Água.';
  END IF;
  IF NOT agua_reauth_valida(5) THEN
    RAISE EXCEPTION 'REAUTH_NECESSARIA';
  END IF;
  IF char_length(btrim(COALESCE(p_justificativa,''))) < 20 THEN
    RAISE EXCEPTION 'Justificativa precisa de pelo menos 20 caracteres.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM agua_coletas WHERE id = p_id AND excluido_em IS NULL) THEN
    RAISE EXCEPTION 'Coleta não encontrada.';
  END IF;

  FOR v_col IN SELECT jsonb_object_keys(p_campos) LOOP
    IF NOT (v_col = ANY(v_permitidas)) THEN
      RAISE EXCEPTION 'Campo não permitido: %', v_col;
    END IF;
  END LOOP;

  PERFORM set_config('app.justificativa', p_justificativa, true);

  UPDATE agua_coletas t SET (
    observacoes, data_coleta, hora_coleta, status, quarentena_motivo,
    laboratorio_id, laudo_url,
    temp_ar, temp_amostra, ph, od, turbidez, condutividade_eletrica,
    dbo, nitrogenio_total, nitrogenio_amoniacal, nitratos, fosforo_total,
    ortofosfato_dissolvido, solidos_dissolvidos_totais, solidos_suspensao_totais,
    coliformes_termotolerantes, coliformes_totais, escherichia_coli,
    alcalinidade_total, carbono_organico_total, cloreto,
    condutividade_especifica, descarga_liquida,
    origem_dados, data_recebimento_laboratorio, equipamento_id, censurados
  ) = (
    SELECT
      observacoes, data_coleta, hora_coleta, status, quarentena_motivo,
      laboratorio_id, laudo_url,
      temp_ar, temp_amostra, ph, od, turbidez, condutividade_eletrica,
      dbo, nitrogenio_total, nitrogenio_amoniacal, nitratos, fosforo_total,
      ortofosfato_dissolvido, solidos_dissolvidos_totais, solidos_suspensao_totais,
      coliformes_termotolerantes, coliformes_totais, escherichia_coli,
      alcalinidade_total, carbono_organico_total, cloreto,
      condutividade_especifica, descarga_liquida,
      origem_dados, data_recebimento_laboratorio, equipamento_id, censurados
    FROM jsonb_populate_record(t, p_campos)
  )
  WHERE t.id = p_id;
END;
$function$;
