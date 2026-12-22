# Regimes de projeto e parcerias

## O que o Hub registra

Na ficha do projeto, Administração e Financeiro podem consultar **Regime financeiro**. Administração pode preparar um rascunho para o projeto inteiro ou para um serviço do escopo aprovado. As opções são projeto pessoal, expansão incentivada, projeto colaborativo e projeto da empresa. Participantes são integrantes ativos selecionados por identificador. Aprovar é uma operação separada e exige referência verificável, como a ata ou o termo que confirma as condições.

Uma aprovação registra uma revisão imutável com autor e horário. Um novo rascunho não substitui a aprovação anterior. O servidor rejeita a gravação de uma revisão desatualizada e devolve conflito para nova conferência. A versão mais recente aprovada continua visível enquanto houver um rascunho pendente. Existe uma trilha independente por projeto ou serviço. Quando houver condições de projeto e de serviço, a interface exibe ambas em seus escopos. Precedência para cálculo ainda precisa de definição.

| Informação | Fonte atual | Como interpretar |
| --- | --- | --- |
| Valores contratados | Contrato e versão aceita | Valor acordado, na moeda de origem. |
| Previsão de recebimento | Competência em `hub_receivables` | Valor esperado, sujeito a baixa parcial e estorno. |
| Valores recebidos | `hub_receipts` pela data efetiva | Pagamentos registrados contra a previsão. O registro não identifica por si só titularidade ou disponibilidade da Decifaz. |
| Custos | Despesas e obrigações, com vínculo quando confirmado | Vencimento e pagamento informado continuam separados. |
| Remuneração e parte da Decifaz | Condições registradas no regime | Informação do acordo, sem valor apurado ou movimentação automática. |
| Resultado financeiro por parceria | Em definição | Exige valores por titularidade, custos elegíveis, moeda e regra de cálculo aprovada. |

## Decisões para apuração e contabilização

**Situação em 20/12/2026:** os sócios ainda precisam definir a política de distribuição. A administração registra condições específicas e titularidade dos recebimentos com evidência. A base de cálculo (bruta ou líquida), as atividades elegíveis, custos/impostos, precedência por escopo e o momento de apuração/repasse permanecem em aberto. Percentuais discutidos continuam sem aplicação automática. Essa pendência aparece na tela de regime do projeto.

Antes de usar as condições para calcular, confirme quem recebe os valores em cada escopo, qual base incide sobre receita efetivamente recebida, como tratar impostos, custos, estornos e câmbio e de que forma um serviço compartilhado substitui ou complementa a regra do projeto. Atividade individual e participação compartilhada podem ser registradas separadamente quando houver evidência. Percentuais discutidos que ainda dependem de confirmação permanecem fora do cálculo.

O registro da decisão não cria previsão, pagamento, despesa, recebimento ou saldo. Nenhum projeto antigo é classificado automaticamente. A titularidade precisa ser conhecida antes de tratar recebimento de terceiro como caixa disponível da empresa.

## Testes, publicação e recuperação

A migração `20261212051333_regimes_projetos.sql` adiciona tabela de revisões e RPC, sem alteração em registros existentes. A leitura é restrita a Administração e Financeiro ativos do próprio espaço. Gravação e aprovação são restritas a Administração, via RPC com revisão e recibo. Testes fictícios cobrem acesso negado, isolamento, concorrência, aprovação e preservação dos lançamentos.

Em publicação autorizada, aplique a migração antes do frontend. Verifique as permissões e a aprovação em homologação. Se houver regressão de interface, recupere o frontend anterior, preservando os registros e a auditoria no banco.
Confira a destinação efetiva de um pagamento em [Titularidade dos recebimentos](titularidade-recebimentos.md). O vínculo do projeto contextualiza a decisão. A operação de titularidade registra valores comprovados no recebimento, com trilha própria.