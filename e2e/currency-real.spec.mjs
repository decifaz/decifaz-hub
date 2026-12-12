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
  let firstDraft
  await page.route('**/rpc/hub_save_proposal',async route=>{
   firstDraft=route.request().postDataJSON().p
   const persisted=await route.fetch()
   expect(persisted.ok()).toBe(true)
   expect(await persisted.json()).toBe(true)
   await route.fulfill({status:503,json:{message:'ERRO-INTERNO-FICTICIO'}})
  },{times:1})
  const save=d.getByRole('button',{name:'Salvar rascunho',exact:true})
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
