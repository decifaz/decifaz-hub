import{useEffect,useState,type ReactNode}from'react'
import{Moon,Sun}from'lucide-react'
export function AccessFrame({title,description,children}:{title:string;description?:string;children:ReactNode}){
 const[dark,setDark]=useState(()=>{try{return localStorage.getItem('decifaz-theme')==='dark'}catch{return false}})
 useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light';try{localStorage.setItem('decifaz-theme',dark?'dark':'light')}catch{/* preferência em memória */}},[dark])
 return <main className="account-access"><div className="access-shell"><header className="access-brand"><img src={import.meta.env.BASE_URL+'identidade/assinatura-horizontal-escuro-selo.svg'} alt="Decifaz" width={5715} height={1602}/><p>Portal de trabalho da equipe</p><button type="button" className="icon access-theme" aria-label={dark?'Ativar tema claro':'Ativar tema escuro'} onClick={()=>setDark(x=>!x)}>{dark?<Sun size={20}/>:<Moon size={20}/>}</button></header><section className="access-content"><h1 tabIndex={-1}>{title}</h1>{description&&<p className="access-description">{description}</p>}{children}</section><footer className="access-footer">Decifaz Hub · Acesso interno</footer></div></main>
}
