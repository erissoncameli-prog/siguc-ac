# Política de Privacidade da Área do Pesquisador: nota técnica e jurídica

Base para a revisão do Jurídico. O texto publicado está no banco (`lgpd_documentos`, tipo `politica_pesquisa`; carga na migration 422) e abre em
`pages/privacidade-pesquisador.html`, sem login. **Minuta de consultoria: não substitui o parecer da assessoria jurídica da SEMA.**

## Por que uma política própria
A política geral (v1.0, 27/07/2026) fala de todo o SIGUC e não descreve o que acontece com o pesquisador: equipe sem conta, QR, aplicativo de campo,
consulta pública. A LGPD pede informação clara sobre finalidade, forma, duração, controlador, contato, compartilhamento e direitos (art. 9º), e o órgão
público tem de publicar isso em veículo de fácil acesso, de preferência no site (art. 23, I).

## Enquadramento
| Ponto | Escolha | Fundamento |
|---|---|---|
| Base principal | Política pública e obrigação legal, não consentimento | LGPD arts. 7º, II e III, e 23; Lei 9.985/2000, art. 32, § 2º (pesquisa em UC depende de aprovação); IN SEMAPI 1/2021 |
| "Execução de contrato" (art. 7º, V), que estava no registro TRAT-012 | Retirada | A autorização é ato administrativo, não contrato |
| Dado sensível que venha em documento (seguro, saúde) | Não é pedido. Se vier, uso só para a norma | LGPD art. 11, II, "a" e "b" |
| Participantes da pesquisa (entrevistados) | Controlador é o pesquisador e a instituição; a SEMA pede só o parecer do comitê de ética | LGPD arts. 5º, VI, e 6º, III |
| Menor de 18 anos na equipe | Falar com a SEMA antes de incluir | LGPD art. 14 |
| Equipe incluída por outra pessoa | Quem inclui avisa antes; mesmos direitos sem conta | LGPD arts. 6º, VI, 9º e 18 |
| Equipe no aplicativo de campo (política 1.2, migration 456) | Conta própria, convite do responsável e CPF do pedido. Vê colegas (nome e função), idas e coletas com ponto e foto daquela pesquisa; nunca documentos, CPF ou contato | LGPD arts. 6º, III e VII, e 46 |
| Bloqueio de pedido novo por relatório atrasado | Decisão automática, com revisão | LGPD art. 20; IN SEMAPI 1/2021, art. 11, § 1º |
| Dados fora do Brasil | Necessário à política pública, com publicidade | LGPD art. 33, VII; Res. CD/ANPD 19/2024 |
| Guarda do processo | Sem prazo para apagar; eliminação só com o arquivo público | LGPD art. 16, I; Lei 8.159/1991, arts. 8º a 10 |
| Nome no QR e na consulta pública | QR com nome (prova da autorização); consulta sem nome | LGPD arts. 6º, III, e 23; LAI art. 31 |
| Incidente | Aviso à pessoa e à ANPD em 3 dias úteis | LGPD art. 48; Res. CD/ANPD 15/2024 |

## Para o Jurídico confirmar
1. **Decreto Estadual 11.844/2026** (tratamento de dados pessoais no Acre): só a ementa foi lida, no portal LEGIS. Conferir se exige texto, prazo ou aprovação própria.
2. **Lei Estadual 3.883/2021** (Sistema Estadual de Áreas Naturais Protegidas): instituiu o sistema novo. A página do pedido ainda cita a Lei 1.426/2001. Ver qual vale para pesquisa.
3. **Encarregado**: não há designação. A lei exige (arts. 23, III, e 41) e a Res. 18/2024 pede ato formal, substituto e contato público. Ao designar,
   preencher Configurações › Privacidade: a página troca o aviso pelo nome, sem publicar nada.
4. **Contratos com Supabase, Vercel e Resend**: conferir cláusulas de operador (art. 39) e as cláusulas-padrão da Res. 19/2024.
5. **Documentos pessoais depois de encerrada a pesquisa** (seguro, RG, termos): não há regra de descarte. Definir com a comissão de avaliação de documentos.
6. **Nome de quem coletou no SiBBr**: o pacote de ocorrências leva o nome (`recordedBy`), o crédito científico de praxe. A política avisa. Confirmar ou retirar.
7. **Política geral v1.0** ainda usa "contrato" para pesquisadores. Corrigir na próxima versão (pede nova ciência de todos os servidores).

## Fontes
- Lidas no texto oficial, pela base `ctresb/leis`: LGPD, SNUC, LAI, Marco Civil, Leis 8.159/1991, 13.460/2017 e 14.129/2021.
- Não lidas na íntegra (sites bloqueados na sessão): Decreto 11.844/2026, Lei Estadual 3.883/2021 e as resoluções da ANPD (conhecidas por notícia e resumo).

## Repositórios avaliados
Aproveitar como roteiro: `goul4rt/lgpd-skills` (MIT; os elementos obrigatórios de um aviso) e `ctresb/leis` (textos oficiais em Markdown).
Só como referência: `Inovacao-pelas-Bordas/modelo` (CC-BY), `IABTechLab/fideslang` (CC-BY), `mukul975/Privacy-Data-Protection-Skills` (Apache-2.0), `mazulo/leis-mcp` (MIT).
Não usar: `ryuno2525/privacy-policy-templates` (modelo de empresa privada) e `neimaciel/compliance-pro-lgpd` (AGPL, e ainda diz 72 horas para incidente).
Nenhum código nem texto foi copiado.

## Manutenção
- Mudou o que o sistema coleta, mostra ou manda para fora ⇒ versão nova do texto (INSERT em `lgpd_documento_versoes`, nunca UPDATE).
- Mudança importante ⇒ versão nova também do `aviso_pesquisa`: é ele que aparece na próxima entrada e registra a ciência.
- Guardas: `tests/pesquisa-acesso.test.js` (texto, links, serviço de fora sem explicação, contraste) e `supabase/tests/lgpd/10_politica_sem_conta.sql`.
