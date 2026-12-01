# Relatório de testes — app "redondo" (30/11/2026)

Branch `feature/app-redondo`, a partir de `develop` em `69a9ab6`. Todos os dados
das telas e dos testes são **sintéticos** (nomes, e-mails, CPF e documentos
inventados). Nada foi enviado por e-mail e nenhum dado real foi usado.

## O que mudou, em uma linha por item

| Antes | Depois |
| --- | --- |
| "Visão geral" mostrava o andamento do desenvolvimento (módulos 01–05) | **Início** com os números do dia, quem pede atenção (com o valor devido), parcelas dos próximos 30 dias e pastas recentes (`GET /overview`) |
| Cliente espalhado em 4 telas (Contratos, Documentos, Ficha, Editar) | **Pasta do Cliente** com abas Resumo, Dados, Documentos e Parcelas |
| Tela de e-mails falhava com `database is locked` | Corrigido na origem (`BEGIN IMMEDIATE`), com teste que reproduz |
| Formulário do remetente e seletor de arquivo sem estilo | Sistema visual "Fichário" com tokens; todos os campos com o mesmo acabamento |
| Ícones eram caracteres (⌂ ◷ ◎ ⇪) | Ícones SVG em `currentColor` (visíveis no alto contraste do Windows) |
| Histórico só nomeava 15 de 34 ações | Catálogo completo, com filtro agrupado por assunto |
| Primeiro acesso dizia "revise os campos" sem apontar qual | Aponta o campo recusado; a API não devolve mais a senha no erro 422 |
| Ficha PDF baixava com o nome reserva | API expõe `Content-Disposition`; o arquivo vem com o nome certo |
| Dava para marcar cliente sem e-mail para receber mala direta | Cliente sem e-mail fica bloqueado, com atalho "cadastrar e-mail" |
| Pagamento podia ser registrado na linha errada | Data e botão só na próxima parcela em aberto; as outras pedem um clique |

Comparação lado a lado: pasta [`2026-11-30-app-redondo/antes-depois`](2026-11-30-app-redondo/antes-depois).

## Verificações automáticas

Rodadas em Linux (Fedora), Python 3.12 via `uv`, Node 22. O `just` não estava
instalado; os mesmos comandos do `justfile` foram rodados um a um.

| Verificação | Linha de base (`69a9ab6`) | Final |
| --- | --- | --- |
| Black + Flake8 | limpo | limpo |
| pytest unitário | 415 passaram | **422 passaram** |
| Integração SQLite | 49 passaram | **55 passaram** |
| Prettier + ESLint + TypeScript | limpo | limpo |
| Vitest | 146 passaram | **166 passaram** |
| `vite build` | — | ok (316 KB de JS, 40 KB de CSS) |
| `docker compose config` | não rodado | não rodado (Docker ausente nesta máquina) |

Testes novos que valem destacar:

- `tests/unit/test_database_concurrency.py`: duas sessões que leem e gravam ao
  mesmo tempo; falhava com `database is locked` antes da correção.
- `tests/unit/auth/test_routes.py`: a senha recusada não aparece na resposta 422.
- `tests/unit/test_health.py`: `Content-Disposition` exposto ao navegador.
- `tests/integration/test_overview_persistence.py`: contagens, atraso, janela de
  30 dias, ordem do "pedem atenção", limites e auditoria do `/overview`.
- Interface: `ClientFolderPage.test.tsx`, `HomePage.test.tsx`, casos novos em
  `ClientsPage`, `ContractsPanel`, `CommunicationsPage`, `AuthFlow` e `auditApi`.

## Roteiro de uso aplicado (app aberto, cliques e teclado)

API local com banco SQLite descartável, interface no Vite, navegador Chromium
1280×800 controlado por script. Cada passo faz a ação, confere o resultado na
tela e tira um print. Resultado: **19 de 19 passos ok, nenhum erro de página.**

