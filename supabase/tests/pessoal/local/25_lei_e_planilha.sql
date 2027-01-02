-- Tabela de cargos e faixas da lei, cargo em comissão de quem é efetivo, auxílio, e a planilha de contratos. Continua do 20: 13 cuida, 1 é diretora, 7 é Super Admin.
CREATE FUNCTION simb(c text) RETURNS jsonb LANGUAGE sql AS $$ SELECT x FROM jsonb_array_elements(pessoal_quadro()->'simbolos') x WHERE x->>'codigo' = c $$;

-- ── a tabela ──
SELECT eu(13), ok(jsonb_array_length(pessoal_quadro()->'simbolos') = 33 AND (SELECT count(*) FROM servidor_simbolos) = 33, 'os 13 símbolos de cargo, as 9 faixas do auxílio e as 11 funções de confiança, sem repetir ao aplicar de novo');
SELECT ok(simb('CDAS-2')->>'valor' = '7167.93' AND simb('CDAS-2')->>'conferido' = 'false' AND simb('NES-1')->'valor' = 'null' AND simb('NES-1')->>'nota' LIKE '90%%' AND simb('ASE-6')->>'quem' = 'Secretário' AND simb('ASE-7')->>'quem' = 'Governo do Estado' AND simb('CDAE-3')->>'uso' = 'Diretoria' AND simb('FCPE-11')->>'valor' = '2500.00', 'nasce a conferir; o que a lei diz em porcentagem fica sem valor em reais');
SELECT eu(1), ok(simb('ASE-1') IS NOT NULL, 'a diretora lê a tabela'), recusa('SELECT pessoal_simbolos(''{"desde":"2027-01-06","linhas":[{"codigo":"ASE-1","valor":"1"}]}'')', 'e não muda', 'Só quem cuida');
SELECT eu(13), recusa('SELECT pessoal_simbolos(''{"linhas":[{"codigo":"ASE-1","valor":"1"}]}'')', 'valor sem data', 'desde quando'), recusa('SELECT pessoal_simbolos(''{"desde":"2027-01-06","conferido":true,"linhas":[{"codigo":"ASE-1","valor":"1"}]}'')', 'conferido sem dizer a lei', 'qual lei'),
  recusa('SELECT pessoal_simbolos(''{"desde":"2027-01-06","linhas":[{"codigo":"CD 1/2","valor":"1"}]}'')', 'símbolo fora do formato', 'Confira o símbolo'), recusa('SELECT pessoal_simbolos(''{"desde":"2027-01-06","linhas":[{"codigo":"FG-1","valor":"1"}]}'')', 'símbolo novo sem nome', 'Diga o nome'),
  recusa('SELECT pessoal_simbolos(''{"desde":"2027-01-06","linhas":[]}'')', 'nada para gravar', 'Nenhum valor');
SELECT ok(pessoal_simbolos('{"desde":"2027-01-06","conferido":true,"fonte":"Lei Complementar nº 0/2026","linhas":[{"codigo":"CDAS-2","valor":"7000"},{"codigo":"nes-1","valor":"9000.50"},{"codigo":"FG-1","especie":"efetivo","grupo":"Função gratificada","valor":"300"}]}') = 3, 'confere e completa');
SELECT ok(simb('CDAS-2')->>'valor' = '7000.00' AND simb('CDAS-2')->>'conferido' = 'true' AND simb('NES-1')->'nota' = 'null' AND simb('NES-1')->>'uso' = 'Secretário' AND simb('NES-1')->>'valor' = '9000.50' AND simb('FG-1')->>'grupo' = 'Função gratificada' AND (SELECT count(*) FROM servidor_simbolos WHERE codigo = 'CDAS-2') = 1, 'mesma data corrige a linha');
SELECT pessoal_simbolos('{"desde":"2099-01-01","fonte":"Lei futura","linhas":[{"codigo":"CDAS-2","valor":"8000"}]}');
SELECT ok((_pes_simbolo('cdas-2', '2027-02-01')).valor = 7000 AND (_pes_simbolo('CDAS-2', '2099-06-01')).valor = 8000 AND (_pes_simbolo('CDAS-2', '2026-12-01')).valor = 7000 AND (_pes_simbolo('XX-1', '2027-02-01')).codigo IS NULL, 'reajuste vale na data dele; antes da lei, mostra o que vai valer');

