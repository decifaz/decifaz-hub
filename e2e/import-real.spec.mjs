import {test,expect} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {operationalFixture,checked} from './helpers/operational-fixture.mjs'
import {sql} from './helpers/local-db.mjs'
test.use({actionTimeout:15000})
test('CSV: prévia, duplicidade explícita, atualização revisada, falha parcial e repetição',async({page})=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Somente Supabase local.');test.setTimeout(120000)
 const f=await operationalFixture()
 try{
  const base={w:f.workspace,operation_id:randomUUID(),body:{name:'Importado fictício',city:'Fortaleza',profile:{whatsapp:'85999998888'}},initial_stage:'Identificado'}
  expect((await checked(f.owner.client.rpc('hub_import_lead',base))).status).toBe('ready')
  const [a,b]=await Promise.all([checked(f.restricted.client.rpc('hub_import_lead',{...base,decision:'create'})),checked(f.restricted.client.rpc('hub_import_lead',{...base,decision:'create'}))]);expect(a).toEqual(b)
  expect((await checked(f.restricted.client.rpc('hub_import_lead',base))).status).toBe('created')
  const duplicate={...base,operation_id:randomUUID()}
  expect((await checked(f.owner.client.rpc('hub_import_lead',{...duplicate,decision:'create'}))).status).toBe('review')
  const preview=await checked(f.owner.client.rpc('hub_import_lead',duplicate));expect(preview.matches).toHaveLength(1)
  expect((await checked(f.owner.client.rpc('hub_import_lead',{...duplicate,body:{name:'Outro nome fictício',city:'Outra cidade',profile:{whatsapp:'+55 (85) 99999-8888'}}}))).matches).toHaveLength(1)
  const conflict=await checked(f.owner.client.rpc('hub_import_lead',{...duplicate,decision:'update',target:a.lead_id,expected_revision:-1}));expect(conflict.status).toBe('conflict')
  expect((await checked(f.owner.client.rpc('hub_import_lead',{...duplicate,decision:'update',target:a.lead_id,expected_revision:preview.matches[0].revision}))).status).toBe('updated')
  expect((await checked(f.owner.client.rpc('hub_import_lead',{...base,operation_id:randomUUID(),initial_stage:'Ganho'}))).status).toBe('invalid')
  expect((await checked(f.owner.client.rpc('hub_import_lead',{...base,operation_id:randomUUID(),body:{...base.body,profile:{budget:'1000'}}}))).status).toBe('invalid')
  expect((await f.owner.client.rpc('hub_import_lead',{...base,w:f.other})).error?.code).toBe('42501')
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session);await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Importar estabelecimentos',exact:true}).click()
  const csv='Nome;Cidade;WhatsApp\r\nImportado fictício;Fortaleza;(85) 99999-8888\r\nNovo CSV fictício;Fortaleza;(85) 98888-7777\r\n;Fortaleza;123'
  await page.getByLabel('Arquivo CSV').setInputFiles({name:'ficticio.csv',mimeType:'text/csv',buffer:Buffer.from(csv)})
  await page.route('**/rest/v1/rpc/hub_import_lead',route=>route.abort(),{times:1})
  await page.getByRole('button',{name:'Validar e mostrar prévia',exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('Não foi possível validar')
  await page.getByRole('button',{name:'Validar e mostrar prévia',exact:true}).click()
  const row=page.getByRole('row').filter({hasText:'2 · Importado fictício'})
  await expect(row).toContainText('Possível duplicidade')
  await row.getByRole('combobox',{name:'Ação da linha 2',exact:true}).selectOption('update')
  await row.getByRole('combobox',{name:'Cadastro a atualizar na linha 2',exact:true}).selectOption(a.lead_id)
  await row.getByRole('checkbox',{name:/WhatsApp/}).check()
  await page.getByRole('button',{name:'Confirmar linhas selecionadas',exact:true}).click()
  await expect(row).toContainText('Atualizada')
  await expect(page.getByRole('row').filter({hasText:'3 · Novo CSV fictício'})).toContainText('Criada')
  await page.reload()
  await page.getByRole('navigation').getByRole('button',{name:'Importar estabelecimentos',exact:true}).click()
  await page.getByLabel('Arquivo CSV').setInputFiles({name:'ficticio.csv',mimeType:'text/csv',buffer:Buffer.from(csv)})
  await page.getByRole('button',{name:'Validar e mostrar prévia',exact:true}).click()
  await expect(page.getByRole('row').filter({hasText:'3 · Novo CSV fictício'})).toContainText('Criada')
  expect((await checked(f.admin.from('hub_leads').select('id').eq('workspace_id',f.workspace).eq('name','Novo CSV fictício')))).toHaveLength(1)
  await expect(page.getByRole('row').filter({hasText:'4 · Nome ausente'})).toContainText('Nome obrigatório')
  await page.getByRole('button',{name:'Confirmar linhas selecionadas',exact:true}).click()
  expect((await checked(f.admin.from('hub_leads').select('id').eq('workspace_id',f.workspace).eq('name','Novo CSV fictício')))).toHaveLength(1)
  await page.getByRole('button',{name:'Validar e mostrar prévia',exact:true}).click()
  await expect(page.getByRole('row').filter({hasText:'3 · Novo CSV fictício'})).toContainText('Criada')
 }finally{sql(`delete from public.hub_lead_audit where workspace_id='${f.workspace}';delete from public.hub_activity_events where workspace_id='${f.workspace}';`);await f.cleanup()}
})

