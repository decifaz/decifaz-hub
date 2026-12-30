# Decifaz Hub

Portal de trabalho compartilhado da Decifaz para a rotina comercial, contratos, projetos, reuniões e obrigações internas. React, TypeScript e Vite na Vercel; Supabase Auth, PostgreSQL, RLS e Edge fornecem persistência e autorização por espaço e papéis cumulativos.

Domínio oficial: **https://hub.decifaz.com.br/**. Para começar no portal: **Conhecimento → Base de conhecimento → Início diário dos sócios**, ou **Ajuda → Conhecer o portal**.

Contexto de produto e UI: [PRODUCT.md](PRODUCT.md) e [DESIGN.md](DESIGN.md).

## Começar a usar

1. No CRM, cadastre um estabelecimento ou importe um CSV, confira duplicidades e conclua a triagem com evidências. Registre a abordagem e planeje a próxima ação. A Agenda reúne as atividades; concluir pode criar o próximo acompanhamento na mesma transação.
2. Prepare a proposta em etapas. O aceite administrativo explícito e a confirmação de Ganho permitem abrir o projeto com o escopo e condições aprovados preservados. Pela ficha do projeto, acompanhe entregas, suporte, reuniões, atas e atividades resultantes.
3. Em Contratos, cadastre um contrato existente ou derivado de proposta, informe responsável, vigência e avisos e anexe o PDF assinado privado. Em Obrigações da Decifaz, cadastre domínio anual, hospedagem e assinaturas, confira vencimentos e registre pagamentos manuais.
4. Use Dashboard e Agenda para priorizar o dia. A busca do cabeçalho consulta estabelecimentos, projetos e contratos autorizados; Indicadores e CSV usam o mesmo recorte. Consulte Rastreabilidade para os eventos cobertos e Equipe para gestão administrativa dos vínculos.

## Guias

**Acesso e rotina**
- [Acesso por senha, convites, cadastro guiado e e-mails](docs/acesso-senha-perfil.md)
- [Conhecer o portal](docs/tour-portal.md), [início diário dos sócios](docs/inicio-diario.md), [preparação diária](docs/preparacao-diaria.md), [rotina dos sócios](docs/rotina-socios.md)
- [Papéis e permissões](docs/papeis-e-permissoes.md), com [resultados e limites da validação](docs/validacao-papeis.md)
- [Hierarquia e componentes](docs/hierarquia-e-usabilidade.md), [experiência do portal](docs/experiencia-portal.md), [formulários e rotina diária](docs/ux-diaria.md)

**Comercial**
- [Jornada comercial por oportunidade](docs/jornada-comercial.md) e [sua publicação](docs/publicacao-jornada-comercial.md)
- [Rotina comercial: regularização, avisos e métricas](docs/rotina-comercial-confiavel.md) e [sua publicação](docs/publicacao-comercial-2026-11-29.md)
- [Melhorias comerciais](docs/melhorias-comerciais.md), [endereços internacionais](docs/enderecos-internacionais.md)
- [Prospecção](docs/prospeccao.md), [operação argentina](docs/operacao-argentina.md), [importação de estabelecimentos por CSV e JSON](docs/importacao-csv.md), [atividades e acompanhamentos](docs/atividades-acompanhamentos.md)
- [Ficha dedicada, rascunhos e propostas em etapas](docs/fichas-e-propostas.md), [ficha compartilhada e auditoria](docs/ficha-compartilhada.md)
- [CRM paginado e exportação completa](docs/crm-paginado.md), [busca global autorizada](docs/busca-global.md)
- [Comercial e Gerencial](docs/comercial-gerencial.md), [fontes do histórico de indicadores](docs/historico-indicadores.md)

**Projetos e operação**
- [Propostas e projetos](docs/propostas-e-projetos.md), [Hub Operacional](docs/operacional.md)
- [Mapa dos projetos no Dashboard](docs/mapa-projetos.md): pino por cidade com projetos, sem endereço exato
- [Reuniões de projeto](docs/reunioes-projetos.md), [Tela por link](docs/compartilhamento-tela.md) e [seus limites e configuração privada](docs/revisao-publicacao-tela.md)
- [Contratos e rastreabilidade](docs/contratos-rastreabilidade.md), [formalização e acordo interno](docs/acordo-interno.md)

