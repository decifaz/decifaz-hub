# Jornada comercial por oportunidade

Atualização de 29/11/2026: #53 → #55 publicados e mesa ativada após a homologação. [Registro da publicação](publicacao-comercial-2026-11-29.md). As notas de rascunho abaixo preservam o contexto da implementação.

Entrega em rascunho sobre #50 → #51 → #52. Main conferida em 29/11/2026: `383db746`. Nenhuma migração remota, merge ou publicação desta entrega está autorizada. Não alterar registros reais, e-mail ou transmissão experimental.

## Decisões aprovadas

- Empresa conserva dados cadastrais, contatos e pesquisa; oportunidade tem negociação, etapa, situação, responsável, diagnóstico e próxima atividade independentes.
- Uma negociação legada por empresa, sem separar o histórico por inferência. IDs, documentos, versões, valores e autoria anteriores permanecem. Ganho antigo não comprova contrato formalizado.
- Projeto é opcional na formalização: criar, vincular existente ou continuar sem projeto. Previsões financeiras exigem confirmação, sem baixa/cobrança/envio automáticos.
- Contratação concluída permanece fechada. Novo contato cria outra oportunidade vinculada à anterior; pausadas/recusadas podem ser retomadas com contexto breve.
- Etapas orientam, não obrigam sequência ou preenchimento de avaliação. Score mantém sete critérios e 0–15; desconhecido não vira zero. Fechado é exceção protegida: exige formalização administrativa.

## Modelo e compatibilidade

`20261129010000_oportunidades_comerciais.sql` cria oportunidades, diagnóstico por oportunidade e histórico. Acrescenta referências aos registros existentes sem mover IDs nem reescrever versões. O preenchimento técnico suspende apenas os gatilhos de usuário que estavam ativos e restaura seu estado, evitando revisão/auditoria fictícias na migração. Não cria acontecimentos retroativos.

Comandos antigos de empresa continuam operando a oportunidade padrão/legada. Nunca escolhem a mais recente. Comandos novos usam ID de oportunidade, revisão esperada e operação idempotente; estado, ação e auditoria são transacionais. Contexto interno liga registros filhos à negociação e impede que uma ação independente modifique o funil/acompanhemento legado da empresa. Vínculos entre empresas/espaços/oportunidades distintas são recusados no servidor.

O registro de empresa permanece compartilhado. Alterar contato ou endereço não duplica a empresa nem cria outra negociação. Responsáveis antigos sem ID são conservados como texto, sem associação por nome. Vínculo desativado permanece legível, mas não recebe nova atribuição.

## Validação e recuperação

Somente contêiner local `supabase_db_decifaz-hub-e2e`; não reinicializar uma pilha usada por prévia. `node scripts/opportunity-local-migrations.mjs 20261129010000` aplica apenas a migração indicada, sem reset. `node scripts/local-validation.mjs opportunities-real.spec.mjs --workers=1` cobre legado, duas negociações, uma empresa já ganha, reenvio, concorrência, retomada, auditoria, atividade/follow-up, RLS, isolamento e desativação.

Publicação futura: expansão de oportunidades → frontend compatível da jornada → formalização/documentos/financeiro. Conferir inventário remoto por leitura e dry-run exclusivo a cada fase. Recuperação do frontend mantém expansão, referências e auditoria; os comandos antigos continuam apontando ao legado, sem mesclar novas oportunidades. Não excluir oportunidades, revogar histórico nem restaurar JSONs financeiros brutos. Matriz de transições, migrações seguintes e evidências são completadas na pilha integrada antes da revisão.
# Mesa contextual (segunda entrega)

## Matriz de atendimento das 14 solicitações

