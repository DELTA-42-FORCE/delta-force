# Decisões confirmadas com o cliente

**Atualizado em 1 de dezembro de 2026.** Este registro complementa o levantamento
de requisitos. Em caso de divergência, uma decisão posterior confirmada pelo
cliente prevalece sobre uma hipótese anterior.

## Produto e acesso

- O CRM será usado somente pelo proprietário, em **um computador Windows**.
- O produto deve ser entregue como **aplicativo com ícone na área de trabalho**;
  não é um sistema acessado por outros computadores, celulares ou clientes.
- Não haverá portal, login ou envio de documentos pelos clientes no MVP.
- A conta inicial do proprietário continua obrigatória: a aplicação não pode
  depender de uma conta pré-criada em código, arquivo de ambiente ou terminal.
- A gestão de usuários internos e papéis foi retirada do MVP e permanece como
  possibilidade futura.

## Dados, documentos e acervo atual

- Informações e documentos devem ficar no computador do cliente; o banco guarda
  dados operacionais e metadados, nunca o conteúdo binário do documento.
- O CRM é uma **pasta digital flexível por cliente**. Criar um cliente exige
  somente um nome de identificação; todos os demais dados e documentos são
  opcionais e podem ser incluídos ao longo do tempo. Não há catálogo rígido de
  `gov.br`, regra de reservista ou documento obrigatório no MVP.
- Os documentos são pessoais, predominantemente PDF. O MVP aceita somente
  **PDF** e, para fotos, **JPEG** após validação de conteúdo.
- Não há limite comercial fixo por documento. O limite operacional é a
  capacidade livre do computador: anexos e importações devem ser gravados por
  streaming, verificar espaço disponível e abortar com limpeza segura se ele
  for insuficiente; nunca podem carregar o arquivo inteiro em memória.
- Os arquivos ficam em uma árvore privada gerenciada pelo aplicativo, fora do
  banco. O proprietário poderá abrir a pasta ou exportar uma cópia pelo CRM e,
  por serem arquivos locais, também consegue consultá-los pelo Windows. Alterar,
  renomear ou excluir diretamente arquivos já gerenciados não atualiza os
  metadados nem a auditoria; essas ações devem ser feitas pelo CRM.
- O cliente deseja importar o acervo existente: cerca de 500 documentos antigos
  e 30 a 40 novos. Existem arquivos possivelmente corrompidos; a importação
  precisa produzir relatório e preservar a origem.
- A ficha cadastral em PDF faz parte do MVP.
- O acompanhamento documental é opcional e manual. Anexar ou importar um
  arquivo não cria pendência automaticamente: o documento começa sem status.
  Quando decidir acompanhá-lo, o proprietário pode marcar **pendente** (ainda
  exige providência), **recebido/regular** (conferido manualmente e considerado
  adequado) ou **incorreto/incompleto** (conferido manualmente e com problema),
  e também pode remover o acompanhamento. Esses estados não bloqueiam cadastro,
  edição nem outros anexos e não criam catálogo de documentos obrigatórios.

## Backup, retenção e comunicação

- O backup será feito em **HD externo** e a restauração após perda/troca de
  computador deverá ocorrer a partir dele.
- A proteção do backup poderá usar uma **senha digitada pelo proprietário**. A
  aplicação não deve persistir essa senha no computador, no próprio backup, em
  logs ou no repositório.
- Dados e documentos devem ser guardados, sem prazo de descarte definido.
  Isso não elimina a necessidade de proteger backup, documentar restauração e
  atender eventual solicitação legítima do titular.
- O e-mail remetente da mala direta ainda será informado pelo cliente. Nenhuma
  credencial, conta de teste real ou segredo deve ser adicionado ao repositório.
- O e-mail opcional de cada cliente será um campo próprio, validado, da pasta
  digital; não será inferido de campos livres. Modelos aceitam somente a
  variável `{{nome}}` no MVP. Outras variáveis exigem decisão e teste próprios.

## Contratos e parcelamento — etapa posterior ao MVP

- Todo contrato possui sinal fixo de **R$ 2.000,00**.
- O saldo restante será dividido em uma quantidade `N`, definida no contrato,
  de parcelas iguais, com vencimento no mesmo dia de cada período.
