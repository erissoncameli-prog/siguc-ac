-- 423: o motorista vê os veículos e só o que é dele: viagens, abastecimentos, defeitos, conferências e as fotos que enviou.
-- Decisão do dono em 26/12/2026, no lugar da 418 (que abria o módulo inteiro, com dados dos colegas). As leituras próprias já
-- existiam por linha (motorista_id = eu); faltavam o veículo, sem o qual a placa e a lista de abastecimentos sumiam, e as fotos.

-- nivel_efetivo_calc volta ao corpo de antes da 418.
CREATE OR REPLACE FUNCTION nivel_efetivo_calc(p_usuario uuid, p_modulo_chave text, p_forcar_exige_lotacao boolean DEFAULT NULL::boolean)
RETURNS nivel_acesso LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $function$
DECLARE
  v_perfil  perfil_usuario;
  v_ativo   boolean;
  v_modulo  uuid;
  v_grupo   text;
  v_exige   boolean;
  v_nivel   nivel_acesso;
  v_cred    nivel_acesso;
  v_alcance nivel_acesso;
BEGIN
  SELECT perfil, ativo INTO v_perfil, v_ativo FROM usuarios WHERE id = p_usuario;
  IF v_perfil IS NULL OR v_ativo IS NOT TRUE THEN
    RETURN 'sem_acesso';
  END IF;

  IF v_perfil = 'super_admin' THEN
    RETURN 'editar';
  END IF;

  SELECT id, grupo, exige_lotacao INTO v_modulo, v_grupo, v_exige
    FROM modulos WHERE chave = p_modulo_chave AND ativo;
  IF v_modulo IS NULL THEN
    RETURN 'sem_acesso';
  END IF;

  IF p_forcar_exige_lotacao IS NOT NULL THEN
    v_exige := p_forcar_exige_lotacao;
  END IF;

  v_cred := credenciamento_vigente(p_usuario, p_modulo_chave);
  IF v_cred IS NOT NULL THEN
    RETURN LEAST(v_cred, teto_do_perfil(v_perfil));
  END IF;

  SELECT nivel INTO v_nivel FROM usuario_permissoes
   WHERE usuario_id = p_usuario AND modulo_id = v_modulo;
  IF FOUND THEN RETURN v_nivel; END IF;

  IF NOT v_exige THEN
    RETURN nivel_catalogo_perfil(v_perfil, v_modulo, v_grupo);
  END IF;

  v_alcance := alcance_por_lotacao(p_usuario, p_modulo_chave);
  IF v_alcance IS NULL THEN
    RETURN nivel_catalogo_perfil(v_perfil, v_modulo, v_grupo);
  END IF;

  RETURN LEAST(v_alcance, nivel_catalogo_perfil(v_perfil, v_modulo, v_grupo));
END;
$function$;
DROP FUNCTION IF EXISTS _frota_motorista_ativo(uuid);

-- A 183 tinha gravado a permissão do módulo inteiro para quem era motorista em julho (sem autor e sem motivo). Sai junto; a
-- trilha de auditoria guarda a linha. Permissão dada por uma pessoa não entra aqui.
DELETE FROM usuario_permissoes up USING modulos m
 WHERE m.id = up.modulo_id AND m.chave = 'frota' AND up.nivel = 'visualizar' AND up.concedido_por IS NULL AND up.motivo IS NULL
   AND EXISTS (SELECT 1 FROM frota_motoristas f WHERE f.usuario_id = up.usuario_id);

-- Veículos: quem está no cadastro de motoristas, inclusive de férias ou afastado (o histórico dele continua com a placa).
CREATE POLICY frota_veic_select_motorista ON frota_veiculos FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM frota_motoristas fm WHERE fm.usuario_id = auth.uid() AND fm.ativo AND fm.status <> 'inativo'));

-- Fotos que a própria pessoa enviou. O app também precisa disto para saber, depois de uma queda de rede, que a foto já subiu.
CREATE POLICY frota_fotos_proprias_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id IN ('frota-abastecimentos', 'frota-manutencao') AND owner_id = auth.uid()::text);
