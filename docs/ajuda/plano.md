# Ajuda guiada em todas as telas — plano

Status: **solução B aprovada; fase 0 publicada e aprovada pelo dono; fase 1 publicada; fase 2 publicada; fase 3 publicada; fase 4 publicada; fase 5 publicada (25/12/2026); plano concluído**. Pedido do dono: guia de ajuda e orientação
guiada em todas as telas, bem claro e intuitivo.

## 1. O que existe hoje (medido em 25/12/2026)

- Motor próprio: `js/guia-app.js` + `css/guia-app.css` (passos, destaque do elemento real, verbetes "?", convite, progresso no
  aparelho e registro em `capacitacao_conclusoes`, migration 327).
- Conteúdo só em Qualidade da Água (mesa e app) e no app Biomonitor: 25 guias.
- **48 telas de mesa: 5 têm o botão Ajuda, 43 não.** 6 apps de campo: 2 têm guia (Água, Biomonitor); 4 não (Brigadas, Frota,
  Socioeconômico, Projeto em campo). As outras 16 páginas são públicas, de instalação ou de senha.
- O DIMA (mesmo autor) já resolveu parte em cima deste motor: central "nesta tela / em outras telas", `?guia=<slug>`,
  abrir a janela durante o guia e fechá-la no fim, e `tests/guias/conferir-alvos.js`.

Defeitos do motor nas telas de mesa (conferidos no navegador, tela real + banco falso):

| Defeito | Efeito |
|---|---|
| Esc com uma janela da tela aberta fecha **a janela de trás** e deixa o guia aberto (`js/janelas.js` captura o Esc antes) | A pessoa perde o que preencheu |
| No tema escuro o painel é branco fixo; título em Fraunces | Destoa da mesa |
| O painel fica no centro, longe do elemento destacado | Difícil ligar o texto ao botão |
| A camada do guia recebe o clique: não dá para clicar no botão destacado | Só dá para ler, não para fazer junto |
| Guia de outra tela não leva até ela | "Conferência" aberta em Laudos vira só texto |
| As telas de Administrar Frota abrem num iframe (`?embed=1`) sem barra de cima | Não haveria onde pôr o botão Ajuda |

## 2. Repositórios avaliados (npm em 25/12/2026)

| Projeto | Versão / data | Licença | Conclusão |
|---|---|---|---|
| nilbuild/driver.js | 1.14.0 · 13/11/2026 | MIT, sem dependências, 15 KB gzip | **Melhor referência**: avançar no clique, esperar elemento, balão junto do alvo, checklist |
| shipshapecode/shepherd | 16.0.0 · 11/11/2026 | AGPL-3.0 | Descartado: AGPL ou licença paga |
| usablica/intro.js | 8.8.0 · 22/12/2026 | AGPL-3.0 | Descartado: idem |
| sjmc11/tourguide-js | 0.0.27 · 06/05/2025 | MIT | Descartado: versão 0.0.x, parado |
| elrumordelaluz/reactour, gilbarbara/react-joyride | ativos | MIT | Descartados: exigem React |
| floating-ui/floating-ui | 1.8.1 · 18/12/2026 | MIT | Não precisa: posição simples cabe no motor |
| lucaong/minisearch | 7.3.0 · 22/12/2026 | MIT | Não precisa: poucas centenas de textos, busca simples sem acento |

Licença do driver.js lida no próprio pacote; as demais, do registro do npm.

## 3. Três soluções

- **A. Só tours.** Escrever guias e ligar o botão nas 43 telas, com o motor como está. Mais rápida; mantém os defeitos da §1 e só ensina quem
  aceita seguir passo a passo.
- **B. Ajuda da tela + guia que faz junto (recomendada).** Botão Ajuda em toda tela abre uma gaveta à direita, sem cobrir o trabalho:
  "O que você quer fazer?", "Entenda esta tela", "Palavras desta tela" e busca em todo o SIGUC. Cada tarefa tem **Me mostre** (só explica)
  e **Fazer comigo** (a pessoa clica no botão de verdade e o guia avança). Motor próprio corrigido, com as ideias do driver.js.
- **C. Trocar o motor pelo driver.js.** Ganha o balão pronto, mas são dois motores (os apps de campo dependem do atual, com registro e uso sem
  internet) ou reescrever os 25 guias. A gaveta, a busca e o conteúdo teriam de ser feitos do mesmo jeito.

## 4. Desenho da solução B

```
js/guia-app.js            motor (corrigido): balão junto do alvo, Esc só do guia, tema, "fazer comigo", espera do elemento
css/guia-app.css          tokens da mesa com reserva para os apps de campo
js/ajuda.js               SigucAjuda: gaveta, busca, ?guia=<slug>, passeio inicial. Carregado pelo layout.js (como o sino)
js/ajuda/<grupo>.js       conteúdo: geral (Visão Geral, passeio, glossário), deuc, brigadas, biomonitor, derhqa, frota, projetos, sistema
tests/ajuda-*.test.js     guardas da §6
```

