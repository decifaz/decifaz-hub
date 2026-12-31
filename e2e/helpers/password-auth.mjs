import {authPort,apiUrl,authUrl,containerName} from './stack.mjs'
import {spawnSync} from 'node:child_process'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {randomUUID,createHmac} from 'node:crypto'

// A second GoTrue against the disposable local DB: no restart/reset of another preview.
// Template requests and SMTP stay local. Docker receives secrets by inherited env name.
export async function passwordAuth(){
 if(process.env.VITE_SUPABASE_URL!==apiUrl)throw Error('Local Auth only')
 const docker=(args,options={})=>spawnSync('docker',args,{encoding:'utf8',...options})
 const inspected=docker(['inspect',containerName('auth')])
 if(inspected.status!==0)throw Error('Local Auth unavailable')
 const source=JSON.parse(inspected.stdout)[0],name='hub-password-'+randomUUID()
 const templates=new Map(await Promise.all(['invite','recovery','email_change','magic_link'].map(async type=>['/'+type+'.html',await readFile(new URL('../../supabase/templates/'+type+'.html',import.meta.url),'utf8')])))
 const server=createServer((request,response)=>{const html=templates.get(request.url);response.writeHead(html?200:404,{'Content-Type':'text/html; charset=utf-8'});response.end(html??'')})
 await new Promise(resolve=>server.listen(0,'0.0.0.0',resolve))
 const port=server.address().port,canonical='https://hub.example.invalid',endpoint=authUrl
 const env=Object.fromEntries(source.Config.Env.filter(line=>/^(GOTRUE_|API_EXTERNAL_URL=)/.test(line)).map(line=>{const i=line.indexOf('=');return[line.slice(0,i),line.slice(i+1)]}))
 Object.assign(env,{GOTRUE_SITE_URL:canonical+'/',GOTRUE_URI_ALLOW_LIST:canonical+'/**',API_EXTERNAL_URL:endpoint,GOTRUE_DISABLE_SIGNUP:'true',GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',GOTRUE_MAILER_AUTOCONFIRM:'false',GOTRUE_PASSWORD_MIN_LENGTH:'12',GOTRUE_SMTP_MAX_FREQUENCY:'1s'})
 for(const type of ['INVITE','RECOVERY','EMAIL_CHANGE','MAGIC_LINK'])env['GOTRUE_MAILER_TEMPLATES_'+type]='http://host.docker.internal:'+port+'/'+type.toLowerCase()+'.html'
 const args=['run','--detach','--name',name,'--network',containerName('network'),'--add-host','host.docker.internal:host-gateway','-p','127.0.0.1:'+authPort+':9999']
 for(const key of Object.keys(env))args.push('--env',key)
 args.push(source.Config.Image)
 const result=docker(args,{env:{...process.env,...env}})
 const close=async()=>{docker(['rm','--force',name]);await new Promise(resolve=>server.close(resolve))}
 if(result.status!==0){await close();throw Error('Isolated password Auth failed to start; inspect container state without dumping env')}
 let ready=false
 for(let attempt=0;attempt<40;attempt++){try{ready=(await fetch(endpoint+'/health')).ok}catch{}if(ready)break;await new Promise(resolve=>setTimeout(resolve,250))}
 if(!ready){await close();throw Error('Isolated password Auth health timeout')}
 const head=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),body=Buffer.from(JSON.stringify({role:'service_role',iss:'supabase',exp:Math.floor(Date.now()/1000)+600})).toString('base64url')
 const adminToken=head+'.'+body+'.'+createHmac('sha256',env.GOTRUE_JWT_SECRET).update(head+'.'+body).digest('base64url')
 return{endpoint,canonical,close,adminToken}
}
