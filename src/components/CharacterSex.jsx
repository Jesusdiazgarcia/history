import { useState } from 'react';
import AppSelect from './AppSelect';

const choices = ['Femenino','Masculino'];
const options = [
  {value:'',label:'Sin especificar'},
  ...choices.map(value=>({value,label:value})),
  {value:'custom',label:'Personalizado'},
];

export default function CharacterSex({ value = '', onChange, reading }) {
  const [custom,setCustom] = useState(false);
  const personalize = custom || (!!value && !choices.includes(value));
  if (reading) return value ? <p className="text-body-sm break-words">Sexo · {value}</p> : null;
  return <div className="grid gap-xs text-label-sm text-text-secondary print:hidden">
    <span>Sexo (opcional)</span>
    <AppSelect ariaLabel="Sexo del personaje" options={options} value={personalize ? 'custom' : value}
      onChange={next=>{
        setCustom(next==='custom');
        if (next!=='custom') onChange(next);
        else if (!personalize) onChange('');
      }}/>
    {personalize && <input aria-label="Sexo personalizado" placeholder="Escribe tu opción" maxLength={48}
      className="w-full min-w-0 rounded-md border-subtle bg-surface-2 p-sm text-text-primary"
      value={value} onChange={e=>onChange(e.target.value)}/>}
  </div>;
}
