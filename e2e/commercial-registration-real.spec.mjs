import {test,expect} from '@playwright/test'
import {chooseOption} from './helpers/choose-option.mjs'
import {operationalFixture,checked} from './helpers/operational-fixture.mjs'
import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
test.skip(process.env.HUB_REAL_E2E!=='1','Supabase local obrigatório')
test('Cadastro: IDs estáveis, arquivo, legado, responsável ativo, verificação, isolamento e API',async()=>{
 const f=await operationalFixture()
 try{
  const before=await checked(f.owner.client.from('hub_leads').select('*').eq('id',f.prospect).single());expect(before.profile.segment_id).toBe('professional')
  let r=await checked(f.owner.client.rpc('hub_save_lead',{w:f.workspace,l:f.prospect,expected_revision:before.revision,body:{name:before.name,profile:{segment_id:'food',origin_id:'other',origin_other:'Evento fictício',owner_id:f.second.id,municipality_id:'2304400',uf:'CE'}}}));expect(r.status).toBe('saved');expect(r.current.profile).not.toHaveProperty('segment_legacy');expect(r.current.segment).toBe('Alimentação');expect(r.current.profile.owner_id).toBe(f.second.id)
  const rename=await checked(f.owner.client.rpc('hub_save_commercial_classification',{w:f.workspace,k:'segment',i:'food',n:'Alimentação revisada fictícia',parent:null,enabled:false,expected_revision:0}));expect(rename.status).toBe('saved')
  const existing=await checked(f.owner.client.rpc('hub_save_lead',{w:f.workspace,l:f.prospect,expected_revision:r.current.revision,body:{name:'Legado permanece editável'}}));expect(existing.current.profile.segment_id).toBe('food');expect(existing.current.segment).toBe('Alimentação revisada fictícia')
  expect((await f.owner.client.rpc('hub_save_lead',{w:f.workspace,l:f.meetingLead,expected_revision:0,body:{name:'Nova associação negada',profile:{segment_id:'food'}}})).error?.code).toBe('22023')
  expect((await f.restricted.client.rpc('hub_save_commercial_classification',{w:f.workspace,k:'segment',i:'food',n:'Negado',parent:null,enabled:true,expected_revision:1})).error?.code).toBe('42501')
  expect((await f.owner.client.rpc('hub_commercial_classifications',{w:f.other})).error?.code).toBe('42501')
  await checked(f.owner.client.rpc('hub_update_member_active',{w:f.workspace,u:f.second.id,enabled:false,expected_revision:0}))
  r=await checked(f.owner.client.rpc('hub_save_lead',{w:f.workspace,l:f.prospect,expected_revision:existing.current.revision,body:{name:'Vínculo antigo preservado'}}));expect(r.current.profile.owner_id).toBe(f.second.id)
  expect((await f.owner.client.rpc('hub_save_lead',{w:f.workspace,l:f.lead,expected_revision:0,body:{name:'Novo vínculo negado',profile:{owner_id:f.second.id}}})).error?.code).toBe('22023')
  expect((await f.owner.client.rpc('hub_save_lead',{w:f.workspace,l:f.prospect,expected_revision:r.current.revision,body:{name:r.current.name,profile:{verification_code:'checked',verification_criteria:'identity',verification_note:'Não basta'}}})).error?.code).toBe('22023')
  r=await checked(f.owner.client.rpc('hub_save_lead',{w:f.workspace,l:f.prospect,expected_revision:r.current.revision,body:{name:r.current.name,profile:{verification_code:'checked',verification_criteria:'identity,location,contact',verification_note:'Conferência fictícia documentada',whatsapp:'(11) 99999-0000',phone_kind:'br'}}}));expect(r.current.profile.verification_by).toBe(f.owner.id);expect(r.current.profile.phone_normalized).toBe('+5511999990000');expect(r.current.stage).toBe(before.stage)
  expect((await f.owner.client.from('hub_commercial_classification_audit').update({kind:'origin'}).eq('workspace_id',f.workspace)).error?.code).toBe('42501')
  const csv=await checked(f.owner.client.rpc('hub_crm_export',{w:f.workspace}));expect(csv).toContain('"segment_id"');expect(csv).toContain('"food"');expect(csv).not.toContain('2400,00')
 }finally{await f.cleanup()}
})