| Item | Entrega e tela | Legado e decisão | Evidência automatizada |
|---|---|---|---|
| 01 Triagem central | Jornada em Triagem, Central e Prospecção; selecionar/cadastrar empresa e criar ciclo | Cadastro curto; nenhuma empresa duplicada ao iniciar outro ciclo | `opportunity-desk-real`, `opportunity-journey-real` |
| 02 Etapas orientativas | Onze etapas estáveis, livres, separadas da situação | Etapa não fabrica reuniões, diagnósticos ou contratos | `opportunities-real` |
| 03 Contexto | Ação principal por etapa, detalhes e outras ações progressivos | Reutiliza editores publicados, abas e apresentação limpa | `opportunity-desk-real` e capturas |
| 04 Interações simples | Observação voluntária e eventos automáticos das ações relevantes | Nenhum registro obrigatório de cada mensagem; abrir canal não registra contato | `opportunities-real`, regressões de prospecção |
| 05 Desfecho em qualquer etapa | Andamento, espera, pausa, desinteresse, falta de aderência e cancelamento | Recusa/cancelamento exige motivo; fechamento somente pela formalização | `opportunities-real` |
| 06 Retomada | Retomar ciclo pausado/perdido, com contexto; nova oportunidade após contratação | `previous_id` preserva relação sem alterar ciclo fechado | `opportunities-real` |
| 07 Próxima ação | Título, integrante ativo por ID e prazo; atividade persistida única | Opcional; conclusão/follow-up reaproveitam comando transacional existente | `opportunities-real`, `activity-work-real` |
| 08 Pipeline | Lista/pipeline agrupado por etapa, página de 25, filtros no servidor e CSV completo | Dados da mesma oportunidade; implantação e mensalidade potenciais separadas, só com acesso financeiro | `opportunity-formal-real` (61 oportunidades/CSV) |
| 09 Propostas | Versões, snapshot, canal/data/evidência de envio e documentos PDF privados | Nenhum envio externo; documento de versão não sobrescreve anteriores; preço continua administrativo | `opportunity-journey-real`, `concurrency-real` |
| 10 Formalização | Aceite administrativo + PDF assinado + responsável/início + confirmação | Contrato gerado sem recadastro; início futuro aparece Agendado; legado não exige documento retroativo | `opportunity-formal-real` |
| 11 Integração | Contrato, projeto opcional e previsões explicitamente confirmadas na mesma transação | Ledger financeiro original; nenhum recebimento, cobrança ou mensagem automática | `opportunity-formal-real`, `financial-week-real` |
| 12 Empresa × oportunidade | Vários ciclos e contratos por empresa, filhos vinculados por oportunidade | Uma negociação legada por empresa, sem inferir divisões ou responsáveis | `opportunities-real` e ensaio de expansão |
| 13 Histórico | Eventos por negociação, ator e data do servidor; paginação de 50 | Não reconstrói acontecimentos passados; auditorias anteriores permanecem consultáveis | `opportunity-formal-real`, rollback por falha na auditoria |
| 14 Usabilidade | Cadastro curto, contexto persistido, abas, orientação curta, conflito explícito | Identidade e componentes publicados; nenhum fluxo obrigatório de onze formulários | Navegador desktop/celular, dois temas e duas sessões |

Os três PRs novos são dependentes de #52. Não houve merge, migração remota,
alteração de registros reais, envio de e-mail ou publicação desta jornada.

## Contratação, documentos e financeiro (terceira entrega)

A proposta aceita abre formalização, não Ganho. A confirmação administrativa
seleciona a versão aprovada atual, exige PDF privado e permite não abrir projeto,
criar um projeto com o snapshot ou vincular um da mesma oportunidade. Contrato,
metadados do documento, eventual projeto, previsões e fechamento são atômicos.
Upload vem antes: uma falha transacional deixa apenas o arquivo privado sem
vínculo e sem download público, permitindo repetir a confirmação. Não há limpeza
automática desses uploads nem validação criptográfica da assinatura.

Valores definitivos vêm da versão aprovada. Mudá-los exige nova versão e novo
aceite; o contrato não altera snapshots anteriores. PDFs de propostas/contratos
podem conter condições comerciais: leitura exige papel financeiro e upload exige
Administração. Comercial consulta o escopo redigido pela view, nunca o JSON bruto.

Se confirmadas, as previsões usam **as mesmas** `hub_receivables` e chaves
proposta/tipo/competência. O vínculo com projeto deixa de ser obrigatório e ganha
vínculo opcional com contrato. As projeções financeiras usam o responsável explícito
do contrato; no legado de projeto, mantém-se apenas a identificação conhecida, sem
associar contas por nome. Implantação ocorre no início; mensalidades usam o dia
do início, limitadas ao último dia do mês (inclusive fevereiro e anos
bissextos), até o término. Horizonte inicial: um ano; o agendador interno existente
o estende para hoje + 365 dias, sem navegador e sem habilitar e-mail. Reexecução e
concorrência não duplicam competências. Nenhum pagamento é criado.

