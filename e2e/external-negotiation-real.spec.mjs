import {test,expect} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {operationalFixture,checked} from './helpers/operational-fixture.mjs'
import {sql} from './helpers/local-db.mjs'
import {chooseOption} from './helpers/choose-option.mjs'

test.skip(process.env.HUB_REAL_E2E!=='1','Somente Supabase local.')
const report={
 service:'Agendamento fictício',country:'AR',report_kind:'agreement',
 scope:'Demonstração e configuração inicial.',evidence:'Conversa fictícia relatada pelo responsável.',
 pending:'Solicitar confirmação documental.',
}
const amounts={currency:'ARS',setup:'320000',maintenance:'50000',negotiated_total:'725123'}

test('Relato externo é auditável, idempotente e separado da formalização e do financeiro',async()=>{
 const f=await operationalFixture()
 try{
  const input={w:f.workspace,o:null,expected_revision:null,operation_id:randomUUID(),body:{
   ...report,company_id:f.prospect,owner_id:f.restricted.id,reported_on:f.today,finance:amounts
  }}
  const rejected=await f.restricted.client.rpc('hub_save_external_negotiation',input)
  expect(rejected.error?.code).toBe('42501')
  const create=()=>checked(f.owner.client.rpc('hub_save_external_negotiation',input))
  const [one,two]=await Promise.all([create(),create()])
  expect(one).toEqual(two)
  expect(one).toMatchObject({status:'saved',revision:1})
  const ref={w:f.workspace,o:one.opportunity_id}
  const receipt=await checked(f.owner.client.rpc('hub_external_negotiation',ref))
  expect(receipt).toMatchObject({
   report_kind:'agreement',reported_on:f.today,recorded_by:f.owner.id,proposal_accepted:false,formalized:false,
   project_started:false,receipt_recorded:false,can_edit_finance:true,
   finance:{currency:'ARS',setup:320000,maintenance:50000,maintenance_period:null,negotiated_total:725123},
  })
  const limited=await checked(f.restricted.client.rpc('hub_external_negotiation',ref))
  expect(limited).toMatchObject({finance:null,receipt_recorded:null,can_edit_finance:false})
  expect(JSON.stringify(limited)).not.toContain('320000')
  expect(JSON.stringify(limited)).not.toContain('725123')
  expect(JSON.stringify(limited)).not.toContain('negotiated_total')
  const scoped=await f.restricted.client.rpc('hub_external_negotiation',{...ref,w:f.other})
  expect(scoped.data).toBeNull()
  expect((await f.owner.client.rpc('hub_external_negotiation',{...ref,w:f.other})).error?.code).toBe('42501')
  const opportunity=await checked(f.owner.client.rpc('hub_opportunity_detail',ref))
  expect(opportunity.opportunity).toMatchObject({lead_id:f.prospect,owner_id:f.restricted.id,stage:'negotiation',status:'active'})
  const history=await checked(f.owner.client.rpc('hub_opportunity_history',ref))
  expect(history.filter(event=>event.kind==='external_report')).toHaveLength(1)
  expect(JSON.stringify(history)).not.toContain('50000')
  for(const table of ['hub_proposals','hub_contracts','hub_projects','hub_meetings']){
   expect(await checked(f.admin.from(table).select('opportunity_id').eq('workspace_id',f.workspace).eq('opportunity_id',ref.o))).toHaveLength(0)
  }
  const edit={...ref,expected_revision:1,operation_id:randomUUID(),body:{...report,pending:'Aguardar documentos fictícios.'}}
  const [a,b]=await Promise.all([
   checked(f.restricted.client.rpc('hub_save_external_negotiation',edit)),
   checked(f.second.client.rpc('hub_save_external_negotiation',{...edit,operation_id:randomUUID(),body:{...report,pending:'Revisão simultânea fictícia.'}})),
  ])
  expect([a.status,b.status].sort()).toEqual(['conflict','saved'])
  const final=await checked(f.owner.client.rpc('hub_external_negotiation',ref))
  expect(final.revision).toBe(2)
  expect(final.finance).toEqual(receipt.finance)
  const legacyBody={...report,finance:{currency:'ARS',setup:'320000',maintenance:'50000'}}
  const legacyEdit=await checked(f.owner.client.rpc('hub_save_external_negotiation',{...ref,expected_revision:2,operation_id:randomUUID(),body:legacyBody}))
  expect(legacyEdit.status).toBe('saved')
  expect((await checked(f.owner.client.rpc('hub_external_negotiation',ref))).finance.negotiated_total).toBe(725123)
  const wrongCurrency=await f.owner.client.rpc('hub_save_external_negotiation',{...ref,expected_revision:3,operation_id:randomUUID(),body:{...legacyBody,finance:{...legacyBody.finance,currency:'BRL'}}})
  expect(wrongCurrency.error?.code).toBe('22023')
  const historyAfter=await checked(f.owner.client.rpc('hub_opportunity_history',ref))
  expect(historyAfter.filter(event=>event.kind==='external_report')).toHaveLength(3)
  expect(JSON.stringify(historyAfter)).not.toContain('725123')
  const existingLedger=await checked(f.admin.from('hub_receivables').select('proposal_id').eq('workspace_id',f.workspace))
  expect(existingLedger.map(row=>row.proposal_id)).toEqual([f.proposal])
 }finally{await f.cleanup()}
})