**Financeiro e avisos**
- [Financeiro compartilhado](docs/financeiro-compartilhado.md), [obrigações e assinaturas](docs/obrigacoes-decifaz.md), [revisão financeira semanal](docs/revisao-financeira-semanal.md)
- [Central de vencimentos e preferências](docs/central-vencimentos.md), [avisos agendados](docs/avisos-agendados.md), [publicação dos avisos](docs/publicacao-avisos.md)

**Desenvolvimento e publicação**
- [Configuração e homologação do Supabase](docs/piloto-supabase.md), [publicação integrada #19–#22](docs/publicacao-integrada.md)
- [VS Code e prompt de continuidade](docs/vscode.md), [configuração do Impeccable](docs/impeccable-configuracao.md), [revisão Impeccable da mesa de trabalho](docs/impeccable/mesa-de-trabalho.md)

Cada guia traz os limites e a recuperação do fluxo. SHAs, checks e estado de publicação ficam nos respectivos PRs.

## Limites atuais

- Avisos são internos e aparecem ao abrir o portal. O e-mail dos avisos está desligado, e não há cobrança automática nem notificação com o portal fechado.
- Pagamentos têm baixa manual. Assinatura eletrônica é integração futura; anexar um PDF não verifica a assinatura.
- Tela por link é experimental: um espectador aprovado, conexão direta por WebRTC sem TURN (algumas redes exigem a chamada externa) e áudio desativado. Videoconferência completa continua planejada; o link de chamada externa continua disponível.

## Desenvolvimento local

Requisitos: Node.js 22.12+ ou 24.

```sh
npm ci
npm run dev
npm run check
npm run lint
npm test
npm run build
```

`npm run lint` roda o [Oxlint](https://oxc.rs/docs/guide/usage/linter) com as regras de hooks do React (`.oxlintrc.json`). Erros bloqueiam o CI; avisos de dependências de efeito e das regras no estilo do React Compiler aparecem sem bloquear.

A execução local padrão usa registros fictícios salvos no navegador. Para testar o modo compartilhado, copie `.env.example` para `.env.local`, configure `VITE_HUB_MODE=shared` e preencha a URL e a chave **publicável** do Supabase. Adicione a origem local exata em Redirect URLs apenas se precisar testar o login local.

### Teste de integração com Supabase local

O workflow **Supabase local e navegador** sobe uma pilha descartável com Docker, aplica as migrações e cria contas fictícias com sessões reais. Os testes cobrem isolamento entre espaços, link mágico lido do Mailpit local, previsão, recebimento parcial e estorno, a jornada da triagem ao aceite da proposta e à abertura do projeto, a baixa de despesa e o CSV com auditoria. Localmente, `node scripts/local-validation.mjs <specs> --workers=1` roda os mesmos testes.

Comparativos de UX reproduzíveis: `node scripts/ux-baseline-captures.mjs`, com Supabase local e dados fictícios. Logs, caches e capturas geradas ficam ignorados.

## Deploy e operação

- Frontend oficial: [hub.decifaz.com.br](https://hub.decifaz.com.br/). O endereço `decifaz-hub.vercel.app` é o antigo.
- Em produção, use o endereço oficial em **Site URL** e **Redirect URLs** no Supabase Auth.
- Na Vercel, configure as variáveis do exemplo para o ambiente desejado. O build incorpora as variáveis `VITE_`; mantenha senhas e chaves administrativas fora delas. Domínios `.vercel.app` exigem login compartilhado.
- As migrações versionadas ficam em `supabase/migrations/` e a função de acesso em `supabase/functions/hub-workspaces/`.

## Organização

- `src/domain.ts` contém as entidades, critérios e métricas.
- `src/pilot-app.tsx` e `src/pilot-journey.ts` implementam o modo compartilhado.
- `src/repository.ts` cuida da persistência local da demonstração, que mantém os módulos legados e os dados fictícios.
- O manual interno não é versionado nem distribuído com o app; o acesso é controlado fora do repositório.
