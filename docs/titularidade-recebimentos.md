# Conferência da titularidade dos recebimentos

Em **Financeiro → Titularidade dos recebimentos**, selecione um lançamento do mês e prepare a conferência. Informe quanto pertence à Decifaz, quanto pertence a terceiros e a referência que confirma esses valores. O restante fica sem titularidade conferida. Para registrar que todo o valor pertence a um integrante ou a outro terceiro, informe zero para a Decifaz e o valor integral para terceiros.

A soma de partes identificadas tem de caber no recebimento original, na moeda de origem. Os totais do mês distinguem os montantes identificados da Decifaz, de terceiros e em aberto. Estornos ficam fora desses totais. A conferência anterior permanece consultável. A parcela da Decifaz indica titularidade identificada no lançamento. Disponibilidade em conta, repasse e resultado líquido dependem de registros próprios.

## Separação de registros

- Recebido continua representando o pagamento registrado contra a previsão. O painel de titularidade compara o mesmo recorte por data efetiva, exclui estornos e separa moedas.
- Uma conferência gera uma nova revisão com autor e data. A revisão anterior permanece no histórico. Alterações concorrentes exigem conferência da versão atual.
- Administração e Financeiro ativos podem consultar e registrar. Usuários do app gravam pela RPC. A operação só aceita o recebimento exato do espaço, proposta, espécie e competência. Campos de conferência não são anexados ao CSV anterior nem reconstroem fechamentos financeiros históricos.
- A classificação do regime aponta as condições do acordo. A conferência registra a destinação comprovada do pagamento. A aplicação de percentuais e a apuração de custos ainda dependem de política aprovada.

## Publicação e recuperação

Aplique a migração `20261212095712_titularidade_recebimentos.sql` antes do frontend, após aprovação. Verifique permissões e recusa de estornos em homologação. Em caso de recuperação, volte ao frontend anterior e mantenha as conferências, os recebimentos e o histórico.