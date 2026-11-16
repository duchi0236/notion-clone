"use client";
import { cn } from '@/lib/utils';
import { Selector } from '@astryxdesign/core/Selector';
import type { ReactNode } from 'react';
export type SelectOption = {
  value: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  disabled?: boolean;
};

export function Select({value,options,onChange,placeholder="请选择",className,triggerClassName,disabled=false,ariaLabel,name}: {
 value:string; options:SelectOption[]; onChange:(value:string)=>void; placeholder?:string;
 className?:string; triggerClassName?:string; menuClassName?:string; align?:"left"|"right";
 disabled?:boolean; ariaLabel?:string; name?:string;
}) {
 return <Selector label={ariaLabel || placeholder} isLabelHidden value={value} options={options}
  onChange={onChange} placeholder={placeholder} isDisabled={disabled} htmlName={name}
  containerClassName={cn('cn-ui-select-field',className)} controlClassName={cn('cn-ui-select',triggerClassName)} width="100%" />;
}
