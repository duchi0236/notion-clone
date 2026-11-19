import { Button } from '@astryxdesign/core/Button';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { DateInput } from '@astryxdesign/core/DateInput';
import { NumberInput } from '@astryxdesign/core/NumberInput';
import { Selector } from '@astryxdesign/core/Selector';
import { Slider } from '@astryxdesign/core/Slider';
import { Stack } from '@astryxdesign/core/Stack';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput,type TextInputType } from '@astryxdesign/core/TextInput';
import { TimeInput } from '@astryxdesign/core/TimeInput';
import type { ComponentProps } from 'react';
import { Children,forwardRef,isValidElement,useCallback,useState,type ButtonHTMLAttributes,type ChangeEvent,type ForwardedRef,type InputHTMLAttributes,type ReactNode,type SelectHTMLAttributes,type TextareaHTMLAttributes } from 'react';
function textOf(node:ReactNode):string{return Children.toArray(node).map(n=>typeof n==='string'||typeof n==='number'?String(n):isValidElement<{children?:ReactNode}>(n)?textOf(n.props.children):'').join(' ').trim()}
function assignRef<T>(ref:ForwardedRef<T>,node:T|null){if(typeof ref==='function')ref(node);else if(ref)ref.current=node}
type UIButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
 Partial<Pick<ComponentProps<typeof Button>, 'label' | 'icon' | 'endContent' | 'isIconOnly'>>;
/**
 * Native events stay compatible; Astryx owns interaction and accessibility.
 * Prefer label/icon/endContent for actions. Rich legacy content gets an owned
 * Stack: it must not rely on the private Button label wrapper being a flex row.
 */