test('Sede internacional: busca, CSV, API, mudança de país e entrada manual',async({page})=>{
 const f=await operationalFixture();test.setTimeout(60000)
 try{
  const foreign={name:'Empresa argentina fictícia',city:'Rosario',profile:{country:'AR',address_region:'Santa Fe',postal_code:'S2000ABC',site_type:'physical',street:'Calle Ficticia',number:'25'}}
  const args={w:f.workspace,operation_id:randomUUID(),body:foreign,initial_stage:'Identificado'}
  expect((await checked(f.owner.client.rpc('hub_import_lead',{...args,body:{...foreign,profile:{...foreign.profile,postal_code:'12345678'}}}))).status).toBe('invalid')
  const imported=await checked(f.owner.client.rpc('hub_import_lead',{...args,decision:'create'}))
  expect(imported.status).toBe('created')
  const row=await checked(f.owner.client.from('hub_leads').select('*').eq('workspace_id',f.workspace).eq('name',foreign.name).single())
  expect(row.profile).toMatchObject(foreign.profile)
  expect((await checked(f.owner.client.rpc('hub_crm_export',{w:f.workspace,q:'Argentina'}))).split('\n').at(1)).toContain('"S2000ABC"')
  expect((await f.owner.client.rpc('hub_save_lead',{w:f.other,l:row.id,expected_revision:row.revision,body:foreign})).error?.code).toBe('42501')
  const none=await checked(f.owner.client.rpc('hub_save_lead',{w:f.workspace,l:null,expected_revision:null,body:{name:'Empresa remota fictícia',city:'Lisboa',profile:{country:'PT',site_type:'none'}}}))
  expect(none.current.profile.site_type).toBe('none')

  await page.addInitScript(session=>localStorage.setItem('sb-127-auth-token',JSON.stringify(session)),f.owner.session)
  await page.goto('/');await page.getByRole('navigation').getByRole('button',{name:'Captação e CRM',exact:true}).click()
  await page.getByRole('button',{name:foreign.name,exact:true}).click();await page.getByText('Editar dados do estabelecimento',{exact:true}).click()
  await page.getByRole('button',{name:'Localização',exact:true}).click()
  await expect(page.getByLabel('País',{exact:true})).toHaveValue('Argentina')
  await expect(page.getByLabel('Código postal argentino (CPA)',{exact:true})).toHaveValue('S2000ABC')
  let release;const wait=new Promise(resolve=>{release=resolve})
  const requested=page.waitForRequest(req=>req.url().includes('/v2.0/direcciones'))
  await page.route('https://apis.datos.gob.ar/**',async route=>{await wait;await route.fulfill({json:{direcciones:[{nomenclatura:'Sugestão fictícia',calle:{nombre:'Não aplicar'}}]}}).catch(()=>{})})
  await page.getByRole('button',{name:'Sugerir endereço da sede'}).click();await requested
  await chooseOption(page.getByLabel('País',{exact:true}),'PT','Portugal');release()
  await expect(page.getByRole('list',{name:'Sugestões de localização'})).toHaveCount(0)
  await expect(page.getByLabel('Logradouro',{exact:true})).toHaveValue('')
  await chooseOption(page.getByLabel('País',{exact:true}),'AR');await expect(page.getByLabel('Logradouro',{exact:true})).toHaveValue('Calle Ficticia')
  await chooseOption(page.getByLabel('País',{exact:true}),'PT','Portugal')
  await page.getByLabel('Estado, província ou região',{exact:true}).fill('Lisboa')
  await page.getByLabel('Cidade',{exact:true}).fill('Lisboa')
  await page.getByLabel('Código postal',{exact:true}).fill('1234-567')
  await page.getByRole('button',{name:'Salvar lead',exact:true}).click()
  await expect(page.locator('.lead-details').getByText('Ficha salva.',{exact:true})).toBeVisible()
  const latest=await checked(f.owner.client.from('hub_leads').select('profile,revision').eq('id',row.id).single())
  expect(latest.profile).toMatchObject({country:'PT',postal_code:'1234-567',address_region:'Lisboa',uf:'',municipality_id:''})
  expect((await checked(f.owner.client.rpc('hub_save_lead',{w:f.workspace,l:row.id,expected_revision:row.revision,body:foreign}))).status).toBe('conflict')
  fs.mkdirSync('.validation/commercial-registration',{recursive:true});await page.screenshot({path:'.validation/commercial-registration/sede-internacional.png'})
 }finally{await f.cleanup()}
})
test('Cadastro: CEP opcional, resposta atrasada, edição preservada, telefone, teclado e celular',async({page})=>{
 const f=await operationalFixture();test.setTimeout(90000)
 try{
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session);await page.goto('/');await page.getByRole('navigation').getByRole('button',{name:'Captação e CRM',exact:true}).click();await page.getByRole('button',{name:'Studio Aurora · fictício',exact:true}).click();await page.getByText('Editar dados do estabelecimento',{exact:true}).click()
  await expect(page.getByLabel('Nome da empresa',{exact:true})).toHaveValue('Studio Aurora · fictício');await chooseOption(page.getByLabel('Segmento',{exact:true}),'food')
  await page.getByRole('button',{name:'Localização',exact:true}).click()
  // Editing the street inside the typing delay must not cancel the scheduled CEP lookup.
  const pending=page.waitForRequest(r=>r.url().includes('viacep.com.br'),{timeout:3000});await page.route('https://viacep.com.br/**',route=>route.abort(),{times:1})
  await page.getByLabel('CEP',{exact:true}).fill('00000002');await page.getByLabel('Logradouro',{exact:true}).fill('Rua antes da consulta');await pending;await expect(page.getByRole('status').filter({hasText:'CEP indisponível'})).toBeVisible()
  let release;const gate=new Promise(r=>release=r);const requested=page.waitForRequest(r=>r.url().includes('viacep.com.br'))
  await page.route('https://viacep.com.br/**',async route=>{await gate;await route.fulfill({contentType:'application/json',body:JSON.stringify({uf:'CE',ibge:'2304400',localidade:'Fortaleza',bairro:'Bairro fictício',logradouro:'Sugestão fictícia'})})},{times:1})
  await page.getByLabel('CEP',{exact:true}).fill('00000000');await requested;await page.getByLabel('Logradouro',{exact:true}).fill('Rua digitada durante a consulta');release();await expect(page.getByRole('status').filter({hasText:'Preenchido pelo CEP: UF.'})).toBeVisible();await expect(page.getByText('Município IBGE 2304400',{exact:true})).toBeVisible();await page.getByRole('list',{name:'Sugestões de localização'}).getByRole('button').first().click();await expect(page.getByRole('status').filter({hasText:/Sugestões aplicadas|campos preenchidos foram preservados/})).toBeVisible();await expect(page.getByLabel('Logradouro',{exact:true})).toHaveValue('Rua digitada durante a consulta')
  await page.route('https://viacep.com.br/**',route=>route.fulfill({json:{erro:true}}),{times:1})
  await page.getByLabel('CEP',{exact:true}).fill('99999999')
  await expect(page.getByRole('status').filter({hasText:'CEP não encontrado'})).toBeVisible()
  await page.route('https://viacep.com.br/**',route=>route.fulfill({json:{uf:'CE',ibge:'2304400',localidade:'Fortaleza',logradouro:'Rua conferida fictícia',bairro:'Bairro fictício'}}),{times:1})
  await page.getByLabel('CEP',{exact:true}).fill('00000003')
  await page.getByRole('list',{name:'Sugestões de localização'}).getByRole('button').first().click()
  await expect(page.getByRole('region',{name:'Conferir alterações do endereço'})).toContainText('Rua digitada durante a consulta')
  await page.getByRole('button',{name:'Manter dados informados'}).click()
  await expect(page.getByLabel('Logradouro',{exact:true})).toHaveValue('Rua digitada durante a consulta')
  await page.route('https://viacep.com.br/**',route=>route.abort());await page.getByLabel('CEP',{exact:true}).fill('00000001');await expect(page.getByRole('status').filter({hasText:'CEP indisponível'})).toBeVisible()
  await page.getByRole('button',{name:'Canais e contato',exact:true}).click();await page.getByLabel('WhatsApp',{exact:true}).fill('+44 20 7946 0000');await page.getByLabel('Tratamento do telefone').selectOption('international')
  await page.getByRole('button',{name:'Salvar lead',exact:true}).click();await expect(page.locator('.lead-details').getByText('Ficha salva.',{exact:true})).toBeVisible();const row=await checked(f.owner.client.from('hub_leads').select('profile').eq('id',f.prospect).single());expect(row.profile.street).toBe('Rua digitada durante a consulta');expect(row.profile.phone_normalized).toBe('+442079460000');expect(row.profile.segment_id).toBe('food')
  fs.mkdirSync('.validation/commercial-registration',{recursive:true});for(const [width,theme]of [[1440,'light'],[390,'dark']]){await page.setViewportSize({width,height:900});await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);await page.screenshot({path:'.validation/commercial-registration/ficha-'+width+'-'+theme+'.png',fullPage:true})}
 }finally{await f.cleanup()}
})

