# Pulso da Equipe e Painel de Tarefas no Sigabio — plano e decisões

Pedido do dono em 28/12/2026: trazer do DIMA (mesmo autor) o Pulso da Equipe e o Painel de Tarefas. Proposta apresentada antes de programar;
o dono aprovou "pode iniciar pelo pulso com suas recomendações". **Cada etapa só vai ao ar com o "sim" dele.**

| Etapa | O que entrega | Situação |
|---|---|---|
| 1 | Preparar: conta Gmail do Sigabio (só para as Tarefas) e setor das 4 pessoas sem setor | com o dono |
| 2 | **Pulso da Equipe completo** | **no ar em 28/12/2026** (migrations 447 e 449); falta o teste com celulares |
| 3 | Tarefas: criar, passar, acompanhar, aprovar a conclusão (`docs/tarefas/plano.md`) | **no ar em 28/12/2026** (migrations 448 e 449), aberto a todos os setores; falta usar com login de verdade |
| 4 | Tarefas: e-mail e cobrança só de quem precisa agir | a fazer |
| 5 | Tarefas criadas pelo sistema (validação, frota, IMAC) e as dos projetos do Mapa das UCs | a fazer |
| 6 | Reuniões, lista de presença e comunicados | a fazer |

## Decisões do dono

1. E-mail por uma conta Gmail só do Sigabio (etapa 4).
2. Passa tarefa quem é do mesmo setor; para outro setor, só a chefia.
3. **Cada setor vê só o que é dele, no Pulso e nas Tarefas; só o Super Admin vê tudo** (28/12/2026, depois de os dois estarem no ar). Substitui o que valia
   antes: a tarefa só para quem está nela e a chefia, e o resultado do Pulso só para quem criou e os convidados. Nenhum questionário tinha resposta ainda.
4. No Pulso, muda e encerra quem criou e até 5 pessoas convidadas por ele, do setor ou de fora.
5. **Brigadistas, monitores e motoristas entram só no Pulso, pelo QR Code.**
6. Reuniões, presença e comunicados: adiantados a pedido do dono em 28/12/2026, sem a parte que depende de e-mail. Estão em `docs/tarefas/plano.md`.

## Pulso: o que mudou em relação ao DIMA, e por quê

- **O resultado só abre depois de encerrar** (no DIMA, abre com 5 respostas). Com o questionário aberto, quem recarregasse a tela a cada
  resposta descobriria, pela diferença dos números, o que a última pessoa respondeu. Pelo mesmo motivo, questionário com resultado não reabre.
- **Setor pequeno não aparece por diferença.** Menos de 5 respostas vai para "Demais setores"; se os pequenos somarem de 1 a 4, o menor dos
  grandes entra junto. Por setor só há médias: sem contagem de opção, sem pergunta de escolha e sem comentário.
- **Ninguém entra com login para responder.** No DIMA a página oferecia o login; aqui o setor é escolhido na hora e nada liga a resposta à conta.
- **Resposta repetida** é barrada por um número sorteado no aparelho; o banco guarda só o resumo dele misturado ao questionário.
  Limite conhecido: quem limpar os dados do navegador responde de novo. A contagem à vista de todos na reunião é o que denuncia isso.

- **Cada setor vê só o dele.** O questionário guarda o setor de quem criou. No DIMA, só quem criou e a coordenação veem. Como mais gente lê os
  comentários, a página do QR diz antes de começar quem vai ver o resultado.

## Contas (só no banco, `_pulso_metricas`)

- **Comprometimento** (0 a 100): média das perguntas marcadas "conta no comprometimento", de 1–5 para 0–100. "Concordar é ruim" vira 6 − nota.
- **Sintonia** (0 a 100): 100 menos a dispersão média (desvio-padrão) dividida por 2. 100 = todos responderam igual.
- **Recomendaria** (−100 a +100): % de notas 9 e 10 menos % de notas 0 a 6, na primeira pergunta de nota.

## Testes

- Banco: `bash supabase/tests/pulso/local/rodar.sh` (Postgres local descartável; nada toca a produção).
- Tela: `npx playwright test tests/pulso.test.js`. Os dados vêm das funções de verdade: mudou o formato, refazer com
  `rodar.sh --exemplo > tests/fixtures/pulso.json`.

## O que falta

Um teste de verdade: criar um questionário, projetar o QR Code e responder com 5 celulares.
