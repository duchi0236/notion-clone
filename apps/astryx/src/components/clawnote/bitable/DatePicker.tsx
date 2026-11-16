"use client";
import { UIButton } from '@/components/clawnote/ui/controls';
import { Calendar } from '@astryxdesign/core/Calendar';
import { Popover } from '@astryxdesign/core/Popover';
import { CalendarDays } from 'lucide-react';
import type { ComponentProps } from 'react';
import { useEffect,useState } from 'react';
export function DatePicker({value,onChange,autoFocus,compact}:{value:string;onChange:(value:string)=>void;autoFocus?:boolean;compact?:boolean}) {
 const [open,setOpen]=useState(false);
 useEffect(()=>{if(autoFocus)setOpen(true)},[autoFocus]);
 const choose=(next:string)=>{onChange(next);setOpen(false)};
 const d=new Date();const today=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 return <Popover label="选择日期" isOpen={open} onOpenChange={setOpen} padding={3} width={296} content={<>
  <Calendar value={value ? value.slice(0,10) as Extract<ComponentProps<typeof Calendar>,{mode?:"single"}>["value"] : null} onChange={choose}/>
  <div className="flex items-center justify-between border-t border-slate-100 pt-2"><UIButton onClick={()=>choose('')}>清除</UIButton><UIButton onClick={()=>choose(today)}>今天</UIButton></div>
 </>}>
  {props=><UIButton {...props} className={`w-full gap-1.5 text-left ${compact?'':'px-0'}`}><CalendarDays size={14}/>{value?value.slice(0,10):'选择日期'}</UIButton>}
 </Popover>;
}
