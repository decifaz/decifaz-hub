# Operação argentina

## Cadastro e identificação

Na ficha, selecione Argentina em **Localização**. **Identificação e formalização** passa a oferecer CUIT opcional, inclusive para profissional autônomo ou pessoa física. Informe os 11 dígitos conhecidos, com ou sem hífens. O banco normaliza e valida a estrutura do campo. A informação é declarada no cadastro, sem consulta de titularidade, situação fiscal ou documento externo.

O CUIT não altera a classificação comercial, verificação, dados contratuais ou etapa da negociação. O cadastro continua aceitando apenas o nome. Identificadores anteriores permanecem gravados ao trocar o país. A ficha usa a revisão e a autorização do CRM. Busca, relatórios, CSV e impressão continuam sem a nova coluna fiscal.

A ARCA descreve o CUIT como identificador fiscal usado por autônomos, comércios e empresas e exige 11 dígitos na consulta. [Ajuda da ARCA sobre CUIT](https://arca.gob.ar/monotributo/ayuda/CUIT.asp) · [Consulta de contribuintes](https://consultas-web-fe-consultas-web-fe-app.arca.gob.ar/).

## Cobertura e próximos pontos

- Endereços, códigos postais e telefone internacional usam os fluxos atuais. A ficha pode operar sem sede conhecida.
- Propostas e contratos permitem BRL e ARS. Somar ou converter moedas exige um recorte e regra explícitos. Valores negociados nunca são recalculados quando um câmbio muda.
- Emissão de documentos em espanhol, calendário de manutenções fora da mensalidade, custos de infraestrutura em outras moedas, caixas por moeda e permissões por unidade operacional precisam de validação separada. A ficha mantém os responsáveis do espaço.
- A divisão excepcional por projeto precisa de base de cálculo, elegibilidade e aprovação documentadas antes de gerar previsões ou repasses. Nenhum cadastro antigo recebe percentual de forma automática.

## Publicação e recuperação

Aplicar primeiro 20261212033612_cuit_na_ficha.sql e verificar a RPC e a edição da ficha argentina em ambiente isolado. Publicar o frontend após os checks. Em caso de regressão de interface, restaurar o frontend anterior e preservar o campo, a auditoria e os cadastros.