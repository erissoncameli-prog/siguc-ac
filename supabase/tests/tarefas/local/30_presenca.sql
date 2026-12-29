-- Migrations 451 e 457: lista de presença, no modelo de papel da SEMA. Usa as peças do 10 e do 20.
\set ON_ERROR_STOP 1
TRUNCATE notificacoes;
CREATE FUNCTION tok(k text) RETURNS text LANGUAGE sql AS $$ SELECT token FROM presenca_listas WHERE tarefa_id = c(k) $$;
CREATE FUNCTION pres(k text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN d(k)->'presenca'; END $$;
CREATE FUNCTION nomes(k text) RETURNS text LANGUAGE sql AS $$ SELECT string_agg(x->>'nome', ', ') FROM jsonb_array_elements(pres(k)->'lista') x $$;
CREATE FUNCTION assina(k text, mais jsonb) RETURNS void LANGUAGE sql AS $$ SELECT presenca_publica_assinar(tok(k), '{"nome": "Ana Paula", "de_onde": "Comunidade São Francisco", "compartilha": true, "autorizacao": 1}'::jsonb || mais) $$;

-- ── portas ──
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT relname, relrowsecurity FROM pg_class WHERE relname ~ '^presenca' AND relkind = 'r' LOOP
    PERFORM ok(r.relrowsecurity AND NOT has_table_privilege('anon', r.relname, 'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('authenticated', r.relname, 'SELECT,INSERT,UPDATE,DELETE'), 'tabela fechada: ' || r.relname);
  END LOOP;
  PERFORM ok((SELECT array_agg(proname::text ORDER BY proname) FROM pg_proc WHERE proname ~ '^_?presenca' AND has_function_privilege('anon', oid, 'EXECUTE')) = ARRAY['presenca_publica', 'presenca_publica_assinar'], 'o visitante só executa as duas da página do QR');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname LIKE '\_presenca\_%' AND has_function_privilege('authenticated', oid, 'EXECUTE')), 'peças internas fechadas');
  PERFORM ok(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname ~ '^_?presenca' AND NOT coalesce(array_to_string(proconfig, ',') LIKE '%search_path%', false)), 'search_path fixo em todas');
  PERFORM ok((SELECT string_agg(attname, ',' ORDER BY attnum) FROM pg_attribute WHERE attrelid = 'presenca_perfis'::regclass AND attnum > 0) = 'id,tarefa_id,genero,raca,idade', 'o perfil não tem nome, hora nem ligação com a assinatura');
END $$;

-- ── abre e fecha ──
SELECT eu(3), reuniao('p1', daqui(30), '{4,6}'), ok(NOT EXISTS (SELECT 1 FROM presenca_listas WHERE tarefa_id = c('eu')), 'tarefa comum não tem lista');
SELECT ok(pres('p1')->>'estado' = 'antes' AND (pres('p1')->>'gere')::boolean AND pres('p1')->>'token' = tok('p1'), 'a reunião nasce com a lista; antes da hora, fechada');
SELECT ok(d('eu')->'presenca' = 'null', 'e a ficha da tarefa não a mostra');
SELECT eu(0), ok(presenca_publica('nada')->>'estado' = 'nao_achou', 'QR inventado não acha nada'), ok(presenca_publica(tok('p1')) @> '{"estado": "antes", "titulo": "Reunião p1"}' AND NOT presenca_publica(tok('p1')) ? 'perfil', 'antes da hora, a página só diz quando abre');
SELECT recusa($$SELECT assina('p1', '{}')$$, 'fechada', 'não assina antes');
SELECT eu(3), recusa($$SELECT presenca_incluir(c('p1'), '{"nome": "Ana Paula", "de_onde": "Ufac"}')$$, '15 minutos antes', 'nem quem organiza inclui antes');

