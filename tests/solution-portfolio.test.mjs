import {test} from 'node:test'
import assert from 'node:assert/strict'
import {missingPortfolioSuggestions} from '../src/solution-portfolio.ts'

test('sugestões de catálogo omitem nomes e equivalências de soluções existentes',()=>{
 const names=missingPortfolioSuggestions([
  {name:'  SITE institucional  ',active:true},
  {name:'Sistemas sob medida',active:false},
  {name:'Businéss   Intelligence',active:true},
  {name:'Segurança',active:false},
 ]).map(item=>item.name)
 for(const name of ['Site institucional','Sistema sob medida','Business Intelligence','Segurança digital']){
  assert.ok(!names.includes(name),name)
 }
 for(const name of ['CRM','Chatbot com IA','Agenda para estética e beleza'])assert.ok(names.includes(name),name)
})