-- ── efetivo em cargo em comissão ──
SELECT recusa(format('SELECT pessoal_funcao(%L)', jsonb_build_object('servidor', p(8), 'especie', 'comissao', 'nome', 'Assessor')), 'terceirizado em cargo em comissão', 'efetivo ou cedido'), recusa(format('SELECT pessoal_funcao(%L)', jsonb_build_object('servidor', p(4), 'especie', 'comissao')), 'cargo sem nome', 'o cargo'),
  recusa(format('SELECT pessoal_funcao(%L)', jsonb_build_object('servidor', p(4), 'especie', 'bico')), 'espécie que não existe', 'Diga se é'), recusa(format('SELECT pessoal_funcao(%L)', jsonb_build_object('servidor', p(4), 'especie', 'comissao', 'nome', 'Assessor', 'recebe', 'tudo')), 'como recebe fora da lista', 'Como recebe');
SELECT pessoal_funcao(jsonb_build_object('servidor', p(4), 'especie', 'comissao', 'nome', 'Assessora', 'simbolo', 'cdas-2', 'recebe', 'efetivo', 'valor', '123', 'desde', '2026-12-01'));
SELECT ok(f->'vinculo'->>'tipo' = 'efetivo' AND f->'comissoes'->0->>'simbolo' = 'CDAS-2' AND f->'comissoes'->0->>'recebe' = 'efetivo' AND f->'comissoes'->0->'valor' = 'null' AND f->'comissoes'->0->'tabela' = 'null', 'continua efetivo, com o cargo ao lado, e o salário não é guardado nem mostrado') FROM pessoal_ficha(p(4)) f;
SELECT ok(falta('Gilda Rocha') LIKE '%Falta o ato de nomeação: Assessora%', 'sem o ato, é cobrado');
SELECT pessoal_funcao(jsonb_build_object('servidor', p(4), 'id', pessoal_ficha(p(4))->'comissoes'->0->>'id', 'especie', 'comissao', 'nome', 'Assessora', 'simbolo', 'CDAS-2', 'portaria', 'Decreto nº 1/2026', 'desde', '2026-12-01', 'observacao', 'anotação interna'));
SELECT ok(coalesce(falta('Gilda Rocha'), '') NOT LIKE '%ato de nomeação%', 'com o ato, não');
SELECT recusa(format('SELECT pessoal_funcao(%L)', jsonb_build_object('servidor', p(4), 'id', pessoal_ficha(p(4))->'comissoes'->0->>'id', 'especie', 'gratificacao', 'nome', 'Troca')), 'um cargo não vira gratificação', 'não está mais na ficha');

-- ── auxílio da lei ──
SELECT pessoal_funcao(jsonb_build_object('servidor', p(4), 'especie', 'gratificacao', 'nome', 'qualquer', 'simbolo', 'ase-2', 'valor', '9999', 'portaria', 'Portaria nº 5/2027', 'desde', '2026-12-02'));
SELECT ok(g->>'nome' = 'Auxílio de Serviço Especial' AND g->>'simbolo' = 'ASE-2' AND g->'valor' = 'null' AND g->'tabela' = '{"valor": 606.41, "conferido": false}', 'nome e valor vêm da tabela, com o aviso de que falta conferir') FROM (SELECT pessoal_ficha(p(4))->'gratificacoes'->0 AS g) z;
SELECT recusa(format('SELECT pessoal_funcao(%L)', jsonb_build_object('servidor', p(4), 'especie', 'gratificacao', 'simbolo', 'ASE-5')), 'duas faixas ao mesmo tempo', 'Já recebe o ASE-2');
SELECT pessoal_funcao(jsonb_build_object('servidor', p(4), 'especie', 'gratificacao', 'nome', 'Insalubridade', 'valor', '200'));
SELECT ok(pessoal_funcao(jsonb_build_object('servidor', p(4), 'especie', 'gratificacao', 'simbolo', 'FCPE-3')) IS NOT NULL, 'auxílio e função de confiança podem andar juntos'); DELETE FROM servidor_funcoes WHERE simbolo = 'FCPE-3';
SELECT ok(jsonb_array_length(f->'gratificacoes') = 2 AND EXISTS (SELECT 1 FROM jsonb_array_elements(f->'gratificacoes') g WHERE g->>'nome' = 'Insalubridade' AND g->>'valor' = '200.00' AND g->'tabela' = 'null'), 'outra gratificação entra com o nome e o valor dela') FROM pessoal_ficha(p(4)) f;
SELECT pessoal_gratificacao_fim((SELECT id FROM servidor_funcoes WHERE simbolo = 'ASE-2'), '2026-12-20', 'Mudou de faixa'), pessoal_gratificacao_fim((SELECT id FROM servidor_funcoes WHERE especie = 'comissao'), '2026-12-20', 'Exonerada');
SELECT pessoal_funcao(jsonb_build_object('servidor', p(4), 'especie', 'gratificacao', 'simbolo', 'ASE-5', 'desde', '2026-12-21', 'observacao', 'anotação interna'));
SELECT ok(f->'comissoes' = '[]' AND jsonb_array_length(f->'terminadas') = 2 AND jsonb_array_length(f->'gratificacoes') = 2, 'o que terminou fica guardado') FROM pessoal_ficha(p(4)) f;
SELECT eu(4); SELECT ok(m ? 'comissoes' AND m::text NOT LIKE '%anotação%', 'em Meus dados, sem as anotações') FROM pessoal_minha() m;

