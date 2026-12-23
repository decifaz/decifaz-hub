# Acordo interno e formalização comercial

Na Triagem comercial, procure a oportunidade e abra **Formalização e acordo interno**. O Dashboard indica a quantidade de negociações com pendências e abre a fila comercial. A fila da jornada indica revisões do contrato e divisões pendentes relacionadas ao usuário; Administração vê as pendências do espaço. A fila mostra até 50 registros e não expõe valores.

## Revisar o contrato

Quem conduz a negociação pode indicar um integrante com papel Administração, a referência do rascunho, o PDF privado opcional e o prazo. O solicitante e Administração/Financeiro podem baixar a versão anexada; os demais integrantes não recebem o arquivo. O sócio indicado registra aprovação interna ou ajustes. A referência não substitui o documento assinado: use o fluxo de formalização da proposta para anexá-lo e confirmar a contratação. O Hub não envia e-mail nem assina documentos nesta entrega.

## Distribuir a receita

Administração escolhe a base por oportunidade: bruto recebido, líquido após deduções acordadas ou outra base descrita. Informe moeda, parcela da Decifaz, participantes técnicos ativos, valor de referência opcional, condições e data opcional de revisão. A parcela técnica é o complemento até 100%. Dentro dela, distribua 100% entre os técnicos (ou delegue a divisão a um participante). Exemplo fictício: R$ 1.200, 20% Decifaz e 80% equipe resultam em R$ 240 e R$ 960; 60% e 40% da parcela técnica equivalem a R$ 576 e R$ 384 da referência.

A delegação permite a um integrante técnico preencher apenas a divisão e enviá-la para aprovação. Administração registra a referência do acordo e aprova a versão persistida. Ao alterar uma versão aprovada, a aprovação anterior permanece no histórico; a nova fica pendente. A estrutura vale por oportunidade (cada negócio independente mantém seu próprio acordo), acessível antes e depois de criar projeto ou contrato. O mesmo acordo aparece na aba Regime financeiro do projeto quando a proposta possui oportunidade vinculada.

Administração e Financeiro veem valores e históricos. O delegado vê a própria tarefa e os percentuais técnicos, com acesso explícito somente ao valor de referência da parcela técnica para dividir, sem valor total de referência, participação da Decifaz ou condições protegidas. Outros integrantes veem apenas estados operacionais e dados da solicitação que lhes dizem respeito. A identidade vem dos vínculos ativos, nunca de apelidos. A desativação revoga o acesso; nenhum registro antigo é convertido.

A revisão do contrato e a aprovação da divisão são decisões internas distintas. A divisão pendente não bloqueia o contrato. Valores calculados são estimativas sobre a referência escolhida, sem baixa, cobrança, despesas, transferência, lançamento ou apuração automática. A titularidade de recebimentos continua no Financeiro e o regime do projeto continua disponível para condições históricas. A data de revisão entra na fila interna quando chega ao dia indicado no fuso de Fortaleza; não dispara e-mail nem automatiza renegociação.

## Publicação

Migração exclusiva 20261222120000: tabela privada de versões, funções de leitura e gravação com autorização, controle de revisão e recibos idempotentes. Não modifica os registros existentes, as tabelas de valores ou os fluxos de formalização. Aplicar antes do frontend, somente após CI aprovado e revisão. Recuperar pelo frontend anterior, mantendo dados, restrições e histórico. Nenhuma migração precisa ser revertida para recuperar o frontend.
