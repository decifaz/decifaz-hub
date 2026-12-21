import {randomUUID as uuid} from 'node:crypto'
import {test,expect} from '@playwright/test'
import {operationalFixture,checked} from './helpers/operational-fixture.mjs'

test('Moeda: proposta na Argentina sugere pesos e o Financeiro separa reais e pesos',async({page})=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Requer Supabase local.');test.setTimeout(90000)
 const f=await operationalFixture(),ar=uuid()
 try{
  await checked(f.admin.from('hub_leads').insert({workspace_id:f.workspace,id:ar,name:'Estudio Rosario · ficticio',segment:'Serviços',city:'Rosario',stage:'Qualificado',profile:{country:'AR',address_region:'Santa Fe',owner:'Marina · fictícia'}}))
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session)
  await page.goto('/#estabelecimento/'+ar)
  await page.getByRole('button',{name:'Nova proposta',exact:true}).click()
  const d=page.getByRole('dialog'),steps=d.getByRole('navigation',{name:'Etapas da proposta'})
  await d.getByLabel('Título',{exact:false}).fill('Agenda digital · Rosario');await d.getByLabel(/^Escopo e entregáveis/).fill('Agenda e confirmação fictícias')
  await steps.getByRole('button',{name:/Valores e condições/}).click()
  // Argentine establishment: pesos are suggested, reais remain available.
  const currency=d.getByLabel(/^Moeda/)
  await expect(currency).toHaveValue('ARS');await expect(d.getByText('Sugerido porque o estabelecimento fica na Argentina')).toBeVisible()
  await expect(currency.locator('option')).toHaveText(['Real (R$)','Peso argentino (ARS)'])
  await expect(d.getByLabel('Implantação (ARS)')).toBeVisible()
  await d.getByLabel(/^Validade/).fill(f.today);await d.getByLabel(/^Implantação/).fill('200000');await d.getByLabel(/^Mensalidade/).fill('15000')
  await steps.getByRole('button',{name:/Revisão e encaminhamento/}).click();await expect(d).toContainText('ARS 200.000,00')
  const save=d.getByRole('button',{name:'Salvar rascunho',exact:true})
  await page.route('**/rpc/hub_save_proposal_checked',async route=>{
   const rejected=await route.fetch({postData:{...route.request().postDataJSON(),m:uuid()}})
   expect((await rejected.json()).code).toBe('PZ006')
   await route.fulfill({response:rejected})
  },{times:1})
  await save.click()
  await expect(d.getByRole('alert')).toContainText('Escolha uma reunião realizada deste estabelecimento')
  await expect(d).toContainText('Agenda e confirmação fictícias')
  let firstDraft
  await page.route('**/rpc/hub_save_proposal_checked',async route=>{
   firstDraft=route.request().postDataJSON().p
   const persisted=await route.fetch()
   expect(persisted.ok()).toBe(true)
   expect(await persisted.json()).toBe(true)
   await route.fulfill({status:503,json:{message:'ERRO-INTERNO-FICTICIO'}})
  },{times:1})
  await save.click()
  await expect(d.getByRole('alert')).toContainText('A conexão com o serviço falhou')
  await expect(d.getByText('ERRO-INTERNO-FICTICIO',{exact:false})).toHaveCount(0)
  await expect(d).toContainText('Agenda e confirmação fictícias')
  const retry=page.waitForRequest(r=>r.url().includes('/rpc/hub_save_proposal'))
  await save.click()
  expect((await retry).postDataJSON().p).toBe(firstDraft)
  await expect(d).toHaveCount(0)
  const saved=await checked(f.owner.client.from('hub_proposals_visible').select('id,record').eq('workspace_id',f.workspace).eq('record->>title','Agenda digital · Rosario').single())
  expect(saved.record.currency).toBe('ARS')

  // Accepted, with a forecast and a partial receipt, the ARS project sits beside the fixture's BRL project.
  for(const decision of ['Enviada','Aceita'])await checked(f.owner.client.rpc('hub_save_proposal',{w:f.workspace,l:ar,p:saved.id,s:saved.id,v:1,m:null,body:null,decision,occurred:f.today,evidence:'Registro fictício'}))
  await checked(f.owner.client.rpc('hub_open_project',{w:f.workspace,p:saved.id}))
  await checked(f.owner.client.rpc('hub_forecast',{w:f.workspace,p:saved.id,k:'Implantação',d:f.today}))
  await checked(f.owner.client.rpc('hub_receive',{w:f.workspace,p:saved.id,k:'Implantação',m:'0001-01-01',i:uuid(),d:f.today,a:150000}))
  const recordRequest=request=>new URL(request.url()).searchParams.get('id')==='eq.'+ar&&new URL(request.url()).pathname.endsWith('/hub_leads')
  let releaseRecord
  const held=new Promise(resolve=>{releaseRecord=resolve})
  await page.route('**/rest/v1/hub_leads?*',async route=>{
   if(recordRequest(route.request()))await held
   await route.continue()
  })
  const restoring=page.waitForRequest(recordRequest)
  await page.reload()
  await restoring
  const finance=page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Financeiro',exact:true})
  const restored=page.waitForResponse(response=>recordRequest(response.request()))
  try{await finance.click()}finally{releaseRecord()}
  await (await restored).finished()
  await expect(finance).toHaveAttribute('aria-current','page')
  const card=name=>page.locator('article').filter({has:page.getByRole('heading',{name,exact:true})})
  await expect(card('Receita prevista')).toContainText(/R\$\s2\.400,00 · ARS\s200\.000,00/)
  await expect(card('Recebido')).toContainText(/R\$\s800,00 · ARS\s150\.000,00/)
  await expect(card('Despesas previstas')).not.toContainText('ARS')
  await expect(page.getByRole('row').filter({hasText:'Agenda digital · Rosario'}).first()).toContainText(/ARS\s200\.000,00/)
 }finally{await f.cleanup()}
})