-- ── planilha de contratos ──
SELECT eu(1), recusa('SELECT pessoal_importar_contratos(''[{"empresa":"X Ltda","numero":"1/2026"}]'')', 'diretora não importa contratos', 'Só quem cuida');
SELECT eu(13), ok(pessoal_importar_contratos('[
  {"empresa":"Serviços Exemplo","numero":"015/2024","fonte":"Fundo 200","valor_global":"5000000.10","valor_mensal":"9200","inicio":"2026-10-23","fim":"2027-10-23","postos":[{"nome":"Tecnólogo","quantidade":2,"salario":"2000","custo":"4000"},{"nome":"Auxiliar","quantidade":1,"salario":"900","custo":null}]},
  {"empresa":"ASSEIO BOM","numero":"4/2026","fonte":"Tesouro","postos":[{"nome":"SERVENTE","quantidade":5,"salario":"1700","custo":"4600"}]}]') = '{"novos": 1, "postos": 3, "contratos": 2}', 'um contrato novo e um que já existia');
SELECT ok(c->>'valor_global' = '5000000.10' AND c->>'fonte' = 'Fundo 200' AND jsonb_array_length(c->'postos') = 2 AND posto('Tecnólogo', '015/2024')->>'valor_desde' = '2026-10-23', 'com fonte, valores, postos e a data em que valem') FROM contrato('015/2024') c;
SELECT ok(contrato('4/2026')->>'empresa' = 'Asseio Bom' AND contrato('4/2026')->>'fonte' = 'Tesouro' AND contrato('4/2026')->>'inicio' = '2026-06-01' AND posto('Servente', '4/2026')->>'quantidade' = '5' AND jsonb_array_length(contrato('4/2026')->'postos') = 1 AND jsonb_array_length(posto('Servente', '4/2026')->'valores') = 1, 'o que existia ganha só o que a planilha traz');
SELECT pessoal_importar_contratos('[{"empresa":"serviços  exemplo","numero":"15/2024 (aditivo)","inicio":"2026-10-23","postos":[{"nome":"Tecnólogo","quantidade":2,"salario":"2000","custo":"4000"},{"nome":"Auxiliar","quantidade":1,"custo":"1900"}]}]');
SELECT ok((SELECT count(*) FROM terc_contratos WHERE _terc_numero(numero) = '15/2024') = 1 AND jsonb_array_length(posto('Tecnólogo', '015/2024')->'valores') = 1 AND posto('Auxiliar', '015/2024')->>'salario' = '900.00' AND posto('Auxiliar', '015/2024')->>'custo' = '1900.00', 'repetir não duplica: 015/2024 e 15/2024 são o mesmo, e o custo que faltava entra');
SELECT recusa('SELECT pessoal_contrato(''{"empresa":"Serviços Exemplo","numero":"Nº 15/2024"}'')', 'o mesmo contrato escrito de outro jeito', 'já está cadastrado');
SELECT recusa('SELECT pessoal_importar_contratos(''[{"empresa":"Entra Não","numero":"9/2026"},{"empresa":"Ruim","numero":"8/2026","postos":[{"nome":"Vigia","quantidade":0}]}]'')', 'posto sem ninguém', 'quantas pessoas'); SELECT ok(contrato('9/2026') IS NULL, 'e nada fica pela metade');
SELECT ok(_terc_numero('Contrato nº 091/2024 - sede') = '91/2024' AND _terc_numero('sem número') = 'sem numero' AND _terc_numero('CT-5') <> _terc_numero('CT-6'), 'número do contrato comparado do jeito certo');
DO $$ BEGIN RAISE NOTICE 'TUDO CERTO'; END $$;