Cancelar/encerrar contrato interrompe novas gerações; previsões já registradas
permanecem para conferência, não são apagadas nem representam cobrança realizada.
Uma mudança posterior de condições não reescreve competências existentes ou
fechamentos congelados. Revisão de previsões anteriores continua administrativa.
O filtro de situação em Contratos apresenta **Agendado** quando o início está no
futuro no fuso Fortaleza; o estado persistido continua indicando a vigência
confirmada administrativamente, sem inventar um segundo aceite na virada do dia.

## Métricas e cobertura

Com a jornada ativada, o funil do Dashboard também conta oportunidades, e cada
etapa abre o mesmo recorte no pipeline. O cadastro da empresa não funciona como
uma segunda situação comercial. Ao salvar desinteresse, falta de aderência ou
cancelamento, os acompanhamentos comerciais pendentes daquela oportunidade são
cancelados com auditoria, mantendo seus resultados/histórico. Tarefas de outra
oportunidade da mesma empresa, projetos e suporte permanecem intactos. O formulário
explica a consequência antes de salvar; um plano recolhido por encerramento não
vai ao payload nem bloqueia a validação.

Conversão nova: oportunidades **não legadas**, criadas no período de Fortaleza e
no responsável escolhido; numerador = essas oportunidades atualmente formalizadas
(`won`), denominador = todas as oportunidades dessa coorte. Sem denominador, a
conversão é indisponível. Não é uma taxa histórica imutável nem se soma ao indicador
anterior por estabelecimento. Acompanhamentos contam tarefas comerciais ativas,
com prazo no período, de oportunidades ativas/em espera/pausadas. Os indicadores
legados mantêm seus eventos e cobertura originais. Tempo de resposta do cliente
continua indisponível sem eventos pareados; datas antigas não são reconstruídas.

CSV usa os mesmos filtros da lista, todo o recorte até 25 mil oportunidades,
ordem estável e proteção contra fórmulas. Em Comercial não inclui colunas de
valores; o servidor também retorna valores nulos, mesmo por chamada direta.

## Revisão e conflitos

Cada comando leva revisão e operação estável. Duas gravações com a mesma revisão
não sobrescrevem silenciosamente. A negociação mostra dados atuais e mantém o
rascunho recuperável. Editores de diagnóstico/reunião/proposta congelam a revisão
ao abrir; conflito mostra a versão vigente e exige revisão explícita antes de
uma nova tentativa. Reenvio idêntico retorna o recibo; payload diferente exige
outra operação. Permissões e vínculo ativo continuam verificados no banco.

## Prévia e roteiro curto

`node scripts/start-opportunity-preview.mjs --tunnel <cloudflared-local>` cria
somente fixtures locais, gateway HTTPS com senha e perfis fictícios. Credencial
fica no arquivo ignorado `.validation/opportunity-preview-access.json`, protegido
por ACL; não deve ir a capturas, Git ou logs. URLs/SHAs e resultados não sensíveis
ficam em `.validation/opportunity-preview-public.json` e no artefato de CI.
Validade máxima: 24 horas; depende do processo, Docker, máquina e túnel ativos.
O runner de `opportunity-preview.yml` verifica acesso externo e SHA, sem usar o
Supabase de produção. Uma prévia automática da Vercel não substitui esse ambiente.

1. Entrar como Administração fictícia → Triagem comercial → Pipeline.
2. Abrir duas oportunidades da mesma empresa; conferir situações e próximas ações independentes.
3. Criar empresa/oportunidade com cadastro curto; salvar diagnóstico sem score.
4. Em “Proposta aprovada para formalizar”, abrir Propostas e contratos e conferir a revisão antes de confirmar com PDF fictício.
5. Trocar para Comercial: escopo visível, preços e documento financeiro ausentes; conferir CSV e Indicadores.

Comparação verificável: o cadastro inicial da nova negociação exige somente a
empresa (ou seu nome no cadastro novo), com título opcional; score, próxima ação,
reunião e projeto não são pré-requisitos. Diagnóstico resumido usa três campos,
um obrigatório, sem navegar pela triagem pontuada. A formalização reaproveita
escopo/valores da proposta, em vez de recadastrar contrato e opcionalmente projeto.
Não foram medidos tempos ou pontuações com usuários reais.

