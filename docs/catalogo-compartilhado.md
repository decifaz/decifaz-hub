# Catálogo compartilhado

Parte 1 de Comercial e Gerencial. Depende do PR #19, base `44afc1d7aa54228b3402f78159d22e1150cc8f55`. Sem publicação em produção.

Administração cadastra, edita e arquiva soluções no próprio espaço; Comercial consulta e seleciona as ativas na triagem e na proposta. Campos: nome único por espaço, categoria, descrição, itens de escopo e situação, sem dados financeiros. A RPC compara revisão e devolve os dados atuais em conflito para revisão explícita.

O catálogo da demo era estático. `20261116030000_catalogo.sql` cria `hub_solutions`, RLS, RPC e snapshots. Inicializa as oito soluções da demo em espaços existentes e novos, sem tocar em membros. Os textos iniciais devem ser detalhados pela Administração. GPT Sites retornou projeto não encontrado; referência: demo e identidade oficial.

Selecionar solução não duplica lead/projeto. A composição adiciona itens ao escopo sem repetir linhas idênticas. Cada proposta guarda snapshot não financeiro identificado por ID/revisão. O bloqueio do lead, o versionamento, o controle de preços e o aceite administrativo permanecem nas RPCs existentes. Snapshots herdados permanecem estáveis quando o catálogo muda; versões anteriores preservam escopo e condições. Arquivadas saem das novas seleções, mantendo registros históricos. A triagem valida novas seleções no servidor. Manutenção com subject nulo é um caminho confiável do servidor, não uma API disponível ao usuário do app.

Usuários do app não têm escrita direta no catálogo. A RPC exige Administração ativa do espaço. Views continuam removendo preços e condições para papéis restritos; leitura dos JSONs brutos continua revogada.

Validação: `npm run check`; `node scripts/local-validation.mjs catalog-real.spec.mjs`. Contas fictícias cobrem arquivo, isolamento, API financeira restrita e snapshots de duas versões. SHA e checks finais: PR da branch `feat/catalogo-compartilhado`.

Publicação futura: integrar #19, atualizar base, dry-run/aplicar `20261116030000`, conferir grants/RPC/triggers, depois frontend. Edge sem mudança de runtime. Recuperação: frontend do #19 mantendo catálogo, snapshots, migração e restrições. Sem apagar dados ou liberar JSON. PRs seguintes dependem deste; publicação requer autorização separada.

## Ampliação do portfólio

Em **Catálogo de soluções**, Administração pode abrir **Sugestões para ampliar o catálogo**, selecionar uma solução e revisar o formulário de cadastro pré-preenchido. As opções abrangem atendimento e IA, presença digital, sistemas e dados, consultoria, segurança, infraestrutura e manutenção, além de exemplos por segmento. A RPC existente grava apenas após salvar. A sugestão começa com **Solução ativa** desmarcada. Marque para habilitar novas seleções quando o escopo estiver correto. Descrições e itens são pontos de partida para revisão interna.

As sugestões com nome ou equivalente já presente no espaço ficam fora da lista, inclusive quando o cadastro está arquivado. Use **Mostrar arquivadas** para revisar versões já cadastradas. A busca procura nome, categoria, descrição e itens de escopo, com ou sem acentos. Alternativas locais com outros nomes continuam sujeitas à revisão da Administração. Nenhuma solução é inserida automaticamente em espaços existentes ou novos.

## Como interpretar o avanço comercial

| Evidência no Hub | O que permite afirmar |
| --- | --- |
| Solução selecionada na negociação ou na triagem | Foi identificada como possibilidade. |
| Diagnóstico concluído | Os critérios do diagnóstico foram registrados. A confirmação de aderência por solução ainda não tem evento próprio. |
| Solução na versão enviada da proposta | Foi proposta com o escopo daquela versão. Um rascunho indica preparação. |
| Solução da versão aprovada vinculada a contrato formalizado | Foi registrada na contratação. Aceite da proposta e formalização são confirmações distintas. |

A ampliação do portfólio é de frontend. A publicação segue o fluxo de PR para dev e promoção posterior. Em caso de recuperação, volte ao frontend anterior. Os cadastros gravados usam o formato normal do catálogo e permanecem disponíveis.

Uma próxima avaliação deve medir necessidades e aderência por solução na negociação, com segmento de referência verificável. Use apenas eventos explícitos ao publicar indicadores por segmento. A falta de confirmação deve permanecer visível como informação indisponível.
## Recuperação de gravação

O catálogo preserva os campos após recusas de sessão, permissão e conexão. Se o servidor recusar um nome duplicado, procure a solução também entre as arquivadas. Conflitos de revisão exibem a versão atual e permitem recuperar o rascunho para conferência antes de salvar.
