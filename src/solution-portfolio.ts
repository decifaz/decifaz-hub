import {norm} from './domain.ts'

type PortfolioSuggestion = {
 name: string
 category: string
 description: string
 scope_items: readonly string[]
 aliases?: readonly string[]
}

const portfolioSuggestions: readonly PortfolioSuggestion[] = [
 {
  name: 'Chatbot com IA', category: 'Atendimento e automação',
  description: 'Assistente conversacional que consulta conteúdo aprovado e encaminha dúvidas para atendimento humano.',
  scope_items: ['Mapear dúvidas e fontes de informação', 'Definir limites e transferência para atendimento humano'],
  aliases: ['Chatbot de IA'],
 },
 {
  name: 'Assistente virtual', category: 'Atendimento e automação',
  description: 'Assistente para orientar usuários e apoiar tarefas repetitivas em canais definidos.',
  scope_items: ['Mapear tarefas e limites', 'Definir canais, permissões e encaminhamento'],
 },
 {
  name: 'Automação de atendimento', category: 'Atendimento e automação',
  description: 'Organização de mensagens, distribuição de solicitações e acompanhamento da fila de atendimento.',
  scope_items: ['Mapear canais e fila', 'Definir regras de encaminhamento e acompanhamento'],
 },
 {
  name: 'Agendamento', category: 'Atendimento e automação',
  description: 'Organização de reservas, disponibilidade e confirmações para serviços com hora marcada.',
  scope_items: ['Configurar serviços e disponibilidade', 'Definir regras de cancelamento e remarcação'],
  aliases: ['Agendamento digital'],
 },
 {
  name: 'CRM', category: 'Sistemas e dados',
  description: 'Centralização de contatos e atividades com histórico e próximas ações.',
  scope_items: ['Mapear etapas comerciais', 'Configurar cadastro, acompanhamento e acessos'],
 },
 {
  name: 'Landing page', category: 'Presença digital',
  description: 'Página de campanha focada em uma ação como solicitar contato ou conhecer uma oferta.',
  scope_items: ['Definir objetivo e conteúdo', 'Revisar formulário, privacidade e medição'],
  aliases: ['Página de captura'],
 },
 {
  name: 'Site institucional', category: 'Presença digital',
  description: 'Site para apresentar a empresa, seus serviços e os canais de contato.',
  scope_items: ['Definir páginas e conteúdo', 'Configurar domínio e publicação'],
 },
 {
  name: 'Assessoria de marketing', category: 'Presença digital',
  description: 'Planejamento e acompanhamento de ações de divulgação com objetivos acordados com a empresa.',
  scope_items: ['Definir público, canais e objetivos', 'Acompanhar ações e resultados'],
 },
 {
  name: 'Integrações', category: 'Sistemas e dados',
  description: 'Troca de informações entre ferramentas de uso da empresa.',
  scope_items: ['Mapear integrações e dados envolvidos', 'Definir tratamento de falhas e rotina de acompanhamento'],
  aliases: ['Integração entre sistemas'],
 },
 {
  name: 'Sistema sob medida', category: 'Sistemas e dados',
  description: 'Aplicação desenvolvida para processos que pedem regras ou fluxos específicos.',
  scope_items: ['Mapear usuários, processos e necessidades', 'Definir entregas e critérios de aceite'],
  aliases: ['Sistemas sob medida'],
 },
 {
  name: 'Business Intelligence', category: 'Sistemas e dados',
  description: 'Indicadores e painéis que usam fontes autorizadas e definições verificáveis.',
  scope_items: ['Identificar fontes e qualidade dos dados', 'Definir métricas, periodicidade e permissões'],
  aliases: ['BI'],
 },
 {
  name: 'Consultoria de processos', category: 'Sistemas e dados',
  description: 'Revisão de processos de trabalho com identificação de gargalos, prioridades e responsabilidades.',
  scope_items: ['Registrar o processo atual', 'Propor melhorias e forma de acompanhamento'],
 },
 {
  name: 'Segurança digital', category: 'Infraestrutura e manutenção',
  description: 'Revisão de acessos, backups e práticas operacionais conforme o ambiente autorizado.',
  scope_items: ['Inventariar acessos e dados críticos', 'Definir medidas de prevenção e recuperação'],
  aliases: ['Segurança'],
 },
 {
  name: 'Infraestrutura', category: 'Infraestrutura e manutenção',
  description: 'Configuração e documentação de serviços como domínio, hospedagem e e-mail.',
  scope_items: ['Mapear fornecedores, contas e dependências', 'Documentar configuração e continuidade'],
 },
 {
  name: 'Suporte e manutenção', category: 'Infraestrutura e manutenção',
  description: 'Acompanhamento de sistemas e serviços com escopo e periodicidade acordados.',
  scope_items: ['Definir canais, horários e escopo', 'Identificar manutenções recorrentes e responsáveis'],
 },
 {
  name: 'Catálogo digital de produtos', category: 'Soluções por segmento',
  description: 'Catálogo para estabelecimentos de varejo apresentarem produtos e direcionarem pedidos.',
  scope_items: ['Organizar categorias e informações dos produtos', 'Definir canal de contato ou pedido'],
 },
 {
  name: 'Agenda para estética e beleza', category: 'Soluções por segmento',
  description: 'Agenda para salões, barbearias e serviços de estética que atendem com hora marcada.',
  scope_items: ['Configurar serviços, profissionais e duração', 'Definir regras de disponibilidade e remarcação'],
 },
]

const portfolioName = (name: string) => norm(name).trim().replace(/\s+/g, ' ')

export function missingPortfolioSuggestions(items: readonly {name: string}[]) {
 const existing = new Set(items.map(item => portfolioName(item.name)))
 return portfolioSuggestions.filter(({name, aliases = []}) =>
  ![name, ...aliases].some(label => existing.has(portfolioName(label))))
}