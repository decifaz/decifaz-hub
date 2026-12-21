type Failure = {code?:string;message?:string;status?:number|string;statusCode?:number|string}
function asFailure(error:unknown):Failure{
 if(error===null||typeof error!=='object')return {}
 const {code,message,status,statusCode}=error as Record<string,unknown>
 const isStatus=(value:unknown):value is number|string=>typeof value==='number'||typeof value==='string'
 return {code:typeof code==='string'?code:undefined,message:typeof message==='string'?message:undefined,
  status:isStatus(status)?status:undefined,statusCode:isStatus(statusCode)?statusCode:undefined}
}

export function saveFailureKind(error:unknown){
 const {code,message,status,statusCode}=asFailure(error)
 const http=Number(status??statusCode)
 if(code==='PGRST301'||code==='PGRST303'||http===401)return 'session'
 if(code==='42501'||['PZ001','PZ002','PZ003','PZ004'].includes(code??'')||http===403)return 'permission'
 if(code==='PZ007'||code==='40001'||code==='40P01'||code==='55P03')return 'concurrent'
 if(code&&(/^(22|23)/.test(code)||['PZ005','PZ006','PZ008','PZ009','PZ010'].includes(code)))return 'validation'
 if(code?.startsWith('08')||http===502||http===503||http===504||
  !code&&/failed to fetch|fetch failed|networkerror|network request failed/i.test(message??''))return 'connection'
 return 'unexpected'
}

export function saveFailureMessage(error:unknown,action:string){
 const {code}=asFailure(error)
 const proposalMessages:Record<string,string>={
  PZ001:'Sua conta não tem permissão comercial para salvar esta proposta.',
  PZ002:'O estabelecimento está indisponível neste espaço. Confira o vínculo antes de salvar.',
  PZ003:'O aceite exige confirmação de um integrante da Administração.',
  PZ004:'Somente a Administração pode editar os valores e condições comerciais.',
  PZ005:'Confira título, escopo, validade, serviços, moeda e valores da proposta.',
  PZ006:'Escolha uma reunião realizada deste estabelecimento ou deixe a reunião sem vínculo.',
  PZ007:'A versão da proposta mudou ou já foi concluída. Abra a versão atual antes de continuar.',
  PZ008:'Informe a data efetiva, até hoje e igual ou posterior ao último andamento registrado.',
  PZ009:'Registre a evidência ou contexto do andamento antes de confirmar.',
  PZ010:'Este andamento não é permitido na situação atual. Confira a etapa comercial e a versão vigente.',
 }
 if(code&&proposalMessages[code])return proposalMessages[code]
 switch(saveFailureKind(error)){
  case 'session':return 'Sua sessão expirou. Entre novamente para '+action+'.'
  case 'permission':return 'Sua conta não tem acesso para '+action+'. Confira seu espaço e papel.'
  case 'concurrent':return 'Houve outra gravação ao mesmo tempo. Confira a versão atual antes de tentar novamente.'
  case 'validation':return 'O servidor recusou os dados. Confira os campos e os vínculos informados.'
  case 'connection':return 'Não foi possível salvar. A conexão com o serviço falhou. Tente novamente; sua edição foi mantida.'
  default:return 'Não foi possível salvar agora. Sua edição foi mantida.'
 }
}

export type SaveIssue={message:string;field?:string}

export function crmInteractionSaveIssue(error:unknown):SaveIssue{
 const {code,message}=asFailure(error)
 if(code==='22023'){
  switch(message){
   case 'Informe data efetiva válida':return {field:'date',message:'Informe a data em que o contato aconteceu, até hoje.'}
   case 'Informe a data de retomada':return {field:'resume',message:'Informe uma data de retomada igual ou posterior à data do contato.'}
   case 'Selecione uma reunião realizada deste estabelecimento':return {field:'meeting',message:'Escolha uma reunião realizada que ainda esteja vinculada a este estabelecimento.'}
   case 'Use a data da reunião selecionada':return {field:'date',message:'Use a data da reunião selecionada ou escolha outra reunião.'}
   case 'Responsável indisponível':return {field:'owner',message:'O responsável escolhido está indisponível. Selecione um integrante ativo.'}
   case 'Tipo de ação indisponível':return {field:'action',message:'O tipo de ação escolhido está indisponível. Selecione uma opção ativa.'}
   case 'Reabra a oportunidade pelo fluxo apropriado antes de registrar esse resultado':return {field:'outcome',message:'Para registrar esse resultado, retome a oportunidade ou escolha “Somente registrar”.'}
  }
 }
 if(code==='42501'&&message==='Ganho exige Administração, aceite registrado e confirmação explícita')return {field:'outcome',message:'Para registrar Ganho, a Administração precisa confirmar o aceite da proposta e o resultado.'}
 return {message:saveFailureMessage(error,'registrar esta interação')}
}

export function activitySaveIssue(error:unknown):SaveIssue{
 const {code,message}=asFailure(error)
 if(code==='22023'){
  if(message==='Responsável não é integrante ativo deste espaço')return {field:'owner',message:'Escolha uma conta ativa no espaço para a atividade.'}
  if(message==='Responsável indisponível')return {field:'next-owner',message:'Escolha uma conta ativa para o próximo acompanhamento.'}
  if(message==='Acompanhamento exige conclusão, título, responsável e prazo')return {field:'next-title',message:'Confira o título, o responsável e o prazo do próximo acompanhamento. A atividade precisa estar em conclusão.'}
 }
 return {message:saveFailureMessage(error,'salvar esta atividade')}
}

export function formalizationSaveIssue(error:unknown,upload=false):SaveIssue{
 const {code,message}=asFailure(error)
 if(upload){
  const kind=saveFailureKind(error)
  return {message:kind==='unexpected'||kind==='validation'
   ?'Não foi possível enviar o PDF. Confira o arquivo e tente novamente.'
   :saveFailureMessage(error,'enviar o PDF')}
 }
 if(code==='22023'){
  switch(message){
   case 'Escolha a versão atual aprovada pela Administração':return {field:'proposal',message:'Selecione a versão atual aprovada pela Administração. Se a lista mudou, volte à revisão.'}
   case 'A proposta já origina contrato. Consulte o existente':return {message:'Já existe contrato para esta proposta. Volte à revisão e consulte o contrato vinculado.'}
   case 'Informe documento, responsável ativo, início e opção de projeto':return {field:'owner',message:'Confira o PDF, o início e a opção de projeto. Escolha um integrante ativo para o contrato.'}
   case 'Envie o PDF assinado antes de confirmar':return {field:'document',message:'Selecione novamente o PDF assinado antes de confirmar a contratação.'}
   case 'Já há previsões: revise a origem antes de formalizar com geração':return {field:'forecasts',message:'Já há previsões para esta proposta. Confira as previsões no Financeiro antes de confirmar a geração.'}
  }
 }
 return {message:saveFailureMessage(error,'confirmar a contratação')}
}

export function formalizationDateIssue(starts:string,ends:string,renews:string):SaveIssue|undefined{
 if(ends&&ends<starts)return {field:'ends',message:'Informe um término igual ou posterior ao início da contratação.'}
 if(renews&&renews<starts)return {field:'renews',message:'Informe uma renovação igual ou posterior ao início da contratação.'}
}