Conteúdo de cada tela (chave = id passado a `gerarLayout`):

```js
'painel-gestor': {
  resumo: 'Acompanha o que a SEMA pediu ao IMAC e os avisos do DEUC.',
  partes: [{ titulo: 'Lista do que fazer', texto: '…', alvo: '#imt-grupos' }],
  palavras: ['sicar', 'sei', 'dossie'],           // glossário único, um texto por palavra
  guias: [{ slug: 'nova-demanda-imac', versao: 1, titulo: 'Registrar uma demanda ao IMAC',
            nivel: 'editar', modulo: 'monitoramento', passos: [{ titulo, texto, alvo, acao: 'clique', espera: '#imd-n-ass' }] }]
}
```

Regras:
1. **O guia nunca salva, envia, aprova nem apaga.** O passo de salvar só destaca o botão e diz o que vai acontecer; quem clica é a pessoa.
2. Nada bloqueia: Esc e X fecham o guia, e só o guia.
3. Guia só aparece para quem pode fazer a tarefa (`appState.permissoes`). Tela sem permissão não entra na busca.
4. Elemento ausente (lista vazia, sem permissão): o passo vira texto. "Fazer comigo" oferece sempre "Pular este passo".
5. Texto: frase curta, uma ação por passo, nome do botão igual ao da tela e em negrito, sigla explicada, sem emoji, até 8 passos.
6. Conteúdo no código, junto da tela (decisão da migration 327): tela mudou, guia muda no mesmo commit; funciona sem internet.
7. Abas da Frota (`?embed=1`): a página de fora mostra a ajuda da aba aberta; o guia abre a aba em tela inteira.
8. Celular: a gaveta vira folha de baixo; o balão fica em cima ou embaixo do alvo.
9. Registro: escopo `<modulo>-mesa` (`frota-mesa`, `brigadas-mesa`…) usa a tabela existente, **sem migration**.

## 5. Fases

Cada fase vai à produção sozinha e já serve a quem usa aquele setor.

| Fase | Entrega | Telas |
|---|---|---|
| 0 | Motor corrigido, gaveta, busca, passeio "Conhecer o SIGUC" na Visão Geral e **piloto no Painel do Gestor**. O dono testa antes de seguir. **Pronta** | 2 |
| 1 | Principal e DEUC: Dashboard Executivo (hoje parte da Visão Geral), Mapa das UCs, Unidades, Painel das UCs, Fogo e Desmate, CAR nas UCs, Pesquisas. **Pronta** | 7 |
| 2 | Frota: Minhas Tarefas, Solicitar Viagem, Agenda, Painel, Administrar e as 6 abas dela. **Pronta** | 11 |
| 3 | Brigadas (3; `brigadas.html` ficou fora, nenhuma tela leva até ela) e Biomonitor (7). **Pronta** | 10 |
| 4 | Água convertida para a gaveta (5), Bacias, Plataformas, Boletim e Ar (4), Socioeconômico, Fundo Amazônia, Sistema (6). **Pronta** | 17 |
| 5 | Apps de campo sem guia (Brigadas, Frota, Socioeconômico, Projeto em campo) e Portal do Pesquisador. **Pronta** | 4 apps + portal |

Total 48 telas de mesa. Nas fases 0 a 4 toda tela sai com resumo, partes e palavras; e com 1 a 3 guias de tarefa (o Mapa das UCs, mais).

Impacto em aplicativos: `js/layout.js` está no pacote do Frota e o motor no da Água e do Biomonitor. A fase 0 sobe a versão dos três em
`pwa/sw.js` e gera APK novo. As fases 1 a 4 são só de mesa. A fase 5 gera APK de Brigadas e Frota.

## 6. Garantias automáticas

- Toda tela que chama `gerarLayout()` tem conteúdo de ajuda, senão o teste reprova (tela nova nasce com ajuda). Entra por fase, com lista do que falta.
- Todo `alvo` existe no código da tela (modelo: `conferir-alvos.js` do DIMA).
- Nenhum guia clica em botão de salvar/enviar/aprovar/apagar.
- Esc com janela aberta fecha só o guia; a janela e o que foi digitado ficam.
- Claro/escuro, 1280 e 390 px, só teclado. Os testes atuais da Água e do Biomonitor continuam passando.

## 7. Decisões

- 25/12/2026: solução **B**; primeiro acesso = **convite que a pessoa pode dispensar** (dentro da Visão Geral, uma vez por pessoa no aparelho).
- Pendente: ordem dos setores (vale a da §5 se nada for dito) e quem confere os textos de cada setor.
