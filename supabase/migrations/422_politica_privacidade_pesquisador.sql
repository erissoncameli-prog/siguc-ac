-- 422: Política de Privacidade da Área do Pesquisador (v1.0) e correção do registro de tratamento TRAT-012.
-- Bases legais, fontes, repositórios consultados e pontos para o Jurídico: docs/pesquisa/privacidade.md.
-- exige_aceite = false: senão lgpd_pendencias_aceite() cobraria a ciência de todos os servidores. Quem avisa o pesquisador é o aviso_pesquisa (424).
-- REGRA: cada frase descreve o que o sistema faz hoje. Mudou o fluxo (campo novo, QR, app, serviço de fora) ⇒ versão nova deste texto.

INSERT INTO lgpd_documentos (tipo, app, titulo, exige_aceite, publico, ativo)
SELECT 'politica_pesquisa', 'pesquisa', 'Política de Privacidade da Área do Pesquisador', false, true, true
WHERE NOT EXISTS (SELECT 1 FROM lgpd_documentos WHERE tipo = 'politica_pesquisa');

INSERT INTO lgpd_documento_versoes (documento_id, versao, vigente_desde, resumo_mudancas, conteudo_md)
SELECT d.id, '1.0', CURRENT_DATE, 'Primeira versão.', $md$
Esta política explica como a Secretaria de Estado do Meio Ambiente do Acre (SEMA-AC) cuida dos dados pessoais de quem pede autorização para pesquisar nas Unidades de Conservação (UCs) estaduais. Ela vale para as páginas do pesquisador, para o aplicativo de campo e para a consulta pública de pesquisas do SIGUC, o sistema da SEMA que gerencia as UCs.

## Em resumo

- Usamos seus dados para analisar o pedido, emitir a autorização, acompanhar a pesquisa e cumprir a lei. Nada é vendido nem usado em propaganda.
- CPF, RG, e-mail, telefone e endereço nunca aparecem em página pública.
- Quem lê o QR da autorização ou da credencial vê seu nome, sua instituição e a situação da pesquisa.
- O aplicativo de campo lê sua posição só quando você registra a entrada, a saída ou uma coleta. Com ele fechado, nada é lido.
- Você pode ver, corrigir ou pedir a exclusão dos seus dados em **Meus dados**, na parte **Privacidade**. A resposta sai em até 15 dias.

## 1. Quem cuida dos seus dados

A SEMA-AC é a controladora: é ela quem decide para que os dados são usados e como.

