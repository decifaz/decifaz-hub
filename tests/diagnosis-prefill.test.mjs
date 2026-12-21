import assert from 'node:assert/strict'
import {test} from 'node:test'
import {diagnosisSample,parseDiagnosisPrefill} from '../src/diagnosis-prefill.ts'

test('Prévia de diagnóstico preserva campos omitidos e exige fonte',()=>{
 assert.deepEqual(parseDiagnosisPrefill(JSON.stringify({version:1,source:' Reunião fictícia ',summary:' Contexto ',needs:' '})),{
  source:'Reunião fictícia',fields:{summary:'Contexto'},
 })
 assert.equal(parseDiagnosisPrefill(diagnosisSample).source,'Entrevista fictícia da equipe comercial')
 assert.throws(()=>parseDiagnosisPrefill('{"version":1,"summary":"Fonte desconhecida"}'),/Identifique a fonte/)
 assert.throws(()=>parseDiagnosisPrefill('{"version":1,"source":"Ata fictícia","summary":" "}'),/ao menos um campo/)
})

test('Prévia de diagnóstico recusa score, preços e campos livres de persistência',()=>{
 const base={version:1,source:'Ata fictícia',summary:'Texto de exemplo'}
 for(const patch of [{completed:true},{setup:100},{scores:[3,2]},{workspace_id:'outro'}]){
  assert.throws(()=>parseDiagnosisPrefill(JSON.stringify({...base,...patch})),/Somente fonte/)
 }
 assert.throws(()=>parseDiagnosisPrefill(JSON.stringify({...base,needs:['Lista']})),/deve ser um texto/)
})