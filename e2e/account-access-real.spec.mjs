import {apiUrl} from './helpers/stack.mjs'
import {chooseOption} from './helpers/choose-option.mjs'
import{test,expect}from'@playwright/test'
import{createClient}from'@supabase/supabase-js'
import{randomUUID as uuid}from'node:crypto'
import{mkdirSync}from'node:fs'
import{operationalFixture,checked}from'./helpers/operational-fixture.mjs'
import{sql}from'./helpers/local-db.mjs'

test.describe.configure({mode:'serial'})
test.use({trace:'off',video:'off'})
const jpeg=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9oADAMBAAIAAwAAABAf/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPxB//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPxB//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxB//9k=','base64')
async function profile(f,user){
 const path=user.id+'/'+uuid()+'.jpg';await checked(user.client.storage.from('hub-profile-photos').upload(path,jpeg,{contentType:'image/jpeg'}))
 const body={full_name:'Integrante Fictício',phone:'+5585999990000',work_uf:'CE',work_city:'Fortaleza',work_area:'Centro fictício',work_address:'Referência profissional fictícia',avatar_path:path}
 return{path,body,result:await checked(user.client.rpc('hub_save_my_profile',{expected_revision:0,body}))}
}
test('Perfil obrigatório e sessão por senha valem na API; isolamento e conflito preservam a edição',async()=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Somente banco local descartável; não executar junto à suíte legada.')
 const f=await operationalFixture();sql('update hub_private.account_settings set enforced=true');let stored;const extra=[]
 try{
  const s=await checked(f.owner.client.rpc('hub_account_status'));expect(s.enforced).toBe(true);expect(s.password_session).toBe(true);expect(s.profile).toBeNull()
  expect((await checked(f.owner.client.from('hub_leads').select('id').eq('workspace_id',f.workspace)))).toHaveLength(0)
  stored=await profile(f,f.owner);expect(stored.result.status).toBe('saved')
  extra.push((await profile(f,f.restricted)).path,(await profile(f,f.second)).path)
  expect((await checked(f.owner.client.from('hub_leads').select('id').eq('workspace_id',f.workspace))).length).toBe(3)
  expect((await f.restricted.client.storage.from('hub-profile-photos').download(stored.path)).error).toBeTruthy()
  expect((await f.restricted.client.rpc('hub_team_profiles',{w:f.workspace})).error?.code).toBe('42501')
  expect((await f.owner.client.rpc('hub_team_profiles',{w:f.other})).error?.code).toBe('42501')
  expect((await f.restricted.client.from('hub_proposals').select('record')).error?.code).toBe('42501')
  expect((await checked(f.owner.client.rpc('hub_team_profiles',{w:f.workspace}))).find(member=>member.user_id===f.owner.id).profile.full_name).toBe(stored.body.full_name)
  expect((await f.second.client.storage.from('hub-profile-photos').download(stored.path)).error).toBeNull()
  const second=createClient(apiUrl,process.env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});await checked(second.auth.signInWithPassword({email:f.owner.email,password:f.owner.password}))
  const a=await checked(f.owner.client.rpc('hub_save_my_profile',{expected_revision:1,body:{...stored.body,work_area:'Área revisada fictícia'}}));expect(a.status).toBe('saved')
  const b=await checked(second.rpc('hub_save_my_profile',{expected_revision:1,body:{...stored.body,work_area:'Rascunho da segunda sessão'}}));expect(b.status).toBe('conflict');expect(b.current.work_area).toBe('Área revisada fictícia')
  const link=await checked(f.admin.auth.admin.generateLink({type:'magiclink',email:f.owner.email})),otp=createClient(apiUrl,process.env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
  await checked(otp.auth.verifyOtp({token_hash:link.properties.hashed_token,type:'email'}))
  expect((await checked(otp.rpc('hub_account_status'))).password_session).toBe(false)
  expect((await checked(otp.from('hub_leads').select('id').eq('workspace_id',f.workspace)))).toHaveLength(0)
  expect((await otp.rpc('hub_save_my_profile',{expected_revision:2,body:stored.body})).error?.code).toBe('42501')
  expect((await checked(f.owner.client.from('hub_leads').select('id').eq('workspace_id',f.other)))).toHaveLength(0)
  const member=await checked(f.admin.from('hub_members').select('role_revision').eq('workspace_id',f.workspace).eq('user_id',f.owner.id).single())
  expect((await checked(f.second.client.rpc('hub_update_member_active',{w:f.workspace,u:f.owner.id,enabled:false,expected_revision:member.role_revision}))).status).toBe('saved')
  expect((await checked(f.owner.client.from('hub_leads').select('id').eq('workspace_id',f.workspace)))).toHaveLength(0)
  expect((await f.owner.client.rpc('hub_save_my_profile',{expected_revision:2,body:stored.body})).error?.code).toBe('42501')
 }finally{sql('update hub_private.account_settings set enforced=false');await f.admin.storage.from('hub-profile-photos').remove([...(stored?[stored.path]:[]),...extra]);await f.cleanup()}
})

