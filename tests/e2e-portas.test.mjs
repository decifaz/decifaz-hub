import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'

// Porta ou nome de contêiner fixo faz uma pilha escrever na caixa (ou no banco) de outra.
const files=execFileSync('git',['ls-files','e2e','scripts','supabase/tests','playwright.config.mjs','playwright.transition.config.mjs'],{encoding:'utf8'}).split('\n').filter(f=>f.endsWith('.mjs')&&f!=='e2e/helpers/stack.mjs')

test('testes e scripts locais não fixam porta nem contêiner da pilha',()=>{
 const fixed=files.filter(f=>/\b5432\d\b|127\.0\.0\.1:4181\b|supabase_[a-z_]+_decifaz-hub-e2e/.test(readFileSync(f,'utf8')))
 assert.deepEqual(fixed,[])
})

test('quem monta e-mail nos testes informa o capturador da própria pilha',()=>{
 for(const file of files)for(const [call] of readFileSync(file,'utf8').matchAll(/(inviteMailConfig|workerConfig)\(\{[^}]*\}/g))
  assert.match(call,/HUB_(AUTH|NOTICE)_MAILPIT_URL:/,file)
})

test('outra pilha move todas as portas juntas, e configuração pela metade é recusada',()=>{
 const run=env=>spawnSync('node',['--input-type=module','-e',"console.log(JSON.stringify(await import('./e2e/helpers/stack.mjs'),(k,v)=>typeof v==='function'?undefined:v))"],{encoding:'utf8',env:{...process.env,HUB_E2E_PROJECT_ID:'',HUB_E2E_PORT_BASE:'',HUB_E2E_APP_PORT:'',...env}})
 assert.equal(JSON.parse(run({}).stdout).mailUrl,'http://127.0.0.1:54324')
 const other=JSON.parse(run({HUB_E2E_PROJECT_ID:'outra',HUB_E2E_PORT_BASE:'52120'}).stdout)
 assert.deepEqual([other.apiUrl,other.mailUrl,other.authUrl],['http://127.0.0.1:52121','http://127.0.0.1:52124','http://127.0.0.1:52129'])
 assert.notEqual(run({HUB_E2E_PORT_BASE:'52120'}).status,0)
 assert.notEqual(run({HUB_E2E_PROJECT_ID:'outra'}).status,0)
})