- Os estados persistidos do contrato serão **Ativo**, **Quitado** e
  **Cancelado**. A condição **Em atraso** será calculada automaticamente a partir
  das parcelas vencidas e não pagas de um contrato ativo; não será um estado
  preenchido manualmente.
- Valores em BRL exigem precisão exata e não podem ser calculados com ponto
  flutuante binário. Vencimentos são datas civis, sem horário ou variação de
  fuso.
### Homologado em 19/09/2026 (resposta do cliente via Aglison)

- **Evento que libera o parcelamento:** pagamento integral do sinal fixo de
  R$ 2.000,00. O proprietário registra a data; referência de comprovante não é
  exigida nem armazenada nesta entrega.
- **Primeiro vencimento:** no mês civil seguinte ao pagamento do sinal,
  preservando o mesmo dia como âncora das parcelas seguintes.
- **Dia inexistente no mês calculado:** o vencimento passa para o primeiro dia
  do mês posterior. Exemplo: a ocorrência ancorada em 31 de fevereiro vence em
  1º de março; a ocorrência seguinte continua ancorada no dia 31.
- **Sobra de centavos:** distribuída, um centavo por vez, nas primeiras
  parcelas, para manter diferença máxima de R$ 0,01 e soma exata.
- **Sinal parcelado:** não faz parte desta entrega. O parcelamento do saldo só é
  criado depois do pagamento integral dos R$ 2.000,00.

O responsável pelo produto autorizou a implementação da #29 com essas decisões.
PagBank, juros, multa, boleto, recibo, relatório financeiro e emissão fiscal
continuam fora desta entrega e exigem suas próprias issues.

## Decisões técnicas registradas

- SQLite em arquivo será usado no desenvolvimento e na entrega local; documentos
  serão guardados em filesystem privado. A decisão está na ADR 0003.

## Decisões técnicas ainda necessárias

A ADR 0002 e a issue #57 já definiram e implementaram o shell/empacotamento
Windows, o diretório privado, a primeira execução e a estratégia de atualização
manual. A ADR 0004 definiu o formato criptográfico do backup (DFCRMBK1 v1,
scrypt e AES-256-GCM), cuja implementação foi dividida em #106 e #108–#112.
Custódia da senha, frequência/retenção do HD e outros procedimentos operacionais
continuam para o manual e o aceite em #26/#27. A ADR 0005 definiu a porta e a
estratégia segura de envio/credencial de e-mail; remetente, provedor e volume
continuam pendentes na #46.

## Decisões do time para e-mail (#46) e backup (#44)

Decididas pelo time em 20/09/2026, com autorização do responsável pelo produto,
para não sobrecarregar o cliente com pontos técnicos que não dependem dele. Não
exigem confirmação do cliente e complementam — não substituem — as respostas
ainda pendentes na seção seguinte. Nenhum segredo é definido aqui.