| # | Passo | Conferido | Print |
| --- | --- | --- | --- |
| 1 | Entrar | Início abre | [01](2026-11-30-app-redondo/roteiro/01-entrar.png) |
| 2 | Ler os números do dia | 4 parcelas em atraso | [02](2026-11-30-app-redondo/roteiro/02-inicio-numeros.png) |
| 3 | Ver quanto cada um deve | Antônio deve R$ 3.000,00 | [03](2026-11-30-app-redondo/roteiro/03-inicio-valor-por-devedor.png) |
| 4 | Abrir quem pede atenção | pasta abre com a faixa de atraso | [04](2026-11-30-app-redondo/roteiro/04-abrir-quem-pede-atencao.png) |
| 5 | Anexar pelo botão do cabeçalho | foco no seletor; aviso; aba passa a "Documentos 6" | [05](2026-11-30-app-redondo/roteiro/05-anexar-pelo-cabecalho.png) |
| 6 | Marcar o documento como pendente | situação salva | [06](2026-11-30-app-redondo/roteiro/06-marcar-situacao-pendente.png) |
| 7 | Registrar pagamento da parcela 2 | "Pago em"; carimbo de atraso some na hora | [07](2026-11-30-app-redondo/roteiro/07-registrar-pagamento-parcela-2.png) |
| 8 | Voltar ao Resumo | sem faixa nem carimbo de atraso | [08](2026-11-30-app-redondo/roteiro/08-resumo-sem-atraso.png) |
| 9 | Atalho "Data de nascimento" e salvar | valor salvo e visível no Resumo | [09](2026-11-30-app-redondo/roteiro/09-dados-atalho-e-salvar.png) |
| 10 | Gerar a ficha PDF | baixa `ficha-cadastral-maria-aparecida-souza.pdf` | [10](2026-11-30-app-redondo/roteiro/10-ficha-pdf.png) |
| 11 | Trocar de aba pelo teclado | seta para a direita abre Documentos | [11](2026-11-30-app-redondo/roteiro/11-teclado-nas-abas.png) |
| 12 | Buscar "João" | 1 resultado | [12](2026-11-30-app-redondo/roteiro/12-buscar-cliente.png) |
| 13 | Buscar algo que não existe e limpar | estado vazio e "Limpar busca" | [13](2026-11-30-app-redondo/roteiro/13-busca-vazia-e-limpar.png) |
| 14 | Criar cliente com atalho Telefone | a pasta nova abre pronta para anexar | [14](2026-11-30-app-redondo/roteiro/14-novo-cliente-abre-pasta.png) |
| 15 | Tentar criar sem nome | pede o nome sem chamar a API | [15](2026-11-30-app-redondo/roteiro/15-novo-cliente-sem-nome.png) |
| 16 | Histórico filtrado por "Documentos anexados" | aparece "Documento anexado" | [16](2026-11-30-app-redondo/roteiro/16-historico-filtro-documentos.png) |
| 17 | E-mails: cliente sem e-mail | João bloqueado; Maria marcada; passo 2 atualiza | [17](2026-11-30-app-redondo/roteiro/17-emails-sem-email-bloqueado.png) |
| 18 | Atalho Gmail | servidor `smtp.gmail.com:587` | [18](2026-11-30-app-redondo/roteiro/18-emails-atalho-gmail.png) |
| 19 | Voltar ao Início | atraso caiu de 4 para 3 | [19](2026-11-30-app-redondo/roteiro/19-inicio-atualizado.png) |

Também foi medido, em todas as 12 telas, que **nenhuma rola para o lado** em
960×640 (janela mínima do app), 1280×800 e 1440×900.

### Como repetir

1. API com banco descartável: `DATABASE_URL=sqlite+aiosqlite:///<arquivo-temporário> uv run alembic upgrade head` e `uv run python -m crm_api.dev_server`.
2. Interface: `npx vite --port 5173` em `apps/web`.
3. Crie a conta sintética `proprietario@deltaforce-demo.com.br` (senha sintética
   do script) pelo primeiro acesso e rode
   [`povoar-dados-sinteticos.py`](2026-11-30-app-redondo/ferramentas/povoar-dados-sinteticos.py).
4. `node` [`roteiro-de-uso.mjs`](2026-11-30-app-redondo/ferramentas/roteiro-de-uso.mjs) `<pasta>` (com `playwright-core` instalado).

## Avaliação independente

![Âncora (visual anterior) e as três direções: Fichário, Livro-razão e Oliva e latão](2026-11-30-app-redondo/direcoes-visuais.png)

Ordem na imagem: âncora (visual anterior, em cima à esquerda), Fichário (em
cima à direita, a escolhida), Livro-razão (embaixo à esquerda) e Oliva e latão
(embaixo à direita).

- **Direção visual:** três direções ("Fichário", "Livro-razão" e "Oliva e latão",
  esta tirada do protótipo no Figma) foram comparadas com o visual anterior por
  um avaliador que não sabia qual era qual. O Fichário venceu a âncora em beleza
  nas duas ordens e foi a escolha do "juiz leigo".
- **Antes × depois:** outro avaliador, também às cegas, comparou Início,
  Clientes, Documentos e E-mails nas duas ordens. A versão nova venceu as quatro
  telas em utilidade e beleza. Ele listou 35 pontos "quase". Os técnicos foram
  corrigidos nesta branch. Os que mudam regra de negócio ficaram para decisão
  do proprietário (lista abaixo).

## Não verificado

- **Aplicativo Windows (Tauri) e backup/restauração:** o fluxo de backup só
  existe no app Windows; nada em `apps/desktop` foi alterado, mas o pacote não
  foi gerado nem testado aqui. O job "Desktop Windows" do CI precisa rodar
  quando a branch for publicada.
- **Envio real de e-mail:** não houve envio (depende do remetente da #46).
- **Fonte no Windows:** as capturas usam a fonte do Linux; no Windows a
  interface usa Segoe UI, já primeira na pilha de fontes.
- **Leitor de tela:** papéis ARIA, rótulos e teclado foram conferidos por teste;
  não houve teste com NVDA ou Narrador.

## Pontos levantados que dependem de decisão do proprietário

Não implementados porque mudam regra de negócio já registrada em
`docs/CLIENT_DECISIONS.md` ou criam funcionalidade nova:

1. Tela "Recebimentos" com todas as parcelas por mês (hoje, só por cliente e os
   próximos 30 dias no Início). Relatório financeiro está fora do MVP.
2. "Pedir documento": registrar um documento esperado que ainda não chegou
   (hoje o acompanhamento é só de documentos anexados, por decisão do cliente).
3. "Trocar arquivo" de um documento incorreto (hoje se anexa um novo).
4. Campos fixos com máscara (telefone, CPF) no lugar da pasta flexível.
5. Sinal diferente de R$ 2.000,00 (hoje é regra fixa confirmada).
6. Cobrança de parcela em atraso pela mala direta (hoje a triagem é por documento).
