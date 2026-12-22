# Relato de negociação externa

Na Jornada comercial, escolha **Registrar negociação externa**. Selecione o cadastro existente ou informe o nome da nova empresa. Preencha o serviço, o país e a situação informada. Quando souber, registre a data da negociação ou da comunicação. A data informada aparece separada do horário em que o relato entrou no Hub.

- **Condições negociadas** indica que houve negociação fora do Hub.
- **Concordância comercial informada** registra o relato de concordância. O painel mostra separadamente aceite da proposta, formalização, início do projeto e recebimento registrado.
- **Escopo, evidência e pendências** aceita descrições e referências. Documentos privados seguem os fluxos de proposta e contrato.
- **Condições informadas** permite registrar BRL ou ARS, implantação e manutenção. Uma manutenção sem periodicidade confirmada fica com **Periodicidade a confirmar**. A Administração informa os valores. A leitura requer acesso financeiro.

Ao criar um relato, o Hub inicia uma oportunidade em **Negociação**, vinculada à empresa e ao integrante selecionado. Se já existe uma oportunidade, use **Anexar relato externo** na aba Negociação. Para complementar, escolha **Revisar relato externo**. Uma alteração simultânea preserva o rascunho e exige revisão antes de repetir.

O relato conserva o que foi informado. Registre aceite, anexos, contrato e recebimento nos fluxos próprios, após conferir a proposta vigente. A formalização segue vinculada à versão aceita. As condições relatadas não alimentam automaticamente propostas, previsões, projetos, receitas ou comissões.

No campo **País**, pesquise pelo nome ou pelo código e confirme a opção. O relato guarda o país informado, separado da moeda e da localização cadastral. Se a gravação falhar, confira a mensagem no formulário e tente novamente com os mesmos dados. O reenvio preserva o identificador da operação enquanto o conteúdo for o mesmo.

## Migração e recuperação

`20261211105130_negociacao_externa.sql` acrescenta a relação privada e os comandos de consulta e gravação. Os comandos verificam espaço e sessão. A consulta comercial omite condições financeiras e recebimentos de quem não possui autorização. A gravação usa recibo de idempotência, revisão do relato e trilha comercial sem detalhes financeiros. O relato principal e a oportunidade nova são gravados juntos.

Valide o caso no Supabase descartável com `node scripts/local-validation.mjs external-negotiation-real.spec.mjs --workers=1`. Revise os checks em `dev`. Se a publicação vier a ser aprovada, aplique a migração antes do frontend e confira os papéis com dados fictícios. Na recuperação, volte ao frontend anterior e mantenha a expansão preservada.

## Valor total sem discriminação

O relato financeiro pode conservar um total negociado sem inferir a parcela de implantação ou o intervalo da manutenção. O total é opcional, na moeda selecionada, protegido pelos mesmos papéis e excluído da linha do tempo pública da oportunidade. Não é somado às parcelas, não gera previsão, cobrança, aceite ou contrato.

Aplique `20261220120000_relato_valor_total.sql` após as migrações do candidato integrado e antes deste frontend. O cliente anterior preserva o total quando omite o campo; sua mudança de moeda é recusada se houver total registrado. Na recuperação, volte ao frontend anterior mantendo a expansão e os relatos. Teste com dados fictícios o acesso restrito, concorrência, reenvio e preservação pelo cliente anterior.
