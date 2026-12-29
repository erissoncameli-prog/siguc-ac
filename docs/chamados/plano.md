# Chamados de TI — proposta (29/12/2026)

**Situação: esperando as decisões do dono. Nada programado, nenhuma migration.** A maquete navegável está no artifact "Chamados de TI — proposta".

## Recomendação

Módulo próprio dentro do Sigabio, com o GLPI e o Snipe-IT como modelo de fases e de patrimônio. Nenhum código deles é copiado: as licenças são GPL e AGPL.

| Projeto lido | Licença | Por que não usar direto | O que se aproveita |
|---|---|---|---|
| `glpi-project/glpi` | GPL-3.0 | Servidor próprio com PHP 8.3 e MariaDB ou MySQL, outro login | Fases, pausa do prazo, urgência × impacto, vários bens por chamado, nota |
| `grokability/snipe-it` | AGPL-3.0 | Servidor PHP à parte, sem chamados | Ficha do bem, situação, com quem está, manutenção, garantia, conferência |
| `frappe/helpdesk` | AGPL-3.0 | Servidor com o Frappe (Python) | Dois prazos, expediente e feriados, nome da fase para quem pede × quem atende |
| `gastaldellomarco/pcReady` | MIT | React, em italiano, para empresa que cobra por assistência | Mesmo banco (Supabase): histórico de equipamento por chamado |

Se a TI precisar de inventário automático dos computadores da rede, a recomendação muda para o GLPI.

## Desenho

- **Fases**: Recebido → Em análise → Em atendimento → Resolvido → Encerrado. Parado sempre com motivo (quem pediu, peça ou compra, assistência técnica); o prazo não
  conta enquanto não depende da TI. Quem pediu confirma e dá nota; sem resposta em 5 dias úteis, encerra sozinho; reabre em um toque.
- **Prioridade calculada**: "impede você de trabalhar?" × "quem é afetado?". A TI muda com motivo.
- **Prazos sugeridos** (resposta / solução, só no expediente): crítica 1 h / 4 h; alta 2 h / 1 dia útil; normal 4 h / 3 dias úteis; baixa 1 dia útil / 7 dias úteis.
- **Telas**: Abrir chamado, Meus chamados, Atendimento da TI, Equipamentos, Painel, e a página do QR Code sem conta.
- **Patrimônio = cadastro único de bens**, não só de TI. Hoje há três (`biomonitor_equipamentos`, `equipamentos_brigada`, `agua_equipamentos`), com 1 item no total. Chave = plaqueta;
  importação por planilha conferida na tela. Chamado e bem são N para N. O cadastro oficial continua sendo o do Estado.
- **Acesso**: cada pessoa vê os seus, a chefia os do setor, a TI todos; anotação interna só a TI. Tudo por função no banco, como em Tarefas.
- **Reaproveita**: `js/lista-detalhe.js`, `js/pagina-qr.js`, `js/qr-scanner.js`, `js/etiqueta-termica.js`, `js/foto-otimizar.js`, sino, dias úteis (`_tarefa_dia_util`), setor e chefia do organograma.
- **Não é um tipo de Tarefa**: lá só a chefia passa tarefa a outro setor, e não há prazo em horas nem pedido sem conta.
- Página sem conta grava nome e telefone: tratamento novo no registro da LGPD.

## Etapas (cada uma só vai ao ar com o "sim" do dono)

1. Equipamento e chamado: cadastro, importação, abrir, fila, ficha, fases, prazos, conversa, fotos, sino.
2. QR Code: etiqueta, página sem conta, leitura pela câmera.
3. Painel e relatórios: indicadores, nota, PDF e Excel.
4. Vida do equipamento: entrega com termo, devolução, manutenção, garantia, conferência anual.

## Decisões que faltam

1. Onde fica a TI no organograma (não existe unidade de TI cadastrada) e quem atende.
2. Qual sistema de patrimônio a SEMA usa e se exporta planilha: falta um exemplo com as colunas.
3. Só TI ou todos os bens (sugestão: cadastro pronto para todos, começar por TI).
4. Pedido sem conta pelo QR Code (sugestão: sim; há 22 contas de mesa ativas).
5. Prazos da lista acima e o expediente da TI.
6. Compra e equipamento novo com aprovação da chefia (sugestão: sim).
