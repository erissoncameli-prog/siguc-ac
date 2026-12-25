# Pesquisa nas UCs: plano

Aprovado pelo dono em 25/12/2026. Caminho escolhido: refazer o fluxo pela norma, dentro do próprio SIGUC.

## Decisões
1. **Quem autoriza é a Diretoria Técnica** (art. 3º da IN); o Secretário é informado. Muda só com outro ato.
2. O trabalho é no SIGUC; o **dossiê final vai ao SEI**.
3. Público: título, UC, instituição, situação e resumo. Relatório só com liberação do pesquisador. Espécie ameaçada nunca com o ponto exato.
4. **Um app para pesquisador e gestor**, com piloto em uma UC.

## Norma: IN SEMAPI nº 1/2021
Lida numa versão em Word com marcas de revisão. **Conferir com o DOE nº 13.117 antes da Fase 1.**
- Dois pareceres no mínimo: UC e Biodiversidade (art. 3º).
- Documentos: ofício, formulário, projeto, SISBIO, seguro de vida, comitê de ética, uso de imagem (art. 6º).
- Prazos: pedido 60 dias antes; análise 30; pedir complemento 15; analisar o complemento 15; manifestação após negativa 15;
  parecer definitivo 15 (art. 7º).
- Mudança de equipe avisada antes da próxima ida (art. 8º). Termo de Compromisso de todos e da instituição (art. 11), credencial
  individual (art. 12), Termo de Riscos (art. 13).
- Ida a campo avisada 5 dias úteis antes; com alojamento, 15 dias (art. 14).
- Relatório de coleta em 30 dias (art. 17), declaração da coleção (art. 18), relatório final em 60 dias (Anexo 2).

## Fases
| Fase | Entrega | Situação |
|---|---|---|
| 0 | Acesso, envio de documentos e login corrigidos | Banco aplicado em 25/12/2026; e-mail depende da `RESEND_API_KEY` |
| 1 | Fluxo pela norma: 8 etapas, prazos, dois pareceres, manifestação, fila "é a minha vez" | A fazer |
| 2 | Documentos: versões, situação, SHA-256, níveis de acesso, dossiê para o SEI | A fazer |
| 3 | Portal: termos, credencial com QR, agenda de campo | A fazer |
| 4 | App (PWA, base `projeto-campo`/`socio-app`): credencial sem sinal, ida a campo, coleta, conferência pelo gestor | A fazer |
| 5 | Banco público de estudos: os 198 da planilha do DEUC, busca por UC, exportação Darwin Core para o SiBBr | A fazer |

As etapas de hoje (parecer da DIMA e depois autorização do Secretário) seguem valendo até a Fase 1.

## Repositórios avaliados
Aproveitar: `tus/tus-js-client` (MIT, envio de arquivo grande que retoma), padrão `OCFL/spec` (guarda de versões), `gbif/ipt` (Darwin Core).
Só como ideia: `dbca-wa/science-projects` (todos os direitos reservados), `dbca-wa/wildlifelicensing`, `bcgov/biohubbc`, `keeps/roda`.
Não usar: `docusealco/docuseal` (AGPL) e `getodk/collect` (outro sistema para manter).