export const UIButton=forwardRef<HTMLButtonElement,UIButtonProps>(function UIButton({children,disabled,className='',title,label:visibleLabel,icon,endContent,isIconOnly,...props},ref){
 const label=visibleLabel||props['aria-label']||textOf(children)||title||'操作';
 return <Button {...props} ref={ref} label={label} icon={icon} endContent={endContent} isIconOnly={isIconOnly} isDisabled={disabled} variant="ghost" className={'cn-ui-button '+className} tooltip={title}>
  {children == null ? undefined : <Stack as="span" direction="horizontal" className="cn-button-content">{children}</Stack>}
 </Button>;
});
export const UIInput=forwardRef<HTMLInputElement,InputHTMLAttributes<HTMLInputElement> & {isLabelHidden?:boolean}>(function UIInput({onChange,value,defaultValue,disabled,readOnly,className='',style,type='text',name,autoFocus,spellCheck,required,size,autoCapitalize,isLabelHidden=true,...props},ref){
 const inputRef=useCallback((node:HTMLInputElement|null)=>{if(node)node.required=!!required;assignRef(ref,node)},[ref,required]);
 const [local,setLocal]=useState(String(defaultValue??''));const current=String(value??local);const label=props['aria-label']||props.placeholder||props.title||name||'输入';
 if(type==='file'||type==='hidden')return <input {...props} ref={inputRef} type={type} value={type === "hidden" ? current : undefined} name={name} disabled={disabled} className={className} style={style} onChange={onChange}/>;
 if(type==='checkbox')return <CheckboxInput {...props} ref={inputRef} label={label} isLabelHidden={isLabelHidden} value={!!props.checked} isDisabled={disabled} isReadOnly={readOnly} htmlName={name} onChange={(_,e)=>onChange?.(e)} className={'cn-ui-checkbox '+className}/>;
 if(type==='range')return <Slider onChangeEnd={()=>props.onMouseUp?.({} as React.MouseEvent<HTMLInputElement>)} label={label} isLabelHidden={isLabelHidden} value={Number(current)} min={Number(props.min??0)} max={Number(props.max??100)} step={Number(props.step??1)} isDisabled={disabled} onChange={(v:number)=>{setLocal(String(v));onChange?.({target:{value:String(v)},currentTarget:{value:String(v)}} as ChangeEvent<HTMLInputElement>)}}/>;
 const valueChange=(v:string)=>{setLocal(v);onChange?.({target:{value:v},currentTarget:{value:v}} as ChangeEvent<HTMLInputElement>)};
 const status=props["aria-invalid"] === true || props["aria-invalid"] === "true" ? {type:"error" as const} : undefined;
 if(type==='date')return <DateInput {...props} ref={inputRef} label={label} isLabelHidden={isLabelHidden} value={(current || undefined) as ComponentProps<typeof DateInput>['value']} onChange={v=>valueChange(v??'')}
   min={props.min as ComponentProps<typeof DateInput>['min']} max={props.max as ComponentProps<typeof DateInput>['max']} isRequired={required} isDisabled={disabled} status={status} hasClear={!required} presentation="adaptive-native"
   containerClassName="cn-ui-date-field" controlClassName={'cn-ui-date '+className} controlStyle={style}/>;
 if(type==='time')return <TimeInput {...props} ref={inputRef} label={label} isLabelHidden={isLabelHidden} value={(current || undefined) as ComponentProps<typeof TimeInput>['value']} onChange={v=>valueChange(v??'')}
   min={props.min as ComponentProps<typeof TimeInput>['min']} max={props.max as ComponentProps<typeof TimeInput>['max']} isRequired={required} isDisabled={disabled} status={status} hasClear={!required} hourFormat="24h" increment={1} hasAutoFocus={autoFocus}
   containerClassName="cn-ui-time-field" controlClassName={'cn-ui-time '+className} controlStyle={style}/>;
 if(type==='number')return <NumberInput {...props} ref={inputRef} label={label} isLabelHidden={isLabelHidden} value={current === '' ? null : Number(current)} onChange={v=>valueChange(v == null ? '' : String(v))} hasClear
   min={props.min == null ? undefined : Number(props.min)} max={props.max == null ? undefined : Number(props.max)} step={props.step === 'any' || props.step == null ? undefined : Number(props.step)}
   isDisabled={disabled} isReadOnly={readOnly} isRequired={required} htmlName={name} hasAutoFocus={autoFocus} status={status}
   containerClassName="cn-ui-number-field" controlClassName={'cn-ui-number '+className} controlStyle={style}/>;
 return <TextInput {...props} status={props["aria-invalid"] === true || props["aria-invalid"] === "true" ? {type:"error"} : undefined} ref={inputRef} label={label} isLabelHidden={isLabelHidden} type={type as TextInputType} value={current} isDisabled={disabled} isReadOnly={readOnly} isRequired={required} htmlName={name} hasAutoFocus={autoFocus} hasSpellCheck={typeof spellCheck==='boolean'?spellCheck:undefined} containerClassName="cn-ui-input-field" controlClassName={'cn-ui-input '+className} controlStyle={style} onChange={(v,e)=>{setLocal(v);onChange?.(e)}}/>;
});
export const UITextarea=forwardRef<HTMLTextAreaElement,TextareaHTMLAttributes<HTMLTextAreaElement> & {isLabelHidden?:boolean}>(function UITextarea({onChange,value,defaultValue,disabled,readOnly,className='',style,name,autoFocus,spellCheck,required,children,autoCapitalize,isLabelHidden=true,...props},ref){
 const inputRef=useCallback((node:HTMLTextAreaElement|null)=>{if(node)node.required=!!required;assignRef(ref,node)},[ref,required]);
 const [local,setLocal]=useState(String(defaultValue??''));
 return <TextArea {...props} ref={inputRef} label={props['aria-label']||props.placeholder||name||'内容'} isLabelHidden={isLabelHidden} value={String(value??local)} isDisabled={disabled} isReadOnly={readOnly} isRequired={required} htmlName={name} hasAutoFocus={autoFocus} hasSpellCheck={typeof spellCheck==='boolean'?spellCheck:undefined} containerClassName={'cn-ui-textarea-field '+(className.includes('cn-document-title')?'cn-title-field':'')} controlClassName={'cn-ui-textarea '+className} controlStyle={style} onChange={(v,e)=>{setLocal(v);onChange?.(e)}}/>;
});
export function UISelect({children,value,defaultValue,onChange,disabled,className='',name,id,isLabelHidden=true,...props}:SelectHTMLAttributes<HTMLSelectElement> & {isLabelHidden?:boolean}){
 const [local,setLocal]=useState(String(defaultValue??''));
 const options=Children.toArray(children).filter(isValidElement).map(n=>{const p=n.props as {value?:string;children?:ReactNode;disabled?:boolean};return {value:String(p.value??textOf(p.children)),label:textOf(p.children),disabled:p.disabled}});
 return <Selector id={id} label={props['aria-label']||name||'选择'} isLabelHidden={isLabelHidden} options={options} value={String(value??local)} htmlName={name} isDisabled={disabled} isRequired={props.required} containerStyle={props.style} containerClassName="cn-ui-select-field" controlClassName={'cn-ui-select '+className} onChange={v=>{setLocal(v);onChange?.({target:{value:v},currentTarget:{value:v}} as ChangeEvent<HTMLSelectElement>)}}/>;
}
