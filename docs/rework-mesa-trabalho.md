# Rework da mesa de trabalho

## Ponto de partida e correções P0

A produção respondeu em `hub.decifaz.com.br`, com o deployment READY do SHA `f45d3b2`. A árvore é idêntica à `dev` em `44b056e` na abertura desta revisão. A alteração local fica em PR para `dev`.

| Fluxo | Evidência de partida | Lacuna confirmada |
| --- | --- | --- |
| Cadastro e responsáveis | `lead-details.tsx`, `client-profile.ts` e perfil condicional já publicados | O campo pesquisável dependia do menu nativo e convertia texto idêntico em seleção. |
| CEP e endereços | `address-location.tsx`, `address-lookup.ts` e suites de CRM e perfil | A consulta automática já existia. A mensagem agrupava falha de rede e CEP inexistente. As sugestões apareciam no fim. O conflito não permitia substituir dados explicitamente. |
| Verificação cadastral | `hub_save_commercial_lead`, trigger de classificações e revisão da ficha | O callback descartava a causa da recusa. Um estado Parcial sem critérios podia chegar ao servidor e voltar como um erro de acesso. |
| Negociações, contratos e atividades | `opportunity-desk.tsx`, `opportunity-formalization.tsx`, `activity-editor.tsx` e documentação de jornada | Já há oportunidades independentes, contratos vinculados e acompanhamento atômico. Resta medir continuidade e testar o registro de negociação externa sem fabricar eventos. |
| Moeda, financeiro e projetos | `docs/moeda-por-proposta.md`, `docs/financeiro-compartilhado.md` e revisão financeira | BRL e ARS já têm suporte. A divisão excepcional exige política de base de cálculo, elegibilidade e aprovação. |
| Dashboard, agenda, administração e conhecimento | `docs/hierarquia-e-usabilidade.md`, `docs/ux-diaria.md`, `docs/experiencia-portal.md` e auditorias anteriores em `docs/impeccable/` | A relevância e os passos reais precisam de nova medição na versão atual. As evidências históricas ajudam a selecionar tarefas comparáveis. |

O primeiro candidato limita a mudança ao preenchimento. Os seletores de classificação e integrantes usam escolha explícita por ID, filtro sem acentos e operação por teclado. Consultas de endereço ficam junto ao campo. A troca de um valor já preenchido exige confirmar a diferença. A regra cadastral conserva a validação do banco e indica a primeira correção no formulário. Mensagens genéricas de SQL ficam no servidor.

ViaCEP respondeu com Aracaju para um CEP público, com cabeçalho de CORS. Georef encontrou Cosquín usando a grafia sem acento. Esses smokes comprovam as respostas das fontes no momento da checagem. As regressões controladas continuam simulando os serviços.

## Medição

Para cada percurso do anexo, executar ao menos três repetições com os mesmos dados fictícios em cada revisão. Registrar mediana de tempo entre a primeira interação e a confirmação, telas distintas, interações do roteiro, campos exigidos, preenchimentos repetidos e retomada após falha. Capturar desktop e celular em ambos os temas. Dados de um único cenário ou de uma execução automatizada isolada têm escopo limitado.

## Registros reais

A revisão de registros é separada do PR. As consultas exigem um espaço identificado e uma sessão autorizada. Valores comerciais relatados ficam distintos de aprovação, formalização e recebimento. Falta confirmar a periodicidade das manutenções e a regra de partilha de projetos colaborativos antes de configurar previsões ou repasses.

## Publicação e recuperação

O primeiro candidato altera somente o frontend. Revise o diff em `dev`, rode o CI e compare as jornadas da versão anterior e da candidata antes de abrir a integração de produção. Caso haja regressão após uma publicação aprovada, recupere o último deployment de frontend validado.

## Cadastro rápido no CRM

Em **Captação e CRM → Novo lead**, informe o nome para abrir a ficha. **Salvar e cadastrar outro** grava a ficha, limpa o rascunho e coloca o foco no nome seguinte. Antes, para abrir o formulário seguinte depois de preencher o nome, o roteiro passava por **Salvar lead → Voltar à lista → Novo lead**. Agora, a ação ocupa um clique no caso sem indícios. O formulário completo continua acessível pelas seções opcionais.

No Chromium com API simulada, três repetições em cada combinação de largura e tema confirmaram três cliques no roteiro anterior e um no candidato, entre preencher o nome e abrir o formulário seguinte. O único campo obrigatório continuou sendo o nome. As medianas foram de 558 para 422 ms no celular claro, de 460 para 422 ms no celular escuro, de 524 para 416 ms no desktop claro e de 527 para 417 ms no desktop escuro. Os tempos incluem a execução automatizada do preenchimento e usam rede simulada. No candidato, o foco foi confirmado no nome do cadastro seguinte após o campo voltar a ficar habilitado.

Se houver indício, a tela apresenta os cadastros do próprio espaço. A verificação considera nome e município normalizados, mesmo nome quando algum município ainda não está informado, WhatsApp ou site conforme os critérios da importação. Confirme **Criar cadastro separado** para homônimos ou abra a ficha existente, com o rascunho novo ainda disponível ao voltar. Nenhum cadastro é mesclado pela revisão. A regra vale para o formulário novo do CRM. Outros fluxos de criação continuam com seus contratos próprios.

A RPC de criação pede permissão comercial de escrita e verifica os indícios sob o mesmo bloqueio por espaço usado pela importação. O salvamento reaproveita as validações, a trilha e o recibo da ficha. Se aparecer um novo indício entre revisão e confirmação, a tela pede revisão adicional. O recibo permite repetir uma solicitação gravada sem criar outra ficha.

### Publicação e recuperação

Aplicar somente a migração `20261211163104_cadastro_rapido.sql` antes do frontend. Conferir que a RPC foi concedida apenas a sessões autenticadas e recusa escrita fora do espaço. A versão anterior continua compatível. Para recuperar, voltar ao frontend anterior e preservar a migração e as fichas criadas. Testar com o arquivo `commercial-registration-real.spec.mjs` no Supabase descartável.

## Impressão da ficha

Abra o estabelecimento em **Captação e CRM** e selecione **Imprimir ficha**. Na janela do navegador, escolha a impressora ou salve em PDF. A ficha usa fundo branco nos dois temas e deixa necessidades, evidências e listas extensas continuar na página seguinte. Campos vazios, controles do portal e CUIT ficam fora da ficha impressa.

A correção de impressão altera somente o frontend. Se houver regressão após a publicação aprovada, recupere o frontend anterior.
