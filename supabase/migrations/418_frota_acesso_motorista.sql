-- 418: motorista ativo da Frota vê o módulo Frota (só ver). Decisão do dono em 26/12/2026.
-- A 183 gravou essa permissão uma vez, pessoa a pessoa: motorista cadastrado depois, ou lotado fora do transporte, ficava sem ver
-- a placa e os abastecimentos no app. Agora quem diz é o cadastro de motoristas, na hora: ativo vê; inativo, afastado ou de férias
-- volta ao acesso normal dele. Linha em usuario_permissoes (inclusive sem_acesso, bloqueio de propósito) e credenciamento seguem mandando.

CREATE OR REPLACE FUNCTION _frota_motorista_ativo(p_usuario uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM frota_motoristas WHERE usuario_id = p_usuario AND ativo AND status = 'ativo')
$$;
REVOKE ALL ON FUNCTION _frota_motorista_ativo(uuid) FROM PUBLIC, anon, authenticated;

-- Corpo de produção (267), com a regra do motorista só no fim: nunca diminui o acesso de ninguém e só vale para 'frota'.
CREATE OR REPLACE FUNCTION nivel_efetivo_calc(p_usuario uuid, p_modulo_chave text, p_forcar_exige_lotacao boolean DEFAULT NULL::boolean)
RETURNS nivel_acesso LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_perfil  perfil_usuario;
  v_ativo   boolean;
  v_modulo  uuid;
  v_grupo   text;
  v_exige   boolean;
  v_nivel   nivel_acesso;
  v_cred    nivel_acesso;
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

  v_nivel := nivel_catalogo_perfil(v_perfil, v_modulo, v_grupo);
  IF v_exige THEN
    v_nivel := LEAST(alcance_por_lotacao(p_usuario, p_modulo_chave), v_nivel);   -- LEAST ignora NULL: módulo sem dono cai no catálogo
  END IF;

  IF p_modulo_chave = 'frota' AND v_nivel = 'sem_acesso' AND _frota_motorista_ativo(p_usuario) THEN
    RETURN 'visualizar';
  END IF;
  RETURN v_nivel;
END;
$$;

-- A situação do motorista agora decide acesso: quem muda é quem edita a Frota, não o próprio motorista.
CREATE OR REPLACE FUNCTION frota_motorista_situacao() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() = OLD.usuario_id AND (NEW.ativo, NEW.status) IS DISTINCT FROM (OLD.ativo, OLD.status) AND NOT pode_editar('frota') THEN
    RAISE EXCEPTION 'A situação do motorista é alterada pelo setor de transporte';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION frota_motorista_situacao() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER trg_frota_mot_situacao BEFORE UPDATE OF ativo, status ON frota_motoristas
  FOR EACH ROW EXECUTE FUNCTION frota_motorista_situacao();
