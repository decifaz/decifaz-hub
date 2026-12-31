import {apiUrl,appUrl,mailUrl} from './helpers/stack.mjs'
import{test,expect}from'@playwright/test'
import{spawn}from'node:child_process'
import{randomUUID}from'node:crypto'
import{operationalFixture,checked}from'./helpers/operational-fixture.mjs'

test('Edge real de convite: sessão, origem, administrador, Mailpit e intervalo de reenvio',async()=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Somente Edge, Auth, banco e Mailpit locais')
 test.setTimeout(60000)
 if(process.env.VITE_SUPABASE_URL!==apiUrl)throw Error('Local only')
 const f=await operationalFixture(),origin=appUrl,email=randomUUID()+'@example.invalid'
 const env={...process.env,SUPABASE_URL:process.env.VITE_SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY:process.env.HUB_TEST_ADMIN_KEY,HUB_AUTH_MAIL_MODE:'mailpit',HUB_AUTH_PORTAL_URL:origin+'/',HUB_AUTH_MAIL_FROM:'acesso@example.invalid',HUB_AUTH_MAILPIT_URL:mailUrl}
 const child=spawn('npx',['--yes','deno','run','--no-lock','--allow-env','--allow-net','--allow-read','e2e/helpers/auth-edge-local.mjs'],{env,shell:process.platform==='win32',stdio:['pipe','pipe','pipe']})
 let port,buffer='';child.stdout.on('data',chunk=>{buffer+=chunk;for(const line of buffer.split('\n'))try{const data=JSON.parse(line);if(Number.isInteger(data.authEdgeLocalPort))port=data.authEdgeLocalPort}catch{}})
 child.stderr.on('data',()=>{}) // No raw runtime/provider errors or environment values in artifacts.
 let recipient
 try{
  await expect.poll(()=>Boolean(port),{timeout:20000}).toBe(true)
  const invite=await checked(f.owner.client.rpc('hub_create_invite',{w:f.workspace,e:email,r:['operations']}))
  const request=(token,body={invite_id:invite.id},from=origin)=>fetch('http://127.0.0.1:'+port,{method:'POST',headers:{Origin:from,apikey:process.env.VITE_SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)})
  expect((await request()).status).toBe(401)
  expect((await request(f.owner.session.access_token,{invite_id:invite.id},'https://foreign.example.invalid')).status).toBe(403)
  expect((await request(f.restricted.session.access_token)).status).toBe(403)
  expect((await request(f.owner.session.access_token,{invite_id:invite.id,email})).status).toBe(400)
  const accepted=await request(f.owner.session.access_token);expect(accepted.status).toBe(200);expect(await accepted.json()).toEqual({state:'accepted'})
  expect((await request(f.owner.session.access_token)).status).toBe(429)
  const accounts=await checked(f.admin.auth.admin.listUsers({perPage:1000}));recipient=accounts.users.find(user=>user.email===email)?.id
  expect(Boolean(recipient)).toBe(true)
  expect(await checked(f.admin.from('hub_members').select('workspace_id').eq('user_id',recipient))).toHaveLength(0)
  await checked(f.owner.client.rpc('hub_revoke_invite',{i:invite.id}));expect((await request(f.owner.session.access_token)).status).toBe(403)
 }finally{child.stdin.end();await Promise.race([new Promise(resolve=>child.once('exit',resolve)),new Promise(resolve=>setTimeout(resolve,2000))]);if(child.exitCode===null)child.kill();if(recipient)await f.admin.auth.admin.deleteUser(recipient);await f.cleanup()}
})