- **Envio da mala direta (#46):** o disparo é feito individualmente por
  destinatário. Falhas comprovadas são registradas e podem ser reenviadas sem
  duplicar mensagens já confirmadas como entregues ao provedor. Resultado
  desconhecido — por exemplo, conexão perdida depois do envio — exige
  confirmação do proprietário antes de nova tentativa. A escolha do adaptador
  (SMTP ou API) e a guarda segura da credencial permanecem com o time, conforme
  a seção seguinte.
- **Lembrete de backup (#44):** o aplicativo alertará o proprietário quando
  estiver há muito tempo sem uma cópia; a periodicidade-alvo do alerta será
  calibrada com a resposta do cliente sobre frequência.
- **Restauração que substitui dados (#44):** substituir dados já presentes é
  suportado, porém exige confirmação explícita e proteção contra perda dos dados
  atuais (restauração em nova geração e troca de ponteiro durável, conforme a
  ADR 0004). Restaurar em instalação vazia permanece o caminho padrão.

## Respostas do cliente sobre backup (20/09/2026, registradas em 01/12/2026)

Respondidas pelo proprietário em 20/09/2026, repassadas pelo Aglison no canal da
equipe e transcritas aqui em 01/12/2026. Nenhuma senha foi informada.

- **Cópia da senha do backup:** um arquivo no celular do proprietário. A outra
  opção citada, um arquivo de bloco de notas no próprio computador, **não conta
  como cópia separada**: fica no mesmo equipamento cuja perda o backup protege.
- **Senha perdida:** o proprietário não quer que o backup fique irrecuperável e
  sugeriu recuperação pelo e-mail dele. Como a ADR 0004 não admite chave mestra
  nem recuperação pela equipe, o responsável pelo produto decidiu em 01/12/2026:
  - backup: manter **duas cópias da senha em locais separados** (o celular e um
    segundo local ainda a definir pelo proprietário, fora do computador e do HD),
    sem recuperação pela equipe;
  - login do CRM: a recuperação por e-mail vale para a **senha de acesso**, com
    código enviado ao e-mail do proprietário, depois que o remetente da #46
    estiver configurado. Exige issue e decisão de segurança próprias.
- **Versões no HD:** manter as **2 cópias mais recentes** e apagar as
  anteriores. Implementação na #117.

## Perguntas em aberto aguardando o cliente

Enviadas ao cliente em 15/09/2026 e reforçadas em 20/09/2026. As de backup
respondidas estão na seção anterior; as demais seguem **aguardando resposta**. Os pontos técnicos e operacionais que não dependem do cliente já
foram decididos pelo time (seção acima); permanecem abaixo somente as
informações e preferências que apenas o proprietário pode definir. Enquanto não
forem respondidas, as issues abaixo permanecem bloqueadas. Nenhuma senha,
credencial ou segredo deve ser registrado aqui — apenas as decisões escolhidas.

### E-mail da mala direta (issue #46 — bloqueia #25)

1. Qual é o endereço e o nome de exibição do remetente? Informe apenas esses
   dados públicos, nunca senha, token ou código de recuperação.
2. Qual provedor/conta de e-mail já utiliza? A conta permite SMTP e senha de
   aplicativo, ou o provedor oferece outro mecanismo de envio autorizado?
3. Aproximadamente quantos destinatários espera alcançar por lote e com que
   frequência? O limite técnico será definido conforme as regras do provedor.

O envio individual por destinatário e o reenvio automático somente de falhas
comprovadas já foram decididos pelo time (seção anterior); resultados
desconhecidos exigem confirmação para evitar duplicidade. O time escolherá o
adaptador SMTP ou API depois de conhecer o provedor. A credencial deve ficar
fora de arquivos, banco, backup, logs e repositório: para o aplicativo Windows,
avaliar Windows Credential Manager/DPAPI ou entrada a cada sessão. Nenhum
segredo deve ser pedido ou registrado nesta issue.

### Backup e restauração por HD externo (issue #44)

Já confirmado: o backup usa uma senha digitada pelo proprietário, com duas
cópias guardadas e 2 versões no HD (seção anterior).

1. Qual é o segundo local da cópia da senha do backup, além do celular, fora do
   computador e do HD (por exemplo, papel em cofre ou gerenciador de senhas)?
   Não informe a senha à equipe.
2. Quem deverá poder restaurar o backup em um computador substituto: apenas o
   proprietário ou também uma pessoa de confiança indicada por ele?
3. Com que frequência pretende conectar o HD e fazer backup? (O lembrete no
   aplicativo já está decidido pelo time; aqui basta a periodicidade que você
   pretende manter.)
4. A restauração será usada apenas em uma instalação vazia ou também poderá
   substituir dados já presentes? (A proteção — confirmação explícita e resguardo
   dos dados atuais — já está decidida pelo time; aqui basta você indicar se
   prevê esse uso.)
5. O computador e o HD externo já usam senha do Windows e proteção de disco
   (por exemplo, BitLocker)? Essa resposta ajuda a orientar a operação, mas não
   substitui a criptografia do backup.

A recuperação do acesso à conta do CRM após esquecer a senha de login ficou
encaminhada para código por e-mail (seção anterior); a senha do backup não deve
revelar nem reutilizar a senha de login.

O formato criptográfico, o snapshot consistente, a validação e a ativação
recuperável com rollback foram definidos pelo time na ADR 0004 e estão
decompostos nas issues #106 e #108–#112. A senha do backup não será persistida
pelo aplicativo nem incluída no backup. As respostas acima calibram a operação
e o aceite; não bloqueiam as entregas técnicas.
