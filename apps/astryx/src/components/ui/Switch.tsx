"use client";
import { Switch as AstryxSwitch } from '@astryxdesign/core/Switch';
export function Switch({checked,onChange,label,disabled,className}: {
 checked:boolean; onChange:(next:boolean)=>void; label:string; disabled?:boolean; className?:string;
}) {return <AstryxSwitch value={checked} onChange={onChange} label={label} isLabelHidden isDisabled={disabled} className={className} />;}