O Encarregado pelo Tratamento de Dados Pessoais recebe seus pedidos e dúvidas e fala com a Agência Nacional de Proteção de Dados (ANPD). O contato está em [Fale com a SEMA](/pages/privacidade-pesquisador.html#contato), no fim desta página.

## 2. Para quem vale esta política

- Você, que tem conta de pesquisador.
- Quem faz parte da equipe e foi incluído pelo pesquisador responsável, mesmo sem ter conta.
- Quem aparece num documento enviado, como o morador que autorizou a pesquisa na área dele ou a pessoa que assina pela instituição.
- Autores dos estudos citados na consulta pública, inclusive quem assina autorização para a SEMA publicar o estudo.

Ela completa a [Política de Privacidade do SIGUC](/pages/privacidade.html). No que for de pesquisa, vale esta.

## 3. Que dados usamos, para quê e com que base na lei

| Situação | Dados | Para quê | Base na LGPD |
|---|---|---|---|
| Sua conta | Nome, CPF, RG, e-mail, telefone, instituição, titulação e área de formação. Se você quiser: especialidade, currículo Lattes e endereço. A senha é guardada em código, e nem a SEMA consegue ler. | Saber quem pede a autorização, evitar conta repetida e falar com você. | Política pública prevista em lei e obrigação legal (art. 7º, III e II) |
| Pedido e equipe | Dados do projeto. De cada pessoa da equipe: nome, CPF, e-mail, instituição e função. Se você quiser: telefone, RG, nascimento, titulação e Lattes. | Analisar o pedido e saber quem pode entrar na UC. | Política pública prevista em lei e obrigação legal (art. 7º, III e II) |
| Documentos | Ofício, formulário, projeto, licenças de outros órgãos, parecer de comitê de ética, autorizações, seguro de vida, termos assinados e relatórios. Podem ter assinatura, endereço e dados de outras pessoas. | Cumprir as exigências da norma de pesquisa em UC. | Política pública prevista em lei e obrigação legal (art. 7º, III e II) |
| Análise e decisão | Pareceres, decisões, prazos, mensagens e histórico do pedido. | Decidir o pedido e prestar contas da decisão. | Política pública prevista em lei e obrigação legal (art. 7º, III e II) |
| Autorização e credencial | Nome, função, instituição, número, validade e código QR. | Provar, na UC, que a pessoa está autorizada. | Política pública prevista em lei (art. 7º, III) |
| Trabalho de campo | Data, hora e posição da entrada, da saída e de cada coleta, nome de quem coletou, o que foi coletado e a conferência feita pelo gestor da UC. | Acompanhar a pesquisa e proteger a UC. | Política pública prevista em lei (art. 7º, III) |
| Acesso ao sistema | Data, hora, endereço IP, navegador e a sua ciência dos avisos. | Proteger a conta e provar que você foi avisado. | Obrigação legal (art. 7º, II, e art. 46) |
| Pedidos sobre seus dados | O que você escreveu e a nossa resposta. | Atender seus direitos. | Obrigação legal (art. 7º, II, e art. 18) |

### O que é obrigatório

Sem os dados pedidos, a SEMA não consegue criar a conta, analisar o pedido nem emitir a autorização. O campo marcado como **opcional** pode ficar em branco, sem prejuízo para você.

### Por que não pedimos consentimento

A lei que criou o sistema de Unidades de Conservação diz que a pesquisa em UC depende de aprovação do órgão que a administra (Lei nº 9.985/2000, art. 32, § 2º). Analisar o pedido é dever da SEMA, e por isso a base é a lei, não o consentimento. O que depende só da sua vontade continua com você: preencher um campo opcional ou liberar o relatório final na consulta pública.

### Dados sensíveis

Não pedimos dado de saúde, religião, raça, opinião política ou vida sexual. Se um documento trouxer algum, como uma apólice de seguro com informação de saúde, cubra essa parte antes de enviar. O que ainda assim chegar só é visto por quem analisa o pedido e só é usado para cumprir a lei (art. 11, II, alíneas "a" e "b").

### Pessoas que participam da sua pesquisa

Se você entrevista, fotografa ou atende pessoas, quem responde pelos dados delas é você e a sua instituição. Não envie à SEMA entrevista, questionário preenchido nem lista de participantes. Envie só o parecer do comitê de ética e as autorizações que o pedido exigir.

### Menores de 18 anos

Se alguém da equipe tiver menos de 18 anos, fale com a SEMA antes de incluir os dados. A lei manda tratar esses dados no melhor interesse da criança ou do adolescente (art. 14).

## 4. Se você inclui outras pessoas na equipe

Os dados delas não são seus. Antes de incluir:

1. Avise a pessoa de que os dados dela vão para a SEMA.
2. Mostre esta política a ela.
3. Confira com ela se os dados estão certos.

Quem foi incluído tem os mesmos direitos que você e pode falar com a SEMA mesmo sem ter conta.

## 5. Posição e câmera no aplicativo de campo

- **Entrada e saída da UC**: a posição é lida uma vez, quando você registra. Se o celular não achar a posição, o registro segue sem ela.
- **Coleta**: a posição é lida enquanto a tela da coleta está aberta, e só o ponto final é guardado. Você também pode digitar as coordenadas.
- **Conferência**: o gestor da UC aponta a câmera do celular dele para o QR da sua credencial. A posição guardada é a do celular dele, e a imagem da câmera não é guardada.

Com o aplicativo fechado, nada é lido, e o seu caminho não é acompanhado. As páginas do pesquisador no site não usam posição nem câmera.

## 6. O que outras pessoas podem ver

| Onde | O que aparece |
|---|---|
| QR da autorização | Número do processo e da autorização, título, tipo, UC, datas, condições, situação, seu nome, sua instituição e o nome de quem autorizou. |
| QR da credencial | Nome, função, pesquisador responsável, título, instituição, UC, números da autorização e do SISBIO, validade, se pode coletar e situação. |
| Código de acompanhamento | Números do processo e da autorização, título, tipo, UC, etapa, datas, o que falta entregar, histórico com o nome do servidor, seu nome e o nome dos arquivos. Os arquivos não abrem. Quem tem o código vê isso sem senha: não passe o código adiante nem ponha CPF no nome do arquivo. |
| Consulta pública | Título, resumo, tipo, instituição, UC, ano e situação, sem o seu nome e sem o ponto das coletas. O relatório final só aparece se você liberar, e você pode retirar quando quiser. |
| Estudos publicados | Título, autores, ano e referência de estudos que já são públicos. O arquivo só aparece quando a licença ou o autor permite, ou quando o documento é da própria SEMA. |

CPF, RG, e-mail, telefone, endereço e data de nascimento não aparecem em nenhum desses lugares.

**Dados das coletas.** A SEMA pode enviar as coletas conferidas de animais, plantas e fungos ao Sistema de Informação sobre a Biodiversidade Brasileira (SiBBr), que é público. Vão a espécie, a data, o ponto, o título da pesquisa, a instituição e o nome de quem coletou, que é o crédito científico da coleta. No caso de espécie ameaçada, o ponto vai arredondado, para não mostrar o lugar exato.

## 7. Com quem os dados são compartilhados

- **Dentro da SEMA**: a equipe que cuida das pesquisas, quem dá parecer, o gestor da UC, a Diretoria e a Secretaria. O formulário, os termos assinados e o seguro só abrem para quem confere, dá parecer ou decide.
- **Governo do Acre**: o processo pode ser juntado ao Sistema Eletrônico de Informações (SEI).
- **Órgãos de controle, Ministério Público e Justiça**: quando a lei mandar.
- **Empresas que mantêm o sistema no ar**: Supabase (banco de dados, arquivos e entrada na conta), Vercel (páginas do site) e Resend (envio de e-mail). Pela lei, elas só podem tratar os dados seguindo as instruções da SEMA (art. 39).
- **Serviços que a página usa para funcionar**: ViaCEP recebe o CEP que você digita, para preencher o endereço. Google Fonts e jsDelivr entregam letras e partes do site e recebem o seu endereço IP e o tipo de navegador.

A SEMA não vende, não aluga e não cede seus dados para propaganda.

## 8. Dados que podem sair do Brasil

O banco de dados e os arquivos ficam em São Paulo. Supabase, Vercel e Resend são empresas estrangeiras, com equipes e servidores em outros países, como os Estados Unidos. Por isso, parte dos dados pode ser acessada ou passar por fora do Brasil.

A lei permite isso quando é necessário para executar política pública ou atribuição legal do serviço público, desde que o público seja informado (art. 33, VII, e art. 23, I). É o que esta parte faz.

## 9. Por quanto tempo guardamos

| O quê | Por quanto tempo |
|---|---|
| Processo da pesquisa: pedido, equipe, documentos, pareceres, decisão, autorização, relatórios e registros de campo | Sem prazo para apagar. É documento público e prova do que a SEMA decidiu. Só pode ser eliminado com autorização do arquivo público (Lei nº 8.159/1991, art. 9º). |
| Conta de quem nunca fez pedido | Enquanto a conta existir. Você pode pedir a exclusão a qualquer momento. |
| Ciência dos avisos | Enquanto a conta existir. |
| Sessão aberta, com endereço IP e navegador | Até você sair da conta. |
| Rascunho do pedido, com os dados da equipe | Fica só no seu navegador. Some quando você envia o pedido ou sai da conta. Passados 60 dias, é apagado na próxima vez que você abrir a página. |
| Registros no aplicativo de campo | Os já enviados saem do celular depois de 60 dias. Os que faltam enviar ficam até subir. |
| Credenciais no aplicativo de campo | Até você sair da conta. |

Terminada a pesquisa, você pode pedir a retirada de um documento pessoal que não seja mais necessário, como a apólice do seguro. A SEMA avalia o pedido e explica a resposta.

## 10. Seus direitos

Você pode pedir para (LGPD, arts. 18 a 20):

- saber se temos dados seus e receber uma cópia;
- corrigir dado errado, incompleto ou antigo;
- saber com quem seus dados foram compartilhados;
- apagar, bloquear ou tornar anônimo o que for desnecessário, excessivo ou irregular;
- levar seus dados para outro serviço, conforme as regras da ANPD;
- pedir revisão de decisão tomada só pelo sistema.

**Decisão automática.** O sistema marca sozinho o atraso na entrega de relatório e, enquanto o atraso durar, não aceita pedido novo. Se a marca estiver errada, peça a revisão. Pareceres e decisões sobre a pesquisa são sempre feitos por pessoas.

**Como pedir.** Com conta: abra **Meus dados**, vá até **Privacidade** e use **Fazer um pedido**. Sem conta: use o contato no fim desta página. É de graça, e a resposta sai em até 15 dias. Podemos pedir que você confirme quem é, para não entregar seus dados a outra pessoa.

**Quando não podemos apagar.** O que a lei manda guardar continua guardado. Nesse caso, dizemos qual é a lei.

**Se você não concordar com a resposta.** Procure a Ouvidoria do Estado do Acre ou a [ANPD](https://www.gov.br/anpd/pt-br).

## 11. Como protegemos

- Cada pessoa entra com a própria conta e só vê o que a função dela permite.
- A conexão com o site é criptografada.
- Os arquivos ficam em pasta fechada, que só abre para quem tem permissão.
- Cada decisão fica registrada, com o nome de quem decidiu e a data.

Nenhum sistema é totalmente seguro. Se um incidente puder causar risco ou dano relevante a você, a SEMA avisa você e a ANPD em até 3 dias úteis, contados de quando souber que dados pessoais foram atingidos (LGPD, art. 48, e Resolução CD/ANPD nº 15/2024).

Você também ajuda: não passe sua senha a ninguém, saia da conta em computador de uso comum e desconfie de mensagem que peça a senha.

## 12. O que fica no seu navegador

Não usamos cookies de propaganda nem de medição de audiência. O navegador guarda só o necessário para a página funcionar: a sessão da conta, o tema claro ou escuro, o rascunho do pedido e os guias de ajuda que você já viu. Você pode apagar tudo nas configurações do navegador.

## 13. Mudanças nesta política

A versão e a data ficam no alto da página. Quando a mudança for importante, um aviso aparece na sua próxima entrada no portal.

## 14. Leis e normas

- Constituição Federal, art. 5º, LXXIX (proteção de dados pessoais), e art. 37 (publicidade dos atos públicos).
- [Lei nº 13.709/2018](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm), a Lei Geral de Proteção de Dados Pessoais (LGPD), em especial os arts. 6º, 7º, 9º, 11, 14, 18 a 20, 23, 33, 39, 41, 46 e 48.
- Lei nº 9.985/2000, que criou o Sistema Nacional de Unidades de Conservação, art. 32.
- Lei nº 12.527/2011, a Lei de Acesso à Informação, art. 31.
- Lei nº 12.965/2014, o Marco Civil da Internet, art. 7º.
- Lei nº 8.159/1991, dos arquivos públicos, arts. 8º a 10.
- Lei nº 13.460/2017, dos direitos do usuário dos serviços públicos.
- Lei nº 14.129/2021, do Governo Digital.
- Decreto Estadual nº 11.844/2026, sobre o tratamento de dados pessoais no Estado do Acre.
- Instrução Normativa SEMAPI nº 1/2021, sobre pesquisa nas UCs estaduais.
- Resoluções CD/ANPD nº 15/2024 (incidentes), nº 18/2024 (Encarregado) e nº 19/2024 (transferência internacional).
$md$
FROM lgpd_documentos d
WHERE d.tipo = 'politica_pesquisa' AND NOT EXISTS (SELECT 1 FROM lgpd_documento_versoes v WHERE v.documento_id = d.id);

-- Registro de tratamento: a base era "execução de contrato" (art. 7º, V), que não cabe a órgão público autorizando pesquisa por dever legal,
-- e o compartilhamento dizia que o QR mostra só número, validade e situação (mostra também nome e instituição).
UPDATE lgpd_tratamentos SET
  finalidade = 'Processar o pedido de autorização de pesquisa em unidade de conservação, emitir a autorização (AAP) e as credenciais e acompanhar o trabalho de campo.',
  base_legal = 'politica_publica',
  base_legal_detalhe = 'Art. 7º, III e II, com o art. 23. A pesquisa em UC depende de aprovação do órgão gestor (Lei 9.985/2000, art. 32, § 2º; IN SEMAPI nº 1/2021). Dado sensível que venha por acaso em documento: art. 11, II, a e b.',
  categorias_titulares = ARRAY['pesquisadores externos','equipe de pesquisa','pessoas citadas nos documentos do pedido','autores dos estudos do acervo'],
  categorias_dados = ARRAY['nome','CPF','RG','e-mail','telefone','endereço','data de nascimento (opcional, equipe)','instituição','titulação e área de formação','currículo Lattes','documentos do projeto','seguro de vida','assinaturas','posição e hora dos registros de campo','endereço IP e navegador da sessão'],
  origem_detalhe = 'Informado pelo próprio pesquisador no portal. Os dados da equipe são informados pelo pesquisador responsável.',
  retencao_criterio = 'O processo é documento público, sem prazo para apagar: a eliminação depende do arquivo público (Lei 8.159/1991, art. 9º). Conta sem pedido pode ser excluída quando a pessoa pedir.',
  compartilhamento = 'QR da autorização e da credencial: nome, instituição, título, números, validade e situação, nunca CPF, RG, e-mail, telefone ou endereço. Consulta pública sem nome e sem ponto de coleta. SEI. SiBBr, quando a SEMA enviar as coletas: inclui o nome de quem coletou. Operadores: Supabase, Vercel e Resend.',
  transferencia_internacional = true,
  observacoes = concat_ws(E'\n', observacoes, 'Migration 422: política própria em /pages/privacidade-pesquisador.html. Transferência internacional: art. 33, VII, com publicidade na política (dados em São Paulo; operadores estrangeiros).'),
  atualizado_em = now()
WHERE codigo = 'TRAT-012' AND coalesce(observacoes, '') NOT LIKE '%Migration 422%';