`20261129020000` acrescenta os comandos de diagnóstico, reunião e proposta com
controle da revisão da oportunidade e recibo de idempotência. Cada empresa pode
ter negociações independentes. O cadastro inicial pede apenas empresa e nome da
negociação; etapa e situação não exigem percorrer um roteiro obrigatório.

As abas mantêm seus painéis e rascunhos montados. O diagnóstico resumido não exige
score; classificação definitiva continua exigindo os sete critérios. Reuniões
reutilizam roteiro, apresentação limpa e acompanhamento transacional existentes.
Quando há diagnóstico agendado, a ação principal abre a reunião já vinculada,
em vez de sugerir um novo cadastro. Falha na consulta permite tentar novamente.
Novo agendamento exige horário de Fortaleza; horários antigos não são inventados.

Propostas usam a mesma série e as mesmas versões existentes. Comercial envia
apenas escopo; valores e condições permanecem no servidor. Aceite exige
Administração e abre formalização, sem marcar a empresa como ganha nem abrir
projeto automaticamente. A nova mesa fica desligada por espaço até a integração
da formalização. `hub_private.journey_settings` não é gravável pelo aplicativo.

Validação local: `node scripts/local-validation.mjs opportunities-real.spec.mjs
opportunity-journey-real.spec.mjs opportunity-desk-real.spec.mjs`. Os cenários
cobrem legado, negociações simultâneas, conflitos, idempotência, diagnóstico sem
score, reunião/ata única, acompanhamento, preço protegido, aceite administrativo,
isolamento e navegação móvel. Produção não foi alterada.


## Negócios na ficha da empresa

Nos espaços com a jornada comercial ativa, a ficha abre com as negociações em andamento, incluindo responsáveis e prazos disponíveis. O filtro Todas as situações inclui ciclos encerrados. Cada ação abre a negociação exata, com retorno ao mesmo recorte e foco na negociação selecionada. A ação Nova oportunidade desta empresa usa o cadastro atual e o mesmo comando idempotente da jornada. A lista consulta o espaço e o cliente identificados, sob a política comercial existente.
## Negociações registradas fora do Hub

Use o [relato de negociação externa](negociacao-externa.md) para incorporar informações anteriores à jornada sem criar acontecimentos retroativos.

## Aproveitar anotações no diagnóstico

Na aba **Diagnóstico e soluções**, abra **Registrar diagnóstico** ou **Revisar diagnóstico** e escolha **Aproveitar anotações**. Use o resumo de uma reunião já realizada desta negociação ou cole o JSON abaixo. A consulta usa as reuniões que a sessão já tem permissão para ver. Nenhuma reunião é criada ou alterada ao aproveitar o resumo.

```json
{
  "version": 1,
  "source": "Entrevista fictícia da equipe comercial",
  "summary": "Relato fictício sobre agendamento por telefone.",
  "needs": "Confirmar o volume de remarcações.",
  "solutions": "Avaliar integração de agenda."
}
```

Informe a fonte e pelo menos um campo de texto. **Conferir anotações** mostra as sugestões. Campos já preenchidos começam desmarcados, com o texto atual exibido para comparação. Campos omitidos permanecem como estavam. **Aplicar à edição** apenas preenche o rascunho. Ao salvar, o histórico da negociação registra a ação e a ficha mostra a fonte informada nos campos aproveitados.

Use o fluxo para anotações de diagnóstico realizado. O salvamento usa a mesma revisão da oportunidade e conserva pontuação e classificação já registradas. O JSON recusa dados financeiros, critérios de pontuação e comandos. O Hub registra a fonte declarada para consulta, sem verificar a autenticidade de uma ata externa.

A publicação é de frontend. A recuperação volta ao frontend anterior e conserva diagnóstico, fontes e auditoria já gravados.

## Registrar interação na negociação

Em **Triagem comercial**, abra a negociação e escolha **Registrar interação**. Informe o resultado, a data e um resumo. A data começa em hoje no fuso de Fortaleza. Para **Resultado de reunião**, selecione uma reunião realizada daquela negociação. O registro usa a data da reunião, preserva a reunião existente e aceita um resultado de interação por reunião.

