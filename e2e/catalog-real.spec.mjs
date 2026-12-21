import {test,expect} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {operationalFixture,checked} from './helpers/operational-fixture.mjs'
test('Catálogo: admin, arquivo, API restrita, escopo versionado e isolamento',async({page})=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Requer Supabase local');test.setTimeout(90000)
 const f=await operationalFixture()
 try{
  const args={w:f.workspace,i:null,n:'Solução consultiva fictícia',c:'Atendimento',d:'Descrição pública fictícia',items:['Escopo original'],enabled:true,expected_revision:null}
  expect((await f.restricted.client.rpc('hub_save_solution',args)).error?.code).toBe('42501')
  const saved=await checked(f.owner.client.rpc('hub_save_solution',args)),solution=saved.current
  expect(await checked(f.restricted.client.from('hub_solutions').select('id').eq('workspace_id',f.workspace).eq('name',args.n))).toHaveLength(1)
  expect(await checked(f.second.client.from('hub_solutions').select('id').eq('workspace_id',f.other))).toEqual([])
  const p=randomUUID(),base={w:f.workspace,l:f.prospect,p,s:p,v:1,m:null,body:{title:'Proposta de catálogo',scope:'Escopo registrado original',services:[args.n],setup:200,monthly:20,terms:'Condição reservada',validity:f.today},decision:null,occurred:null,evidence:null}
  expect(await checked(f.owner.client.rpc('hub_save_proposal',base))).toBe(true)
  await checked(f.owner.client.rpc('hub_save_solution',{...args,i:solution.id,n:'Solução renomeada',items:['Escopo alterado depois'],expected_revision:0}))
  expect(await checked(f.owner.client.rpc('hub_save_proposal',{...base,body:{...base.body,services:[args.n,'Solução renomeada',args.n]}}))).toBe(true)
  expect((await checked(f.owner.client.from('hub_proposals_visible').select('record').eq('workspace_id',f.workspace).eq('id',p).single())).record.services).toEqual([args.n])
  expect(await checked(f.owner.client.rpc('hub_save_proposal',{...base,body:null,decision:'Enviada',occurred:f.today,evidence:'Envio fictício'}))).toBe(true)
  const next=randomUUID()
  expect(await checked(f.owner.client.rpc('hub_save_proposal',{...base,p:next,v:2,body:{...base.body,scope:'Escopo da revisão'}}))).toBe(true)
  const versions=await checked(f.owner.client.from('hub_proposals_visible').select('record,version').eq('workspace_id',f.workspace).eq('series_id',p).order('version'))
  expect(versions[0].record.scope).toBe('Escopo registrado original');expect(versions[0].record.terms).toBe('Condição reservada')
  expect(versions.map(v=>v.record.catalog_snapshot[0].scope_items)).toEqual([['Escopo original'],['Escopo original']])
  await checked(f.owner.client.rpc('hub_save_solution',{...args,i:solution.id,enabled:false,expected_revision:1}))
  const fresh=randomUUID()
  expect((await f.owner.client.rpc('hub_save_proposal',{...base,p:fresh,s:fresh})).error?.code).toBe('22023')
  const restricted=await checked(f.restricted.client.from('hub_proposals_visible').select('record').eq('workspace_id',f.workspace).eq('id',p).single())
  expect(restricted.record.setup).toBeUndefined();expect(restricted.record.monthly).toBeUndefined();expect(restricted.record.terms).toBeUndefined()
  expect((await f.restricted.client.from('hub_proposals').select('record')).error?.code).toBe('42501')
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session);await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Catálogo de soluções',exact:true}).click()
  await page.getByLabel('Mostrar arquivadas').check();await page.getByLabel('Buscar solução').fill(args.n)
  await expect(page.getByRole('heading',{name:args.n,exact:true})).toBeVisible()
  await expect(page.getByText('Atendimento · Arquivada')).toBeVisible()
 }finally{await f.cleanup()}
})

test('Portfólio: Administração revisa sugestões no catálogo existente',async({browser})=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Requer Supabase local')
 test.setTimeout(90000)
 const f=await operationalFixture()
 const contexts=[]
 const open=async(member,width)=>{
  const context=await browser.newContext({viewport:{width,height:900}})
  contexts.push(context)
  const page=await context.newPage()
  page.setDefaultTimeout(12000)
  await page.addInitScript(session=>localStorage.setItem('sb-127-auth-token',JSON.stringify(session)),member.session)
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Dashboard',exact:true})).toBeVisible()
  const menu=page.getByRole('button',{name:'Abrir navegação',exact:true})
  if(await menu.isVisible())await menu.click()
  await page.getByRole('navigation').getByRole('button',{name:'Catálogo de soluções',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Catálogo de soluções',exact:true})).toBeVisible()
  return page
 }
 try{
  const admin=await open(f.owner,390)
  await admin.getByRole('button',{name:'Sugestões para ampliar o catálogo',exact:true}).click()
  const suggestions=admin.getByRole('combobox',{name:'Sugestão de solução',exact:true})
  await expect(suggestions.getByRole('option',{name:'Site institucional',exact:true})).toHaveCount(0)
  await suggestions.selectOption('Chatbot com IA')
  await admin.getByRole('button',{name:'Revisar sugestão',exact:true}).click()
  const form=admin.getByRole('dialog',{name:'Cadastrar solução',exact:true})
  await expect(form.getByLabel('Categoria',{exact:true})).toHaveValue('Atendimento e automação')
  await expect(form.getByLabel('Solução ativa para novas seleções')).not.toBeChecked()
  const find=()=>f.owner.client.from('hub_solutions').select('name,active,scope_items').eq('workspace_id',f.workspace).eq('name','Chatbot com IA')
  expect(await checked(find())).toEqual([])
  await form.getByLabel('Itens de escopo (um por linha)',{exact:true}).fill('Definir respostas e encaminhamento humano.')
  const rpc='**/rest/v1/rpc/hub_save_solution'
  await admin.route(rpc,route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Serviço indisponível'})}))
  await form.getByRole('button',{name:'Salvar solução',exact:true}).click()
  await expect(form.getByRole('alert')).toContainText('A conexão com o serviço falhou.')
  await expect(form.getByLabel('Itens de escopo (um por linha)',{exact:true})).toHaveValue('Definir respostas e encaminhamento humano.')
  await expect(form.getByLabel('Nome da solução',{exact:true})).toHaveValue('Chatbot com IA')
  expect(await checked(find())).toEqual([])
  await admin.unroute(rpc)
  await form.getByRole('button',{name:'Salvar solução',exact:true}).click()
  await expect(form).toHaveCount(0)
  await expect(suggestions.getByRole('option',{name:'Chatbot com IA',exact:true})).toHaveCount(0)
  const saved=await checked(find())
  expect(saved).toEqual([{name:'Chatbot com IA',active:false,scope_items:['Definir respostas e encaminhamento humano.']}])
  await admin.getByLabel('Mostrar arquivadas').check()
  await admin.getByLabel('Buscar solução').fill('respostas e encaminhamento')
  await expect(admin.getByRole('heading',{name:'Chatbot com IA',exact:true})).toBeVisible()
  const commercial=await open(f.restricted,1280)
  await expect(commercial.getByRole('button',{name:'Sugestões para ampliar o catálogo'})).toHaveCount(0)
  await expect(commercial.getByRole('button',{name:'Cadastrar solução',exact:true})).toHaveCount(0)
 }finally{
  for(const context of contexts)await context.close()
  await f.cleanup()
 }
})