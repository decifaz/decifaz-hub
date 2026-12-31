import {mailUrl,apiUrl,appUrl} from './helpers/stack.mjs'
import {test,expect} from '@playwright/test'
import {createClient} from '@supabase/supabase-js'
import {randomUUID} from 'node:crypto'
import {passwordAuth} from './helpers/password-auth.mjs'
import {operationalFixture,checked} from './helpers/operational-fixture.mjs'
import {deliverInvite,inviteMailConfig} from '../supabase/functions/_shared/auth-invite.mjs'

test.use({trace:'off',video:'off'})
test('Auth sem registro público: convite prepara senha, recuperação preserva conta e Mailpit recebe identidade Decifaz',async({browser})=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Auth e correio locais apenas')
 test.setTimeout(90000)
 const auth=await passwordAuth(),f=await operationalFixture(),contexts=[],users=[]
 const mailbox=mailUrl
 // GoTrue alone has no /auth/v1 routing, so admin API uses a tiny URL-normalizing fetch.
 const service=createClient(apiUrl,process.env.HUB_TEST_ADMIN_KEY,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(url,options)=>{if(!String(url).includes('/auth/v1'))return fetch(url,options);const headers=new Headers(options?.headers);headers.set('Authorization','Bearer '+auth.adminToken);return fetch(String(url).replace(apiUrl+'/auth/v1',auth.endpoint),{...options,headers})}}})
 async function message(email){
  let id
  await expect.poll(async()=>{const data=await(await fetch(mailbox+'/api/v1/messages')).json();id=data.messages?.find(m=>m.To?.some(to=>to.Address===email))?.ID;return Boolean(id)},{timeout:15000}).toBe(true)
  return(await(await fetch(mailbox+'/api/v1/message/'+encodeURIComponent(id))).json()).HTML
 }
 async function open(html){
  const context=await browser.newContext();contexts.push(context)
  await context.route(auth.canonical+'/**',async route=>{const url=new URL(route.request().url());await route.fulfill({response:await route.fetch({url:appUrl+url.pathname+url.search})})})
  await context.route(apiUrl+'/**',async route=>{const request=route.request(),url=request.url().replace(apiUrl+'/auth/v1',auth.endpoint);await route.fulfill({response:await route.fetch({url})})})
  const page=await context.newPage()
  const href=await page.evaluate(html=>{const doc=new DOMParser().parseFromString(html,'text/html');return [...doc.querySelectorAll('a')].find(a=>a.href.includes('token_hash='))?.href},html)
  if(!href)throw Error('Local email missing password action')
  const destination=new URL(href)
  // Mailpit invite uses a loopback portal by sandbox policy; route the same fragment via the fake canonical host.
  await page.goto(auth.canonical+'/'+destination.search+destination.hash)
  await expect.poll(()=>page.url().includes('token_hash')).toBe(false)
  await page.getByRole('button',{name:'Continuar com segurança',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Escolha sua senha',exact:true})).toBeVisible()
  return page
 }
 try{
  const signup=await fetch(auth.endpoint+'/signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:randomUUID()+'@example.invalid',password:randomUUID()})})
  expect(signup.status).toBe(422)
  const rejected=await signup.json();expect(rejected.msg??rejected.message).toMatch(/signups.*not allowed|signup.*disabled/i)
  const email=randomUUID()+'@example.invalid',invitation=await checked(f.owner.client.rpc('hub_create_invite',{w:f.workspace,e:email,r:['commercial']}))
  const config=inviteMailConfig({HUB_AUTH_MAIL_MODE:'mailpit',HUB_AUTH_MAILPIT_URL:mailUrl,SUPABASE_URL:apiUrl,HUB_AUTH_PORTAL_URL:appUrl+'/'})
  const sent=await deliverInvite({caller:f.owner.client,admin:service,inviteId:invitation.id,config})
  expect(sent).toEqual({state:'accepted'})
  const list=await checked(f.admin.auth.admin.listUsers({perPage:1000})),recipient=list.users.find(user=>user.email===email)
  if(!recipient)throw Error('Missing fictitious invite account');users.push(recipient.id)
  expect(await checked(f.admin.from('hub_members').select('workspace_id').eq('user_id',recipient.id))).toHaveLength(0)
  const html=await message(email);expect(html.includes('#3a4a6f')).toBe(true);expect(html.includes('#ff6a13')).toBe(true)
  const page=await open(html),password=randomUUID()+'Aa1!'
  await page.getByLabel('Nova senha',{exact:true}).fill(password);await page.getByLabel('Repita a nova senha',{exact:true}).fill(password)
  await page.getByRole('button',{name:'Definir senha e continuar',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Meus convites',exact:true})).toBeVisible()
  expect(new URL(page.url()).searchParams.get('convite')===invitation.id).toBe(true)
  expect(await checked(f.admin.from('hub_members').select('workspace_id').eq('user_id',recipient.id))).toHaveLength(0)
  await page.getByRole('button',{name:'Aceitar convite',exact:true}).click()
  await expect.poll(async()=> (await checked(f.admin.from('hub_members').select('workspace_id').eq('user_id',recipient.id))).length).toBe(1)
  // Legacy unconfirmed account can already have a password: invitation must confirm it,
  // rather than sending a normal login that Auth will reject as email_not_confirmed.
  const pendingEmail=randomUUID()+'@example.invalid',pending=await checked(f.admin.auth.admin.createUser({email:pendingEmail,password:randomUUID(),email_confirm:false}));users.push(pending.user.id)
  const pendingInvite=await checked(f.owner.client.rpc('hub_create_invite',{w:f.workspace,e:pendingEmail,r:['operations']}))
  expect(await deliverInvite({caller:f.owner.client,admin:service,inviteId:pendingInvite.id,config})).toEqual({state:'accepted'})
  const pendingPage=await open(await message(pendingEmail)),pendingPassword=randomUUID()+'Aa1!'
  await pendingPage.getByLabel('Nova senha',{exact:true}).fill(pendingPassword);await pendingPage.getByLabel('Repita a nova senha',{exact:true}).fill(pendingPassword);await pendingPage.getByRole('button',{name:'Definir senha e continuar',exact:true}).click()
  await expect(pendingPage.getByRole('heading',{name:'Meus convites',exact:true})).toBeVisible()
  expect(Boolean((await checked(f.admin.auth.admin.getUserById(pending.user.id))).user.email_confirmed_at)).toBe(true)
  expect(await checked(f.admin.from('hub_members').select('workspace_id').eq('user_id',pending.user.id))).toHaveLength(0)
  // Recovery goes through real GoTrue SMTP and the versioned template, not generateLink or a mocked provider.
  const recovery=await fetch(auth.endpoint+'/recover',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:f.owner.email})})
  expect(recovery.ok).toBe(true)
  const recoveryPage=await open(await message(f.owner.email)),newPassword=randomUUID()+'Aa1!'
  await recoveryPage.getByLabel('Nova senha',{exact:true}).fill(newPassword);await recoveryPage.getByLabel('Repita a nova senha',{exact:true}).fill(newPassword)
  await recoveryPage.getByRole('button',{name:'Definir senha e continuar',exact:true}).click()
  await expect(recoveryPage.getByRole('heading',{name:'Fila de ações',exact:true})).toBeVisible()
  const member=await checked(f.admin.from('hub_members').select('role,extra_roles,active').eq('workspace_id',f.workspace).eq('user_id',f.owner.id).single())
  expect(member.role).toBe('admin');expect(member.active).toBe(true)
 }finally{for(const context of contexts){await context.unrouteAll({behavior:'wait'});await context.close()}for(const id of users)await f.admin.auth.admin.deleteUser(id);await f.cleanup();await auth.close()}
})