-- ── perguntas opcionais ──
SELECT eu(6), recusa($$SELECT presenca_perguntas(c('p1'), true, true)$$, 'quem organiza', 'participante não muda as perguntas'), ok(pres('p1')->'token' = 'null' AND NOT (pres('p1')->>'gere')::boolean, 'nem recebe o QR');
SELECT eu(3), ok((pres('p1')->>'perfil')::boolean AND NOT (pres('p1')->>'imagem')::boolean, 'o perfil já vem ligado; a imagem, não');
SELECT presenca_perguntas(c('p1'), true, true), passou('p1', 0.2), ok(pres('p1')->>'estado' = 'aberta', '12 minutos antes, aberta');
SELECT eu(0), ok(presenca_publica(tok('p1')) @> '{"estado": "aberta", "perfil": true, "imagem": true, "termo": {"versao": 1}, "autorizacao": {"versao": 1}}', 'a página recebe o que perguntar');
CREATE FUNCTION tudo(q text) RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('imagem', true, 'termo', 1, 'compartilha', true, 'autorizacao', 1, 'genero', q, 'raca', 'parda', 'idade', '30_50') $$;
SELECT recusa($$SELECT assina('p1', tudo('mulher_cis') - 'imagem')$$, 'uso da sua imagem', 'imagem é escolha explícita'),
  recusa($$SELECT assina('p1', tudo('mulher_cis') || '{"termo": 9}')$$, 'termo de uso de imagem mudou', 'com o termo que a pessoa leu'),
  recusa($$SELECT assina('p1', tudo('mulher_cis') || '{"compartilha": null}')$$, 'compartilhar os seus dados', 'compartilhar também é escolha explícita'),
  recusa($$SELECT assina('p1', tudo('mulher_cis') || '{"autorizacao": 9}')$$, 'texto da autorização mudou', 'com o texto que a pessoa leu'),
  recusa($$SELECT assina('p1', tudo('mulher_cis') - 'raca')$$, 'Prefiro não dizer', 'perfil completo, ou "prefiro não dizer"'),
  recusa($$SELECT assina('p1', tudo('mulher'))$$, 'Prefiro não dizer', 'opção que não existe no modelo não entra'),
  recusa($$SELECT assina('p1', tudo('mulher_cis') || '{"nome": "Ana"}')$$, 'nome e o sobrenome', 'só o primeiro nome não vale'),
  recusa($$SELECT assina('p1', tudo('mulher_cis') || '{"de_onde": ""}')$$, 'lotação', 'precisa dizer a lotação'),
  recusa($$SELECT assina('p1', tudo('mulher_cis') || '{"email": "ana.exemplo"}')$$, 'Confira o e-mail', 'e-mail pela metade'),
  recusa($$SELECT assina('p1', tudo('mulher_cis') || '{"telefone": "9999"}')$$, 'Confira o telefone', 'telefone pela metade');
SELECT assina('p1', tudo('mulher_cis') || '{"telefone": "68 99999-0000", "email": " Ana@Exemplo.invalid "}'), recusa($$SELECT assina('p1', tudo('mulher_cis') || '{"nome": "ANA  PÁULA"}')$$, 'Já há uma presença', 'a mesma pessoa não assina duas vezes, com ou sem acento');
SELECT assina('p1', tudo('homem_trans') || '{"nome": "gilda ROCHA", "imagem": false, "compartilha": false, "telefone": "68 98888-0000"}');
SELECT ok((SELECT usuario_id = p(4) FROM presenca_assinaturas WHERE chave = 'gilda rocha'), 'participante que assina pelo QR é reconhecido');
SELECT ok((SELECT num_nonnulls(genero, raca, idade) = 0 AND compartilha_versao = 1 FROM presenca_assinaturas WHERE chave = 'gilda rocha') AND (SELECT string_agg(genero, ',') FROM presenca_perfis WHERE tarefa_id = c('p1')) = 'homem_trans', 'quem não autoriza: a resposta fica guardada sem o nome');
SELECT ok((SELECT genero = 'mulher_cis' AND raca = 'parda' AND idade = '30_50' AND email = 'ana@exemplo.invalid' FROM presenca_assinaturas WHERE chave = 'ana paula'), 'quem autoriza: ao lado do nome, como no papel');
SELECT recusa($$UPDATE presenca_assinaturas SET genero = 'outro', raca = 'parda', idade = '18_29' WHERE chave = 'gilda rocha'$$, 'presenca_perfil_so_autorizado', 'nem direto na tabela dá para ligar a resposta a quem não autorizou');