test('Proposta: diagnóstico preciso sem alterar o contrato booleano legado',async()=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Requer Supabase local.')
 const f=await operationalFixture(),p=uuid()
 try{
  const body={title:'Proposta diagnóstico fictícia',scope:'Escopo fictício',services:[],validity:f.today,setup:123,monthly:19,terms:'Condição fictícia'}
  const args={w:f.workspace,l:f.prospect,p,s:p,v:1,m:null,body,decision:null,occurred:null,evidence:null}
  const strict=(client,patch={})=>client.rpc('hub_save_proposal_checked',{...args,...patch})
  expect((await strict(f.owner.client,{w:f.other})).error?.code).toBe('PZ001')
  expect((await strict(f.owner.client,{l:uuid()})).error?.code).toBe('PZ002')
  expect((await strict(f.restricted.client)).error?.code).toBe('PZ004')
  expect((await strict(f.owner.client,{body:{...body,scope:''}})).error?.code).toBe('PZ005')
  expect((await strict(f.owner.client,{m:uuid()})).error?.code).toBe('PZ006')
  expect(await f.owner.client.rpc('hub_save_proposal',{...args,m:uuid()})).toMatchObject({data:false,error:null})
  expect(await checked(strict(f.owner.client))).toBe(true)
  expect((await strict(f.owner.client,{v:2})).error?.code).toBe('PZ007')
  const decision={body:null,decision:'Enviada',occurred:f.today,evidence:'Envio fictício'}
  expect((await strict(f.owner.client,{...decision,occurred:null})).error?.code).toBe('PZ008')
  expect((await strict(f.owner.client,{...decision,evidence:''})).error?.code).toBe('PZ009')
  expect((await strict(f.owner.client,{...decision,decision:'Aceita'})).error?.code).toBe('PZ010')
  expect(await checked(strict(f.owner.client,decision))).toBe(true)
  expect((await strict(f.restricted.client,{...decision,decision:'Aceita'})).error?.code).toBe('PZ003')
  expect(await f.restricted.client.rpc('hub_save_proposal',{...args,...decision,decision:'Aceita'})).toMatchObject({data:false,error:null})
  const op=(await checked(f.owner.client.rpc('hub_save_opportunity',{w:f.workspace,o:null,expected_revision:null,operation_id:uuid(),body:{company_id:f.prospect,title:'Jornada fictícia'}}))).current.opportunity
  const id=uuid(),command={w:f.workspace,o:op.id,expected_revision:op.revision,operation_id:uuid(),command:'proposal',body:{id,series_id:id,version:1,record:{...body,title:''}}}
  expect((await f.owner.client.rpc('hub_opportunity_command',command)).error?.code).toBe('PZ005')
  expect(await checked(f.owner.client.from('hub_proposals_visible').select('id').eq('id',id))).toEqual([])
  expect((await checked(f.owner.client.rpc('hub_opportunity_command',{...command,body:{...command.body,record:body}}))).status).toBe('saved')
 }finally{await f.cleanup()}
})