test('Jornada registra relato anterior com novo cadastro e reabre suas pendências',async({page})=>{
 const f=await operationalFixture()
 try{
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  await page.setViewportSize({width:390,height:844})
  await page.addInitScript(session=>localStorage.setItem('sb-127-auth-token',JSON.stringify(session)),f.owner.session)
  await page.goto('/')
  await page.getByRole('button',{name:'Abrir navegação',exact:true}).click()
  await page.getByRole('navigation').getByRole('button',{name:'Triagem comercial',exact:true}).click()
  await page.getByRole('button',{name:'Registrar negociação externa',exact:true}).click()
  await page.getByLabel('Cadastrar nova empresa',{exact:true}).check()
  await page.getByLabel('Nome da empresa',{exact:true}).fill('Empresa argentina fictícia')
  await page.getByLabel('Serviço negociado',{exact:true}).fill('Atendimento digital fictício')
  const country=page.getByRole('combobox',{name:'País',exact:true})
  await country.fill('arge');await expect(page.getByRole('option',{name:'Argentina',exact:true})).toBeVisible();await country.press('ArrowDown');await country.press('Enter')
  await page.getByLabel('Situação informada',{exact:true}).selectOption('agreement')
  await page.getByRole('button',{name:'Escopo, evidência e pendências',exact:true}).click()
  await page.getByLabel('Pendências comerciais e contratuais',{exact:true}).fill('Receber confirmação de escopo.')
  await page.getByRole('button',{name:'Condições informadas · acesso financeiro',exact:true}).click()
  await page.getByLabel('Moeda',{exact:true}).selectOption('ARS')
  await page.getByLabel('Valor de manutenção',{exact:true}).fill('50000')
  await page.getByRole('textbox',{name:/Valor total negociado/}).fill('725123')
  let failedAttempt
  await page.route('**/rest/v1/rpc/hub_save_external_negotiation',route=>{
   failedAttempt=route.request().postDataJSON().operation_id
   return route.fulfill({status:503,json:{message:'Detalhe interno fictício'}})
  },{times:1})
  await page.getByRole('button',{name:'Salvar relato externo',exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('A conexão com o serviço falhou.')
  await expect(country).toHaveValue('Argentina');await expect(page.getByLabel('Valor de manutenção',{exact:true})).toHaveValue('50000')
  const saved=page.waitForResponse(r=>r.url().includes('/rpc/hub_save_external_negotiation')&&r.request().method()==='POST')
  await page.getByRole('button',{name:'Salvar relato externo',exact:true}).click()
  expect((await saved).request().postDataJSON().operation_id).toBe(failedAttempt)
  const panel=page.getByRole('region',{name:'Relato de negociação externa',exact:true})
  await expect(panel).toContainText('Concordância comercial informada')
  await expect(panel).toContainText('Periodicidade a confirmar')
  await expect(panel).toContainText('Valor total negociado informado')
  await expect(panel).toContainText('725.123,00')
  await expect(panel).toContainText('Formalização pendente')
  await panel.getByRole('button',{name:'Revisar relato externo'}).click()
  const pending=page.getByLabel('Pendências comerciais e contratuais',{exact:true})
  if(!await pending.isVisible())await page.getByRole('button',{name:'Escopo, evidência e pendências',exact:true}).click()
  await pending.fill('Obter proposta aprovada e contrato assinado.')
  await page.getByRole('button',{name:'Salvar relato externo',exact:true}).click()
  await expect(panel).toContainText('Obter proposta aprovada e contrato assinado.')
  await page.getByRole('tab',{name:'Histórico',exact:true}).click()
  await expect(page.getByText('Relato de negociação externa atualizado',{exact:true})).toBeVisible()
 }finally{await f.cleanup()}
})

test('Relato externo reutiliza a empresa escolhida no campo único de busca',async({page})=>{
 const f=await operationalFixture()
 try{
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  await page.addInitScript(session=>localStorage.setItem('sb-127-auth-token',JSON.stringify(session)),f.owner.session)
  await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Triagem comercial',exact:true}).click()
  await page.getByRole('button',{name:'Registrar negociação externa',exact:true}).click()
  await page.getByRole('combobox',{name:'Empresa existente',exact:true}).fill('studio aurora')
  await page.getByRole('listbox',{name:'Opções disponíveis'}).getByRole('option',{name:/Studio Aurora/}).click()
  await page.getByLabel('Serviço negociado',{exact:true}).fill('Teste de relato no cadastro existente')
  await chooseOption(page.getByLabel('País',{exact:true}),'BR','Brasil')
  await page.getByRole('button',{name:'Salvar relato externo',exact:true}).click()
  await expect(page.getByRole('region',{name:'Relato de negociação externa',exact:true})).toContainText('Teste de relato no cadastro existente')
  const item=await checked(f.owner.client.from('hub_opportunities').select('lead_id').eq('workspace_id',f.workspace).eq('title','Teste de relato no cadastro existente').single())
  expect(item.lead_id).toBe(f.prospect)
 }finally{await f.cleanup()}
})
