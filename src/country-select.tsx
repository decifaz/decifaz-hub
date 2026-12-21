import {addressCountries,countryName} from './address-lookup'
import {SearchSelect} from './search-select'

const options=addressCountries.map(code=>({id:code,label:countryName(code),search:code}))

export function CountrySelect({label='País',value,on}:{label?:string;value:string;on:(code:string)=>void}){
 return <SearchSelect label={label} options={options} value={value} on={on} required clearable={false}
  empty="Pesquise por país ou código" inputProps={{autoComplete:'country'}}/>
}