test('Login por senha e cadastro guiado mantêm dados entre etapas no celular',async({page})=>{
 test.setTimeout(60000)
 test.skip(process.env.HUB_REAL_E2E!=='1','Somente ambiente local.')
 const f=await operationalFixture();sql('update hub_private.account_settings set enforced=true')
 mkdirSync('.validation/account-captures',{recursive:true})
 try{
  await page.setViewportSize({width:390,height:844});await page.goto('/')
  await expect(page.getByRole('heading',{name:'Entre no Decifaz Hub',exact:true})).toBeVisible()
  await page.screenshot({path:'.validation/account-captures/login-mobile-claro.png',fullPage:true})
  await page.getByRole('button',{name:'Ativar tema escuro'}).click();await page.screenshot({path:'.validation/account-captures/login-mobile-escuro.png',fullPage:true});await page.getByRole('button',{name:'Ativar tema claro'}).click()
  await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'.validation/account-captures/login-desktop-claro.png',fullPage:true});await page.setViewportSize({width:390,height:844})
  await expect(page.getByRole('button',{name:'Enviar link de acesso',exact:true})).toHaveCount(0)
  await page.getByLabel('E-mail',{exact:true}).fill(f.owner.email);await page.getByLabel('Senha',{exact:true}).fill(f.owner.password);await page.getByRole('button',{name:'Entrar',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Complete seu cadastro',exact:true})).toBeVisible()
  await page.getByLabel('Nome completo',{exact:true}).fill('Marina Fictícia')
  const photo=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=100;canvas.height=100;const context=canvas.getContext('2d');context.fillStyle='#3a4a6f';context.fillRect(0,0,100,100);context.fillStyle='#fff';context.font='48px sans-serif';context.fillText('MF',8,65);return canvas.toDataURL('image/png').split(',')[1]})
  await page.getByLabel('Foto de perfil',{exact:true}).setInputFiles({name:'foto-ficticia.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')})
  await expect(page.getByAltText('Prévia da sua foto de perfil')).toBeVisible()
  await page.screenshot({path:'.validation/account-captures/perfil-identificacao-mobile.png',fullPage:true})
  await page.getByRole('button',{name:'Continuar',exact:true}).click()
  await expect(page.locator('fieldset:not([hidden]) legend')).toBeFocused()
  await page.screenshot({path:'.validation/account-captures/perfil-contato-foco.png',fullPage:true})
  await test.step('Preencher contato e atuação',async()=>{await page.getByLabel('Telefone com DDD',{exact:true}).fill('(85) 99999-0000');await page.getByRole('combobox',{name:'UF de atuação',exact:true}).selectOption('CE');await page.getByLabel('Município de atuação',{exact:true}).fill('Fortaleza');await page.getByLabel('Bairros ou regiões de atuação',{exact:true}).fill('Centro e Aldeota · fictícios')})
  await page.getByLabel('Telefone com DDD',{exact:true}).fill('123');await page.getByRole('button',{name:'Continuar',exact:true}).click();await expect(page.getByLabel('Telefone com DDD',{exact:true})).toBeFocused();await expect(page.getByRole('alert')).toContainText('Informe o telefone com DDD');await page.screenshot({path:'.validation/account-captures/perfil-telefone-invalido-foco.png',fullPage:true});await page.getByLabel('Telefone com DDD',{exact:true}).fill('(85) 99999-0000')
  await page.getByRole('button',{name:'Voltar',exact:true}).click();await expect(page.getByLabel('Nome completo',{exact:true})).toHaveValue('Marina Fictícia')
  await expect(page.locator('fieldset:not([hidden]) legend')).toBeFocused()
  await page.getByRole('button',{name:'Continuar',exact:true}).click();await expect(page.getByLabel('Telefone com DDD',{exact:true})).toHaveValue('(85) 99999-0000')
  await page.getByRole('button',{name:'Continuar',exact:true}).click();await expect(page.getByText('Marina Fictícia',{exact:true})).toBeVisible()
  await page.screenshot({path:'.validation/account-captures/perfil-mobile-claro.png',fullPage:true})
  await page.getByRole('button',{name:'Ativar tema escuro'}).click();await page.screenshot({path:'.validation/account-captures/perfil-mobile-escuro.png',fullPage:true});await page.getByRole('button',{name:'Ativar tema claro'}).click()
  await page.getByRole('button',{name:'Concluir cadastro e entrar',exact:true}).click();await expect(page.getByRole('heading',{name:'Fila de ações',exact:true})).toBeVisible()
  expect((await checked(f.owner.client.rpc('hub_account_status'))).profile.full_name).toBe('Marina Fictícia')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true)
 }finally{sql('update hub_private.account_settings set enforced=false');const photos=await f.admin.storage.from('hub-profile-photos').list(f.owner.id);if(photos.data?.length)await f.admin.storage.from('hub-profile-photos').remove(photos.data.map(p=>f.owner.id+'/'+p.name));await f.cleanup()}
})