-- ── com conta ──
UPDATE usuarios SET email = 'bia@exemplo.invalid' WHERE id = p(6);
SELECT eu(4), recusa($$SELECT presenca_assinar(c('p1'), tudo('mulher_cis'))$$, 'Já há uma presença', 'quem assinou pelo QR não assina de novo na ficha'), ok((pres('p1')->>'assinei')::boolean AND pres('p1')->'meu' = 'null', 'e a ficha diz que já assinou');
SELECT eu(6), ok(pres('p1')->'meu' @> '{"email": "bia@exemplo.invalid", "genero": null}', 'com conta, o e-mail vem do cadastro'), recusa($$SELECT presenca_assinar(c('p1'), tudo('mulher_cis') - 'compartilha')$$, 'compartilhar os seus dados', 'com conta, as mesmas perguntas');
SELECT presenca_assinar(c('p1'), tudo('mulher_cis') || '{"nome": "Outra Pessoa", "de_onde": "Lugar", "email": "bia@exemplo.invalid", "telefone": "(68) 97777-0000"}');
SELECT ok(nomes('p1') = 'Ana Paula, Bia Castro, gilda ROCHA', 'quem tem conta assina com o próprio nome, venha o que vier'), ok((SELECT de_onde FROM presenca_assinaturas WHERE usuario_id = p(6)) = 'DEBIO', 'e com o próprio setor');
SELECT ok(pres('p1')->'lista'->0 ? 'de_onde' AND NOT pres('p1')->'lista'->0 ?| ARRAY['email', 'telefone', 'compartilha', 'genero'] AND pres('p1')->'totais' = 'null', 'participante vê nome e lotação; contato, autorização e perfil, não');
SELECT eu(2), recusa($$SELECT presenca_assinar(c('p1'), tudo('homem_cis'))$$, 'não está na lista', 'a chefia que não foi não assina');
SELECT eu(3), ok(pres('p1')->'lista'->0 @> '{"telefone": "68 99999-0000", "email": "ana@exemplo.invalid", "compartilha": "sim"}' AND pres('p1')->'lista'->2 @> '{"telefone": "68 98888-0000", "compartilha": "nao", "imagem": "nao"}', 'quem organiza vê contato e autorizações, de todos');
SELECT ok(NOT pres('p1')->'lista'->0 ?| ARRAY['genero', 'raca', 'idade'], 'cor, idade e gênero de cada um não vêm para a tela, só para o arquivo');
SELECT ok(pres('p1')->'totais' @> '{"n": 2, "fora": 1, "genero": {"mulher_cis": 2}}' AND NOT pres('p1')->'totais'->'genero' ? 'homem_trans', 'a resposta de quem não autorizou fica fora dos totais, e a tela diz quantas');
SELECT recusa($$SELECT presenca_perguntas(c('p1'), false, false)$$, 'já assinou', 'as perguntas não mudam depois da primeira assinatura');
SELECT presenca_incluir(c('p1'), '{"nome": "Seu Raimundo Nonato", "de_onde": "Ramal do Aquiri", "email": "", "compartilha": "", "genero": "", "raca": "", "idade": ""}');
SELECT ok(pres('p1')->'lista'->3 @> '{"nome": "Seu Raimundo Nonato", "origem": "manual", "convidado": false, "imagem": null, "compartilha": null}' AND pres('p1')->'totais' @> '{"n": 2, "fora": 1}', 'quem está sem celular entra só com o nome e a lotação');
SELECT presenca_incluir(c('p1'), '{"nome": "Dona Zefa Lima", "de_onde": "Ramal do Aquiri", "compartilha": "true", "raca": "preta"}');
SELECT ok((SELECT raca = 'preta' AND genero = 'nao_disse' AND idade = 'nao_disse' AND compartilha_versao IS NULL FROM presenca_assinaturas WHERE chave = 'dona zefa lima'), 'passada do papel: o que ela não marcou é "não disse"');
SELECT ok(pres('p1')->'faltaram' = '["Tiago Melo"]', 'quem foi chamado e não assinou'), ok(presenca_contagem(c('p1')) = 5, 'contagem do QR');
SELECT eu(6), ok(presenca_contagem(c('p1')) IS NULL, 'a contagem é de quem organiza');
-- menor de idade: diz sim, conta como não
SELECT eu(0), assina('p1', tudo('homem_cis') || '{"nome": "Pedro Menino Lima", "idade": "menos_18"}'), assina('p1', (tudo('mulher_cis') || '{"nome": "Lara Menina Lima", "idade": "menos_18"}') - 'compartilha' - 'imagem');
SELECT ok((SELECT bool_and(NOT compartilha AND NOT imagem AND idade IS NULL) FROM presenca_assinaturas WHERE chave LIKE '% lima' AND chave NOT LIKE 'dona%'), 'menor de 18 não autoriza sozinho, e a idade não fica ao lado do nome');
SELECT eu(3), recusa($$INSERT INTO presenca_assinaturas (tarefa_id, nome, chave, de_onde, origem, compartilha, genero, raca, idade) VALUES (c('p1'), 'Teste Teste', 'x', 'xx', 'qr', true, 'outro', 'parda', 'menos_18')$$, 'idade_check', 'nem direto na tabela');
-- quem não autorizou só entra nos totais com 5 ou mais E a lista fechada
SELECT eu(0), assina('p1', tudo('mulher_cis') || '{"nome": "Rosa Lima", "compartilha": false}'), eu(3), ok(pres('p1')->'totais' @> '{"n": 3, "fora": 4}', 'com 4, ficam de fora');
SELECT eu(0), assina('p1', tudo('outro') || '{"nome": "Lia Moura", "raca": "indigena", "compartilha": false}'), eu(3), ok(pres('p1')->'totais' @> '{"n": 3, "fora": 5}', 'com 5 e a lista aberta, também: daria para ver de quem é a última');
SELECT presenca_lista(c('p1'), 'encerrar'), ok(pres('p1')->'totais' @> '{"n": 8, "fora": 0, "genero": {"mulher_cis": 4, "homem_cis": 1, "homem_trans": 1, "outro": 1, "nao_disse": 1}, "raca": {"parda": 6, "preta": 1, "indigena": 1}, "idade": {"30_50": 5, "menos_18": 2, "nao_disse": 1}}', 'fechada e com 5, entram nos totais'), presenca_lista(c('p1'), 'reabrir');