test('Cadastro: seletor por teclado e validação parcial sem perder o rascunho',async({page})=>{
 test.setTimeout(90000)
 page.setDefaultTimeout(15000)
 const f=await operationalFixture()
 try{
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session)
  await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Captação e CRM',exact:true}).click()
  await page.getByRole('button',{name:'Studio Aurora · fictício',exact:true}).click()
  await page.getByText('Editar dados do estabelecimento',{exact:true}).click()
  const segment=page.getByRole('combobox',{name:'Segmento',exact:true})
  await segment.click()
  await expect(page.getByRole('listbox',{name:'Opções disponíveis',exact:true}).getByRole('option',{name:'Alimentação',exact:true})).toBeVisible()
  await segment.fill('  alimentacao  ')
  await segment.press('ArrowDown')
  await segment.press('Enter')
  await expect(segment).toHaveValue('Alimentação')
  await page.getByRole('button',{name:'Contexto comercial',exact:true}).click()
  const verification=page.getByRole('combobox',{name:'Verificação cadastral',exact:true})
  await verification.selectOption('partial')
  await page.getByRole('button',{name:'Contexto comercial',exact:true}).click()
  const saves=[]
  page.on('request',request=>{if(request.url().endsWith('/rpc/hub_save_commercial_lead'))saves.push(request)})
  await page.getByRole('button',{name:'Salvar lead',exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('Marque um ou dois critérios')
  await expect(verification).toBeFocused()
  expect(saves).toHaveLength(0)
  await expect(page.getByRole('group',{name:'Critérios cadastrais conferidos'})).toBeVisible()
  await page.getByRole('checkbox',{name:'Nome e segmento conferidos',exact:true}).check()
  await page.getByRole('button',{name:'Salvar lead',exact:true}).click()
  await expect(page.locator('.lead-details').getByText('Ficha salva.',{exact:true})).toBeVisible()
  const row=await checked(f.owner.client.from('hub_leads').select('profile').eq('id',f.prospect).single())
  expect(row.profile).toMatchObject({segment_id:'food',verification_code:'partial',verification_criteria:'identity'})
 }finally{await f.cleanup()}
})

test('Cadastro rápido: revisão de duplicidade entre sessões e reenvio sem nova ficha',async()=>{
 const f=await operationalFixture()
 try{
  const body={name:'Empório fictício recém-identificado'}
  const a={w:f.workspace,operation_id:randomUUID(),body}
  const b={...a,operation_id:randomUUID()}
  const results=await Promise.all([
   checked(f.owner.client.rpc('hub_create_commercial_lead',a)),
   checked(f.restricted.client.rpc('hub_create_commercial_lead',b))
  ])
  const saved=results.find(result=>result.status==='saved')
  expect(saved).toBeTruthy()
  const review=results.find(result=>result.status==='review')
  expect(review.matches).toEqual([{id:saved.current.id,name:body.name,city:''}])
  const [peer,args]=results[1].status==='review'?[f.restricted.client,b]:[f.owner.client,a]
  const approved={...args,acknowledged:[saved.current.id]}
  const separate=await checked(peer.rpc('hub_create_commercial_lead',approved))
  expect(separate.current.id).not.toBe(saved.current.id)
  expect(await checked(peer.rpc('hub_create_commercial_lead',approved))).toEqual(separate)
  expect(await checked(peer.from('hub_leads').select('id').eq('workspace_id',f.workspace).eq('name',body.name))).toHaveLength(2)
  expect((await f.owner.client.rpc('hub_create_commercial_lead',{...a,w:f.other})).error?.code).toBe('42501')
  expect((await checked(f.restricted.client.rpc('hub_create_commercial_lead',{...a,w:f.other}))).status).toBe('saved')
  const next={...b,operation_id:randomUUID(),body:{...body,name:'EMPORIO FICTICIO RECEM-IDENTIFICADO',city:'Fortaleza'}}
  const known=await checked(peer.rpc('hub_create_commercial_lead',next))
  expect(known.status).toBe('review')
  expect(known.matches.map(match=>match.id).sort()).toEqual([saved.current.id,separate.current.id].sort())
 }finally{await f.cleanup()}
})

test('Cadastro rápido: retoma a empresa existente ou salva e prepara o próximo cadastro',async({page})=>{
 test.setTimeout(60000)
 const f=await operationalFixture()
 try{
  await page.setViewportSize({width:390,height:844})
  await page.addInitScript(session=>localStorage.setItem('sb-127-auth-token',JSON.stringify(session)),f.owner.session)
  await page.goto('/')
  await page.getByRole('button',{name:'Abrir navegação',exact:true}).click()
  await page.getByRole('navigation').getByRole('button',{name:'Captação e CRM',exact:true}).click()
  await page.getByRole('button',{name:/Novo lead/}).click()
  const form=page.locator('.lead-details'),name=form.getByRole('textbox',{name:'Nome da empresa',exact:true})
  await name.fill('Studio Aurora · fictício')
  await form.getByRole('button',{name:'Salvar e cadastrar outro'}).click()
  const duplicates=form.getByRole('region',{name:'Possível cadastro duplicado'})
  await expect(duplicates.getByRole('heading')).toBeFocused()
  await expect(name).toHaveValue('Studio Aurora · fictício')
  fs.mkdirSync('.validation/commercial-registration',{recursive:true})
  await page.screenshot({path:'.validation/commercial-registration/cadastro-duplicidade-390.png'})
  await duplicates.getByRole('button',{name:'Studio Aurora · fictício · Fortaleza',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Jornada comercial de Studio Aurora · fictício'})).toBeVisible()
  await expect(page).toHaveURL(new RegExp(f.prospect+'$'))
  expect(await checked(f.owner.client.from('hub_leads').select('id').eq('workspace_id',f.workspace).eq('name','Studio Aurora · fictício'))).toEqual([{id:f.prospect}])

  await page.getByRole('button',{name:'← Voltar à lista',exact:true}).click()
  await page.getByRole('button',{name:/Novo lead/}).click()
  await expect(name).toHaveValue('Studio Aurora · fictício')
  await name.fill('Empresa nova fictícia 01')
  await form.getByRole('button',{name:'Salvar e cadastrar outro'}).click()
  await expect(form.getByRole('status')).toContainText('Cadastro salvo. Digite o nome do próximo.')
  await expect(name).toBeFocused()
  await expect(name).toHaveValue('')
  await name.fill('Empresa nova fictícia 02')
  await form.getByRole('button',{name:'Salvar lead',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Jornada comercial de Empresa nova fictícia 02'})).toBeVisible()
  const persisted=await checked(f.second.client.from('hub_leads').select('name,stage').eq('workspace_id',f.workspace).like('name','Empresa nova fictícia %').order('name'))
  expect(persisted).toEqual([{name:'Empresa nova fictícia 01',stage:'Identificado'},{name:'Empresa nova fictícia 02',stage:'Identificado'}])
 }finally{await f.cleanup()}
})