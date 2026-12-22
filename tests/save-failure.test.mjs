import test from 'node:test'
import assert from 'node:assert/strict'
import {activitySaveIssue,formalizationDateIssue,formalizationSaveIssue,saveFailureKind,saveFailureMessage} from '../src/save-failure.ts'

test('gravação distingue sessão, acesso, concorrência, validação e conexão sem expor a exceção',()=>{
 for(const [error,kind] of [
  [{code:'PGRST301'},'session'],[{code:'42501'},'permission'],[{code:'40001'},'concurrent'],
  [{code:'23514'},'validation'],[{status:503},'connection'],[new TypeError('Failed to fetch'),'connection'],
  [new Error('Detalhe interno fictício: schema.tabela'),'unexpected'],
 ]){
  assert.equal(saveFailureKind(error),kind)
  assert.doesNotMatch(saveFailureMessage(error,'salvar a atividade'),/schema|tabela|Failed to fetch/)
 }
})

test('atividade aponta o integrante incorreto no escopo que o servidor recusou',()=>{
 assert.equal(activitySaveIssue({code:'22023',message:'Responsável não é integrante ativo deste espaço'}).field,'owner')
 assert.equal(activitySaveIssue({code:'22023',message:'Responsável indisponível'}).field,'next-owner')
 assert.equal(activitySaveIssue({code:'42501',message:'Responsável indisponível'}).field,undefined)
})

test('formalização preserva as regras do banco para vigência e mensagens autorizadas',()=>{
 assert.equal(formalizationDateIssue('2026-12-10','2026-12-09','')?.field,'ends')
 assert.equal(formalizationDateIssue('2026-12-10','2026-12-10','2026-12-09')?.field,'renews')
 assert.equal(formalizationDateIssue('2026-12-10','', '2026-12-10'),undefined)
 assert.equal(formalizationSaveIssue({code:'22023',message:'Escolha a versão atual aprovada pela Administração'}).field,'proposal')
 assert.match(formalizationSaveIssue({statusCode:'403',message:'bucket/contrato-privado'},true).message,/não tem acesso/)
 assert.doesNotMatch(formalizationSaveIssue({statusCode:'403',message:'bucket/contrato-privado'},true).message,/bucket|contrato-privado/)
})


test('recusas de proposta têm orientação segura e específica',()=>{
 for(const [code,kind,fragment] of [['PZ001','permission','permissão comercial'],['PZ003','permission','Administração'],['PZ006','validation','reunião realizada'],['PZ007','concurrent','versão'],['PZ008','validation','data efetiva'],['PZ009','validation','evidência']]){
  assert.equal(saveFailureKind({code}),kind)
  const message=saveFailureMessage({code,message:'DETALHE-INTERNO'},'salvar proposta')
  assert.ok(message.includes(fragment));assert.doesNotMatch(message,/DETALHE-INTERNO/)
 }
})