test('Perfil argentino no celular preserva revisão, privacidade e fallback manual',async({page})=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Somente ambiente local')
 const f=await operationalFixture();let path
 try{
  const saved=await profile(f,f.owner);path=saved.path
  await page.setViewportSize({width:390,height:844})
  await page.addInitScript(session=>localStorage.setItem('sb-127-auth-token',JSON.stringify(session)),f.owner.session)
  await page.route('https://apis.datos.gob.ar/georef/**',route=>route.abort())
  await page.goto('/');await page.getByRole('button',{name:'Meu cadastro',exact:true}).click()
  await page.getByRole('button',{name:'Continuar',exact:true}).click()
  await chooseOption(page.getByLabel('País de atuação'),'AR')
  await expect(page.getByLabel('UF de atuação')).toHaveCount(0)
  await page.getByLabel('Telefone com código do país',{exact:true}).fill('+54 11 5555 0100')
  await page.getByLabel('Localidade',{exact:true}).fill('Buenos')
  await expect(page.getByRole('status').filter({hasText:'Consulta indisponível'})).toBeVisible()
  await page.route('https://apis.datos.gob.ar/georef/api/v2.0/localidades?**',route=>route.fulfill({json:{localidades:[{nombre:'Buenos Aires',provincia:{nombre:'Ciudad Autónoma de Buenos Aires'}}]}}),{times:1})
  await page.getByLabel('Localidade',{exact:true}).fill('Buenos A')
  await page.getByRole('list',{name:'Sugestões de localização'}).getByRole('button').press('Enter')
  await expect(page.getByLabel('Província ou Cidade Autônoma',{exact:true})).toHaveValue('Ciudad Autónoma de Buenos Aires')
  await expect(page.getByLabel('Localidade',{exact:true})).toHaveValue('Buenos Aires')
  await page.getByLabel('Código postal argentino (CPA)',{exact:true}).fill('c1000abc')
  await page.getByRole('button',{name:'Continuar',exact:true}).press('Enter')
  await expect(page.getByText(/Argentina · C1000ABC/)).toBeVisible()
  await page.getByRole('button',{name:'Ativar tema escuro'}).click()
  mkdirSync('.validation/account-captures',{recursive:true});await page.screenshot({path:'.validation/account-captures/perfil-argentina-mobile.png'})
  await page.getByRole('button',{name:'Salvar meu cadastro'}).click()
  await expect(page.getByRole('heading',{name:'Fila de ações',exact:true})).toBeVisible()
  const after=await checked(f.owner.client.rpc('hub_account_status'))
  expect(after.profile).toMatchObject({work_country:'AR',work_uf:'',work_postal_code:'C1000ABC',work_region:'Ciudad Autónoma de Buenos Aires',revision:2})
  expect((await checked(f.owner.client.rpc('hub_save_my_profile',{expected_revision:1,body:saved.body}))).status).toBe('conflict')
  const legacySave=await checked(f.owner.client.rpc('hub_save_my_profile',{expected_revision:2,body:{...saved.body,phone:'+541155550100',work_uf:'',work_city:'Buenos Aires'}}))
  expect(legacySave.current).toMatchObject({work_country:'AR',work_region:'Ciudad Autónoma de Buenos Aires',work_postal_code:'C1000ABC',revision:3})
  expect((await f.restricted.client.rpc('hub_team_profiles',{w:f.workspace})).error?.code).toBe('42501')
 }finally{if(path)await f.admin.storage.from('hub-profile-photos').remove([path]);await f.cleanup()}
})

test('Pré-expansão mantém sessão autorizada; recusa e falha de rede não abrem o Hub',async({page})=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Somente ambiente local')
 const f=await operationalFixture()
 try{
  await page.addInitScript(session=>localStorage.setItem('sb-127-auth-token',JSON.stringify(session)),f.owner.session)
  await page.route('**/rest/v1/rpc/hub_account_status',route=>route.fulfill({status:404,json:{code:'PGRST202',message:'Could not find public.hub_account_status in schema cache'}}))
  await page.goto('/');await expect(page.getByRole('heading',{name:'Fila de ações',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Meu cadastro',exact:true})).toHaveCount(0)
  await page.route('**/rest/v1/rpc/hub_account_status',route=>route.fulfill({status:403,json:{code:'42501',message:'Denied'}}))
  await page.reload();await expect(page.getByRole('heading',{name:'Conferindo seu cadastro',exact:true})).toBeVisible();await expect(page.getByRole('alert')).toContainText('Não foi possível conferir seu cadastro');await expect(page.getByRole('heading',{name:'Fila de ações',exact:true})).toHaveCount(0)
  await page.route('**/rest/v1/rpc/hub_account_status',route=>route.abort());await page.getByRole('button',{name:'Tentar novamente',exact:true}).click();await expect(page.getByRole('alert')).toContainText('Não foi possível conferir seu cadastro')
 }finally{await f.cleanup()}
})
