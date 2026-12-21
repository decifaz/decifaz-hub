# Financeiro compartilhado

Na seção **Financeiro**, escolha um projeto, selecione implantação ou mensalidade e informe o vencimento. O Supabase copia o valor da proposta aprovada. A implantação pode ser prevista uma vez por projeto. A mensalidade pode ser prevista uma vez por mês de vencimento. Lance cada competência quando houver uma previsão válida.

Ao receber um pagamento, selecione a previsão e informe a data efetiva e o valor recebido. Pagamentos parciais mantêm o restante em aberto. O banco serializa registros na mesma previsão para impedir que o total recebido ultrapasse o valor previsto.

As previsões e os recebimentos ficam em tabelas separadas. O painel exibe total previsto, recebido e saldo. O acesso exige o papel Administração ou Financeiro no espaço. Nesta etapa, os lançamentos são manuais. Edição de previsões e cobranças automáticas ainda precisam de fluxos próprios.

## Visão mensal, atrasos e estornos

O filtro de mês usa o vencimento para previsões e a data efetiva para recebimentos e despesas pagas. O saldo de uma previsão considera todos os recebimentos válidos associados a ela, mesmo quando registrados em outro mês. Dashboard e Financeiro compartilham o mesmo estado de mês nas duas direções; o saldo atrasado do Dashboard também segue esse mês. `financeScope` define as coleções usadas pelos indicadores e pelo CSV. “Todos os meses” remove o recorte em ambos. O filtro “Só previsões atrasadas” afeta apenas a lista de previsões, sem alterar o relatório mensal exportado.

Estorne um recebimento pelo histórico, informando o motivo. O lançamento original permanece visível com a data e o motivo do estorno. O total recebido é recalculado excluindo o lançamento estornado no mês original e o saldo da previsão reabre. Esta é uma correção de registro, sem movimentação bancária.

Cadastre despesas com descrição, vencimento e valor previsto. Na baixa, informe a data e o valor efetivo. Esta versão registra uma baixa integral por despesa.

## Regressão

`npm test` valida os totais por competência e data efetiva. O arquivo `supabase/tests/financeiro_jornada.sql` cobre proposta, aceite, projeto, previsão, recebimento, estorno, despesa e isolamento. Execute com um papel administrativo em um banco de teste já migrado. As fixtures ficam em uma transação revertida.

## Exportação e auditoria

Exporte o CSV pelo mês selecionado ou por todos os meses. O arquivo distingue previsões, recebimentos, despesas previstas e despesas pagas. Recebimentos estornados aparecem com situação própria. A trilha mostra as 30 alterações mais recentes a partir da migração, com data, conta responsável e valores antes e depois.

Para a regressão de interface do financeiro, execute `npm run test:e2e -- shared-finance.spec.mjs` com `VITE_HUB_MODE=shared`, `VITE_SUPABASE_URL=https://mock-hub.supabase.co` e `VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_fixture`. A sessão e a API são simuladas. O teste SQL valida as regras no banco.

## Moeda

Receitas seguem a moeda da proposta de origem, em reais ou pesos argentinos, e os totais aparecem separados por moeda. Despesas são em reais. Veja [Moeda por proposta](moeda-por-proposta.md).

Em projetos com condições especiais, consulte [Regimes de projeto e parcerias](regimes-projetos.md) para registrar escopo, participantes e aprovação. A classificação da titularidade dos recebimentos e a apuração por parceria dependem de regras próprias.