test('JSON: prevê duplicidade, preserva campos omitidos e repete só o recibo',async({page})=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Somente Supabase local.');test.setTimeout(90000)
 const f=await operationalFixture()
 try{
  const existing=await checked(f.owner.client.rpc('hub_import_lead',{w:f.workspace,operation_id:randomUUID(),body:{name:'JSON existente fictício',city:'Fortaleza',profile:{whatsapp:'85977776666'}},initial_stage:'Identificado',decision:'create'}))
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session)
  await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Importar estabelecimentos',exact:true}).click()
  await page.getByRole('button',{name:'Colar JSON',exact:true}).click()
  const input=page.getByLabel('Cadastro em JSON',{exact:true})
  await input.fill('{"version":1,"records":[{"name":"JSON fictício","stage":"Ganho"}]}')
  const preview=page.getByRole('button',{name:'Validar e mostrar prévia',exact:true})
  await preview.click()
  await expect(page.getByRole('alert')).toContainText('campos de cadastro do modelo')
  const notes='Fonte fictícia: anotação de pesquisa.'
  const data={version:1,records:[{name:'JSON existente fictício',city:'Fortaleza',notes}]}
  await input.fill(JSON.stringify(data))
  await preview.click()
  const row=page.getByRole('row').filter({hasText:'JSON existente fictício'})
  await expect(row).toContainText('Possível duplicidade')
  const original=await checked(f.owner.client.from('hub_leads').select('notes').eq('id',existing.lead_id).single())
  expect(original.notes).not.toBe(notes)
  await row.getByRole('combobox',{name:'Ação da linha 2',exact:true}).selectOption('update')
  await row.getByRole('combobox',{name:'Cadastro a atualizar na linha 2',exact:true}).selectOption(existing.lead_id)
  const confirm=page.getByRole('button',{name:'Confirmar linhas selecionadas',exact:true})
  await confirm.click()
  await expect(page.getByRole('alert')).toContainText('marque os campos')
  await row.getByRole('checkbox',{name:/Observações/}).check()
  await page.getByRole('button',{name:'Confirmar linhas selecionadas',exact:true}).click()
  await expect(row).toContainText('Atualizada')
  const after=await checked(f.owner.client.from('hub_leads').select('notes,profile,revision').eq('id',existing.lead_id).single())
  expect(after.notes).toBe(notes);expect(after.profile.whatsapp).toBe('85977776666')
  await expect(row).toContainText('Aplicados: Observações / evidências')
  await expect(row).toContainText('Preservados: Nome da empresa, Cidade')
  const download=page.waitForEvent('download')
  await page.getByRole('button',{name:'Baixar relatório do lote',exact:true}).click()
  let csv=''
  for await(const chunk of await(await download).createReadStream())csv+=chunk.toString()
  expect(csv).toContain('"2";"Atualizada";"Observações / evidências";"Nome da empresa, Cidade"')
  expect(csv).not.toContain(notes)
  await input.fill(JSON.stringify({records:[{notes,city:'Fortaleza',name:'JSON existente fictício'}],version:1},null,4))
  await preview.click()
  await expect(row).toContainText('Atualizada')
  expect((await checked(f.owner.client.from('hub_leads').select('revision').eq('id',existing.lead_id).single())).revision).toBe(after.revision)
 }finally{sql(`delete from public.hub_lead_audit where workspace_id='${f.workspace}';`);await f.cleanup()}
})

test('API: atualização seletiva por revisão, isolamento e recibo concorrente',async()=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Somente Supabase local.')
 const f=await operationalFixture()
 try{
  const same={w:f.workspace,initial_stage:'Identificado'}
  const original={name:'Empresa fictícia original',city:'Fortaleza',notes:'Nota inicial',profile:{whatsapp:'85977776666'}}
  const created=await checked(f.owner.client.rpc('hub_import_lead',{...same,operation_id:randomUUID(),body:original,decision:'create'}))
  const body={name:'Nome proposto fictício',city:'Recife',notes:'',profile:{whatsapp:original.profile.whatsapp}}
  const identity={...same,operation_id:randomUUID(),body}
  const pre=await checked(f.restricted.client.rpc('hub_import_lead',identity))
  const start=pre.matches.find(match=>match.id===created.lead_id)
  const update={...identity,target:created.lead_id,expected_revision:start.revision,selected_fields:['notes']}
  const rpc=(params=update)=>f.restricted.client.rpc('hub_import_lead_fields',params)
  expect((await rpc({...update,w:f.other})).data?.status).toBe('review')
  expect((await f.owner.client.rpc('hub_import_lead_fields',{...update,w:f.other})).error?.code).toBe('42501')
  expect((await rpc({...update,selected_fields:[]})).error?.code).toBe('22023')
  expect((await rpc({...update,selected_fields:['due']})).error?.code).toBe('22023')
  const concurrent=await checked(f.owner.client.rpc('hub_save_lead',{w:f.workspace,l:created.lead_id,expected_revision:start.revision,body:{name:original.name,notes:'Editado pela outra sessão'}}))
  const conflict=await checked(rpc())
  expect(conflict).toMatchObject({status:'conflict',matches:[{id:created.lead_id,revision:concurrent.current.revision}]})
  const confirmed={...update,expected_revision:conflict.matches[0].revision}
  const [a,b]=await Promise.all([checked(rpc(confirmed)),checked(rpc(confirmed))])
  expect(a).toEqual(b)
  expect(a).toMatchObject({status:'updated',lead_id:created.lead_id,applied_fields:['notes']})
  expect(await checked(f.restricted.client.rpc('hub_import_lead',identity))).toEqual(a)
  expect((await rpc({...confirmed,selected_fields:['name']})).error?.code).toBe('22023')
  expect(await checked(f.owner.client.from('hub_leads').select('name,city,notes,revision').eq('id',created.lead_id).single()))
   .toEqual({name:original.name,city:original.city,notes:'',revision:concurrent.current.revision+1})
 }finally{sql(`delete from public.hub_lead_audit where workspace_id='${f.workspace}';`);await f.cleanup()}
})