**Aguardando resposta** atualiza a situação para **Aguardando retorno**. Os demais resultados registram o que foi informado. Interesse, concordância e desinteresse ficam no histórico. A proposta continua sendo o lugar para comprovar o aceite, e o encerramento permanece na situação da negociação.

**Programar acompanhamento** e **Programar próxima ação** abrem o título, o responsável e o prazo. A etapa sugere um título do catálogo ativo do espaço. Em **Ver sugestões de ação**, escolha outra opção por finalidade ou edite o título livremente. As classificações arquivadas ficam fora das sugestões. As renomeações aparecem em novas escolhas, e o título já registrado na atividade fica preservado. Se já houver uma atividade pendente nesta negociação, o formulário começa pelo título registrado e pede confirmação explícita para atualizar a atividade. A Agenda e os avisos seguem as permissões, os prazos e a atribuição da atividade. O histórico registra a data do contato e a data da gravação separadamente. Os indicadores de interações legadas continuam com a cobertura documentada anteriormente.

A migração `20261211165517_interacao_oportunidade.sql` acrescenta a RPC de interação. Ela usa a revisão da própria negociação, conserva o rascunho em caso de conflito e grava a interação e o acompanhamento na mesma transação. Homologar com `opportunity-desk-real.spec.mjs`. Na publicação, aplicar a migração antes do frontend. Para recuperar, voltar ao frontend anterior e conservar as interações e atividades gravadas.

## Corrigir gravações recusadas

Ao editar atividades ou formalizar um contrato, recusas de sessão, permissão e conexão recebem orientações próprias. A formalização confere término e renovação antes do envio do PDF. O erro de campo aparece junto ao controle e abre a seção correspondente. Os dados preenchidos permanecem disponíveis para correção. O diálogo mantém a proposta escolhida se outra sessão aprovar uma alternativa. Se a versão selecionada ficar indisponível, escolha explicitamente uma versão aprovada. Ao trocar de versão, selecione o PDF correspondente e confira novamente a confirmação administrativa e a decisão sobre previsões. Datas e responsável continuam preenchidos.

A proposta aberta pela ficha preserva o identificador do rascunho ao reenviar depois de uma falha de conexão. O cadastro direto de contratos abre a vigência se o término ou a renovação preceder o início. Na baixa manual, informe uma data até o dia atual em Fortaleza e valor maior que zero. Esses campos são conferidos antes do envio.

Ao registrar uma interação na ficha do estabelecimento, use a data efetiva do contato, até hoje em Fortaleza. Para uma reunião realizada, use a data da reunião. Se houver retomada, informe uma data igual ou posterior à data do contato. Se um responsável ou tipo de ação deixar de estar disponível antes de gravar, o formulário destaca a escolha a revisar e mantém a edição. O registro segue usando a revisão, a transação e a idempotência existentes.

Os formulários conferem os limites de dias do próprio campo antes do envio. A mensagem apresenta a data no formato dia/mês/ano e indica o campo a corrigir. Isso cobre navegadores que aceitam a digitação de uma data fora do limite sem informar a falha à interface. As regras de gravação continuam sendo verificadas no servidor.

### Triagem com informações incompletas

Na triagem aberta pela ficha, **Salvar rascunho** guarda as informações que já estão disponíveis, mesmo quando segmento e cidade ainda faltam. O nome continua obrigatório. Ao escolher **Concluir triagem**, a tela indica o primeiro campo de identificação que falta e só confirma a conclusão depois de validar os demais critérios. O rascunho preserva a etapa comercial e a pontuação ainda não avaliada. As regras de presença digital e evidência valem desde o primeiro salvamento.

## Selecionar empresa na jornada

**Nova oportunidade** e **Registrar negociação externa** usam um único campo pesquisável para escolher a empresa. Abra para ver cadastros ou digite o nome sem precisar reproduzir os acentos. As sugestões mostram município e segmento quando disponíveis. Use as setas e Enter ou clique em uma opção. O Hub grava o identificador da opção selecionada.

A busca consulta o CRM do espaço atual. Respostas de outro termo não aparecem na lista ativa. Se a consulta falhar, **Tentar novamente** preserva a pesquisa. Uma busca sem resultados mantém disponível a criação de uma empresa pelo comando próprio.

