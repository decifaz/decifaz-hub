# Importação assistida de estabelecimentos

Publicação autorizada nesta rodada, após checks do candidato final. Depende da Prospecção (#27) e da pilha publicada de ficha, CRM e histórico (#24–#26). Migração `20261118020000_importacao_csv.sql`; sem Edge/Auth.

Fluxo: baixar modelo → escolher CSV → mapear colunas → escolher Identificado/Em pesquisa → validar no servidor → conferir dados/erros e possíveis duplicidades → escolher atualizar/criar separado/ignorar → confirmar. Até 1000 linhas e 2 MB por arquivo, UTF-8 ou Windows-1252, separadores `;`, `,` ou tabulação, aspas e quebras internas. O navegador mantém o arquivo somente em memória; não o envia como artefato nem o grava no Git.

Nome é obrigatório; os demais campos são opcionais. WhatsApp aceita DDD/número com 55 opcional; site exige HTTP/HTTPS completo. Necessidades são dados a verificar, não diagnóstico confirmado. Não há colunas para preço, orçamento, interesse confirmado, aceite ou Ganho. O servidor recusa essas entradas e etapas avançadas, mesmo por chamada direta.

## Possíveis duplicidades

Critérios verificáveis: nome+cidade normalizados, número de WhatsApp igual ou URL de site equivalente sem esquema/www/barra final. São **indícios**, não prova de que o estabelecimento é o mesmo. O usuário escolhe explicitamente atualizar um candidato, criar separado apesar da coincidência ou ignorar. Para atualizar, selecione o cadastro e marque os campos propostos que quer aplicar. Campos desmarcados preservam os dados atuais, inclusive quando o nome serviu para localizar a ficha. Um campo vazio selecionado solicita limpeza, quando as regras do cadastro permitem. A revisão desatualizada exige uma nova confirmação.

Importações no mesmo espaço serializam detecção/gravação. Se surgir um candidato depois da prévia, a criação retorna para decisão. Isso não impõe unicidade universal nem impede um cadastro manual independente; futuras coincidências continuam sujeitas à revisão humana.

## Falha parcial e retomada

Cada linha confirmada é uma transação independente, incluindo auditoria e recibo idempotente. O identificador deriva de espaço, ator, conteúdo do arquivo, mapeamento, etapa e posição da linha; não contém dados legíveis. Repetir a mesma operação devolve seu resultado, inclusive depois de recarregar e reenviar o mesmo arquivo/mapeamento. Nunca muda uma gravação já confirmada silenciosamente. Mudança de conteúdo/mapeamento constitui nova operação e passa novamente pela detecção de duplicidades.

Erros por linha não desfazem linhas confirmadas. Linhas inválidas ou sem decisão não são gravadas. Retome pendentes ou baixe as rejeitadas, corrija e envie outro arquivo. Não há promessa de transação única para o arquivo inteiro. A prévia consulta linha a linha para manter o consumo limitado; lotes grandes podem levar mais tempo.

## Publicação e recuperação

Após aprovação e #27: dry-run exclusivo `20261118020000` → aplicar/verificar função, grants, isolamento, revisão, duplicidade concorrente e recibos → frontend. Recuperar frontend #27 mantendo RPC/recibos/auditoria e registros. Não excluir linhas importadas automaticamente como rollback. Testes e resultados finais ficam no PR.

Regressões ampliadas: falha recuperável de rede e retomada do mesmo arquivo após recarregar o navegador, sem novo cadastro para linha já confirmada.

## Colar JSON

Na mesma importação de estabelecimentos, selecione **Colar JSON** e use o exemplo fictício para ver o formato. O documento tem versão 1 e uma lista records. Cada registro pode ter name, segment, city, notes e um objeto profile com os campos cadastrais do modelo CSV, exceto region e address legados. Cep, telefone e identificadores são texto. Inclua a fonte da informação em notes. A importação não interpreta texto livre nem confirma diagnóstico.

Omita os campos desconhecidos. Texto vazio representa uma limpeza explícita durante uma atualização. A prévia usa a mesma RPC do CSV, identifica duplicidades, informa linhas inválidas e exige confirmação. A ordem de chaves e os espaços de formatação não alteram o recibo de uma operação com os mesmos dados e a mesma ordem de registros. O stage só pode ser Identificado ou Em pesquisa. Aceite, Ganho e valores continuam nos fluxos próprios.

## Atualização seletiva (candidato em revisão)

CSV e JSON usam a mesma seleção. Trocar o cadastro ou receber conflito limpa a seleção anterior para evitar confirmar outra revisão sem conferir. Campos relacionados, como município, código IBGE e UF, precisam formar uma combinação válida com os dados da ficha. O servidor aplica as normalizações e a auditoria já usadas na edição do CRM. Etapa, triagem, oportunidades, propostas e vínculos continuam nos fluxos de origem.

**Baixar relatório do lote** exporta a situação de cada linha e os nomes dos campos aplicados e preservados ou pendentes. O relatório não leva os valores da empresa. Num recibo antigo sem seleção, informa que não há detalhes por campo. **Baixar linhas para corrigir** inclui os valores importados das linhas que não foram concluídas para permitir corrigir e reenviar.

A migração 20261212031736 adiciona a RPC hub_import_lead_fields. Revise a ordem no dry-run, aplique primeiro a migração e confira os grants, o isolamento, a revisão e o recibo. Depois publique o frontend. Em caso de regressão, recupere o frontend anterior: a RPC anterior continua disponível e os recibos novos ainda são reconhecidos na prévia. Mantenha as alterações já registradas, a auditoria e os recibos.