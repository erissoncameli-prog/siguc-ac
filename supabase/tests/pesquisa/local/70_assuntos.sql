-- Assuntos dos estudos (428).
DO $$
DECLARE e uuid; n int; j jsonb;
BEGIN
  PERFORM set_config('role', 'postgres', false);
  PERFORM confere((SELECT assuntos FROM pesquisa_estudos WHERE titulo LIKE 'Large and medium-sized mammals%') = '{mamiferos}', 'mamíferos pelo título');
  PERFORM confere((SELECT assuntos FROM pesquisa_estudos WHERE titulo LIKE 'Macrofungos da%Lago do Amap%') = '{}', 'nome da UC não vira assunto');
  PERFORM confere((SELECT assuntos FROM pesquisa_estudos WHERE titulo LIKE 'Birds and bats captured in a managed%') = '{aves,mamiferos,manejo}', 'um estudo pode ter vários');
  SELECT id INTO e FROM pesquisa_estudos WHERE ativo AND titulo LIKE 'Macrofungos da%';
  j := jsonb_build_object('id', e, 'titulo', 'Macrofungos de teste', 'autores', 'Autora', 'ucs', (SELECT to_jsonb(uc_ids) FROM pesquisa_estudos WHERE id = e));
  PERFORM eu(3); PERFORM pesq_estudo_salvar(j || '{"assuntos":["plantas","bambu","plantas"]}');
  PERFORM confere((SELECT x->'assuntos' = '["bambu","plantas"]' FROM jsonb_array_elements(pesquisa_banco_publico()->'estudos') x WHERE x->>'id' = e::text), 'salvo sem repetir e lido pelo público');
  PERFORM pesq_estudo_salvar(j); PERFORM confere((SELECT x->'assuntos' = '["bambu","plantas"]' FROM jsonb_array_elements(pesquisa_banco_publico()->'estudos') x WHERE x->>'id' = e::text), 'tela antiga não apaga');
  PERFORM pesq_estudo_salvar(j || '{"assuntos":[]}'); PERFORM confere((SELECT x->'assuntos' = '[]' FROM jsonb_array_elements(pesquisa_banco_publico()->'estudos') x WHERE x->>'id' = e::text), 'dá para tirar todos');
  PERFORM recusa(format('SELECT pesq_estudo_salvar(%L)', j || '{"assuntos":["cidade"]}'), 'assunto inválido');
  PERFORM eu(8); PERFORM recusa(format('SELECT pesq_estudo_salvar(%L)', j || '{"assuntos":["aves"]}'), 'só a equipe');
  PERFORM set_config('role', 'postgres', false);
END $$;
SELECT 'OK: ' || n || ' conferências' FROM t_ok;