## Cobertura das interações das negociações

Em **Indicadores → Negociações independentes**, **Interações da negociação** usa eventos do comando **Registrar interação**. O total e os resultados usam a data informada na interação. O filtro de responsável usa o responsável atual da negociação. A data de início da série é a do primeiro registro gravado no espaço, mesmo que a pessoa tenha informado uma data de contato anterior. A série não reúne anotações livres, eventos automáticos nem interações cadastrais antigas.

**Tempo até o primeiro contato da Decifaz** é a mediana dos dias corridos entre a criação da oportunidade e o primeiro evento **Contato realizado**, com datas no fuso de Fortaleza. Entram na amostra as negociações não legadas cujo primeiro contato ficou no período e ocorreu na data de criação ou depois dela. Um contato posterior no período não substitui o primeiro. Sem amostra, a mediana é indisponível. Tempo de resposta do cliente continua indisponível, pois falta um vínculo explícito entre contato e resposta.

A exportação contém os totais do mesmo recorte carregado na tela. Ela inclui resultados, tamanho da amostra, mediana e início de cobertura. Resumos e valores comerciais não são exportados por esse controle.

A migração `20261212025708_indicadores_interacoes.sql` amplia a resposta de `hub_opportunity_metrics` e indexa os eventos de interação, sem atualizar registros anteriores. Aplicar após a migração de registro de interações e antes do frontend. Para recuperar, usar o frontend anterior, mantendo a série, os eventos e as permissões.

## Evidências por solução

Na aba **Diagnóstico e soluções**, selecionar uma solução marca sua identificação. **Validar solução** registra o reconhecimento explícito de aderência. Essa decisão é separada do resultado da triagem e pode ser retirada enquanto a negociação está editável. Retirar a solução também retira a validação vigente. O histórico conserva as mudanças com ator, data e IDs anteriores e novos. Soluções arquivadas mantêm a evidência anterior e não aceitam nova validação.

O envio comprovado vem da data da versão na proposta. Uma contratação registrada vem do contrato vinculado à versão, com a situação atual do contrato. A ficha pode mostrar ambas as evidências mesmo que a solução não esteja mais selecionada. Os snapshots guardam a referência mesmo após renomear a solução. Propostas antigas sem IDs exibem o nome histórico como uma referência separada. A consulta usa as views e políticas atuais e não inclui valores.

A migração 20261212042758 acrescenta a lista de validações e estende a RPC existente com revisão, isolamento e recibo. Aplique primeiro a migração e valide as operações no ambiente de homologação. Depois publique o frontend. Para recuperar, retorne ao frontend anterior e mantenha as validações e o histórico gravados.

O diretório de responsáveis mantém a última consulta bem-sucedida do próprio espaço durante uma atualização. Uma recusa da consulta limpa o resultado; o servidor continua conferindo vínculo ativo e permissões em cada gravação. Isso evita que uma atualização em segundo plano invalide temporariamente o formulário aberto.

### Diagnóstico de recusas ao salvar proposta

O editor e a mesa de oportunidades passam a distinguir falta de acesso, estabelecimento indisponível, autorização de aceite e condições comerciais, dados inválidos, vínculo de reunião, versão, data, evidência e transição de situação. A interface traduz apenas códigos conhecidos em orientações e preserva o rascunho. A descrição interna do servidor não é exibida automaticamente.

A migração `20261220180000_diagnostico_proposta.sql` expande a RPC de propostas e mantém uma única implementação de gravação com as mesmas verificações, bloqueios, auditoria e restrições financeiras. O contrato de retorno booleano de `hub_save_proposal` continua disponível para o frontend anterior. Em banco ainda sem a RPC nova, o frontend recorre à anterior somente se a API informar que a função não existe. Na mesa de oportunidades, o comando continua atômico e propaga o motivo específico da recusa.

Para publicar após revisão, aplique a migração antes deste frontend e confirme que uma proposta inválida não é gravada, que a versão vigente e as permissões são preservadas e que o frontend anterior continua utilizável. Para recuperar, volte ao frontend anterior preservando a expansão do banco. A regressão `currency-real.spec.mjs` verifica as recusas, compatibilidade e reenvio com dados fictícios.