-- ── corrigir, encerrar, reabrir, baixar ──
SELECT recusa($$SELECT presenca_corrigir((SELECT id FROM presenca_assinaturas WHERE chave = 'rosa lima'), 'tirar', '')$$, 'motivo', 'tirar nome pede o motivo');
SELECT presenca_corrigir((SELECT id FROM presenca_assinaturas WHERE chave = 'rosa lima'), 'tirar', 'Assinou na reunião errada');
SELECT ok(nomes('p1') NOT LIKE '%Rosa%' AND d('p1')->'historico'->0->>'texto' = 'tirou "Rosa Lima" da lista de presença' AND EXISTS (SELECT 1 FROM presenca_assinaturas WHERE chave = 'rosa lima' AND NOT ativo), 'sai da lista, fica no histórico, nada é apagado');
SELECT presenca_corrigir((SELECT id FROM presenca_assinaturas WHERE chave = 'ana paula'), 'imagem', 'Pediu por telefone'), recusa($$SELECT presenca_corrigir((SELECT id FROM presenca_assinaturas WHERE chave = 'gilda rocha'), 'imagem', 'Pediu por telefone')$$, 'Não há autorização', 'só se retira o que foi dado');
SELECT ok(pres('p1')->'lista'->0->>'imagem' = 'retirada', 'autorização de imagem retirada');
SELECT recusa($$SELECT presenca_corrigir((SELECT id FROM presenca_assinaturas WHERE chave = 'gilda rocha'), 'compartilhar', 'Pediu por telefone')$$, 'Não há autorização', 'nem de compartilhar');
SELECT presenca_corrigir((SELECT id FROM presenca_assinaturas WHERE chave = 'bia castro'), 'compartilhar', 'Pediu por telefone');
SELECT ok(pres('p1')->'lista'->1->>'compartilha' = 'retirada' AND (SELECT genero IS NULL FROM presenca_assinaturas WHERE usuario_id = p(6)) AND (SELECT count(*) FROM presenca_perfis WHERE tarefa_id = c('p1')) = 6, 'retirou a de compartilhar: a resposta sai de perto do nome e só conta nos totais');
SELECT presenca_lista(c('p1'), 'encerrar'), ok(pres('p1')->>'estado' = 'encerrada', 'encerrar'), eu(0), recusa($$SELECT assina('p1', tudo('homem_cis') || '{"nome": "Beto Silva"}')$$, 'fechada', 'encerrada não recebe');
SELECT eu(3), presenca_lista(c('p1'), 'reabrir'), ok(pres('p1')->>'estado' = 'aberta', 'reabrir por 2 horas');
SELECT passou('p1', -5), ok(pres('p1')->>'estado' = 'aberta', 'reaberta vale mesmo depois do fim'), presenca_lista(c('p1'), 'encerrar');
SELECT eu(6), recusa($$SELECT presenca_exportar(c('p1'), 'pdf')$$, 'quem organiza', 'participante não baixa'), eu(3);
SELECT ok(presenca_exportar(c('p1'), 'pdf')->>'exportado_por' = 'Tiago Melo', 'quem organiza baixa');
CREATE TABLE baixada AS SELECT x FROM jsonb_array_elements(presenca_exportar(c('p1'), 'pdf')->'presenca'->'lista') x;
SELECT ok((SELECT x @> '{"telefone": "68 99999-0000", "email": "ana@exemplo.invalid", "raca": "parda", "idade": "30_50", "genero": "mulher_cis"}' FROM baixada WHERE x->>'nome' = 'Ana Paula'), 'no arquivo, a linha de quem autorizou vai completa');
SELECT ok((SELECT count(*) = 6 AND NOT bool_or(x ?| ARRAY['telefone', 'email', 'raca', 'idade', 'genero']) FROM baixada WHERE x->>'compartilha' IS DISTINCT FROM 'sim'), 'dos outros, nem o contato sai do banco');
SELECT ok(d('p1')->'historico'->0->>'texto' = 'baixou a lista de presença em PDF', 'e fica no histórico');
SELECT tarefa_situacao(c('p1'), 'concluir', 'Fechamos o calendário.'), presenca_incluir(c('p1'), '{"nome": "Dona Maria Alves", "de_onde": "Ramal"}'), ok(nomes('p1') LIKE '%Dona Maria%', 'a lista de papel pode ser passada a limpo depois');
SELECT reuniao('p2', daqui(0.1), '{4,6}'), presenca_perguntas(c('p2'), false, false), eu(0), assina('p2', '{"genero": "outro", "raca": "parda", "idade": "18_29"}'), eu(3);
SELECT ok(jsonb_array_length(pres('p2')->'lista') = 1 AND pres('p2')->'termo' = 'null' AND pres('p2')->'totais' = 'null' AND (SELECT genero IS NULL FROM presenca_assinaturas WHERE tarefa_id = c('p2')) AND NOT EXISTS (SELECT 1 FROM presenca_perfis WHERE tarefa_id = c('p2')), 'perfil desligado: bastam nome, lotação e autorização, e resposta mandada assim mesmo não é guardada');
SELECT eu(6), ok(pres('p2')->'meu' @> '{"email": "bia@exemplo.invalid", "telefone": null, "genero": null}', 'autorização retirada não volta preenchida na lista seguinte'), presenca_assinar(c('p2'), '{"compartilha": true, "autorizacao": 1, "telefone": "(68) 96666-0000"}');
SELECT eu(3), reuniao('p3', daqui(0.1), '{6}'), eu(6), ok(pres('p3')->'meu' @> '{"telefone": "(68) 96666-0000"}' AND NOT pres('p3')->'meu' ? 'compartilha', 'o que a pessoa autorizou na última vem preenchido; a autorização, não'), eu(3);
SELECT tarefa_situacao(c('p2'), 'cancelar', 'Choveu muito'), recusa($$SELECT presenca_lista(c('p2'), 'reabrir')$$, 'cancelada', 'reunião cancelada não reabre a lista'), eu(0), recusa($$SELECT assina('p2', '{"nome": "Beto Silva"}')$$, 'fechada', 'nem recebe assinatura');
SELECT 'TUDO CERTO';
