-- Migration 397. Produção, transação desfeita no fim (termina sempre com erro: "OK" = passou). Só casos de RECUSA para
-- zerar_registros_campo: nunca chamar aqui com super_admin.
DO $$
DECLARE v_quem uuid;
BEGIN
  FOREACH v_quem IN ARRAY ARRAY[gen_random_uuid(), (SELECT id FROM usuarios WHERE ativo AND perfil = 'brigadista' LIMIT 1)] LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_quem, 'role', 'authenticated')::text, true);
    BEGIN PERFORM zerar_registros_campo(); RAISE EXCEPTION 'falhou zerar';
    EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Acesso negado%' THEN RAISE; END IF; END;
    BEGIN PERFORM confirmar_fauna_especie(gen_random_uuid()); RAISE EXCEPTION 'falhou fauna';
    EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Apenas biólogo%' THEN RAISE; END IF; END;
  END LOOP;
  PERFORM set_config('request.jwt.claims', json_build_object('sub',
    (SELECT id FROM usuarios WHERE ativo AND perfil = 'super_admin' LIMIT 1), 'role', 'authenticated')::text, true);
  BEGIN PERFORM confirmar_fauna_especie(gen_random_uuid());
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Registro de fauna não encontrado%' THEN RAISE; END IF; END;
  RAISE EXCEPTION 'OK (nada gravado)';
END $$;
