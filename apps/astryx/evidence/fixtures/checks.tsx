// Isolated UI verification: callbacks modify in-memory fixtures only, never backend data.
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Theme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral/built';
import {InternationalizationProvider} from '@astryxdesign/core/i18n';
import zhCN from '@astryxdesign/core/locales/zh-CN.generated.js';
import {GridView} from '../../src/components/clawnote/bitable/GridView';
import {EventEditor,type EditorDraft} from '../../src/components/clawnote/calendar/EventEditor';
import {UIButton} from '../../src/components/clawnote/ui/controls';
import type {Field,Row} from '../../src/components/clawnote/bitable/types';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';
import '../../src/app/globals.css';
import '../../src/styles/clawnote-product.css';
import '../../docs/design/ui-tokens.css';
import '../../src/styles/clawnote-astryx.css';
import '../../src/styles/clawnote-modules.css';
import '../../src/styles/clawnote-workbench.css';
const initial:Field[]=[{id:'title',name:'标题',type:'text',primary:true,width:240},{id:'number',name:'数量',type:'number',width:120},{id:'state',name:'状态',type:'select',width:160,options:[{id:'todo',name:'待办',color:'gray'},{id:'done',name:'完成',color:'green'}]},{id:'tags',name:'标签',type:'multiSelect',width:180,options:[{id:'a',name:'设计',color:'blue'},{id:'b',name:'研发',color:'green'}]},{id:'date',name:'日期',type:'date',width:180}];
const draft:EditorDraft={title:'隔离事件',location:'',description:'',allDay:false,start:new Date(2026,10,13,9),end:new Date(2026,10,13,10),color:'blue',calendarId:null,repeat:'none',repeatUntil:null,reminderMinutes:null,attendees:''};
function Checks(){
 const [fields,setFields]=useState(initial),[rows,setRows]=useState<Row[]>([{id:'r1',sortIndex:0,data:{title:'甲记录',number:2,state:'todo',tags:['a'],date:'2026-11-13'}},{id:'r2',sortIndex:1,data:{title:'乙记录',number:3,state:'todo',tags:[],date:'2026-11-14'}}]);
 const [editing,setEditing]=useState(false),[saved,setSaved]=useState(''),[aggs,setAggs]=useState({}),[group,setGroup]=useState(false);
 return <main className="claw-product" style={{height:'100vh',padding:24,display:'block'}}>
  <div className="flex gap-3 mb-4"><UIButton onClick={()=>setEditing(true)}>测试事件</UIButton><UIButton onClick={()=>setGroup(!group)}>切换分组</UIButton></div>
  <output id="state" style={{display:'block'}}>{JSON.stringify({rows,fields,aggs,saved})}</output>
  <div style={{height:400}}><GridView fields={fields} rows={rows} schema={fields} ctx={{tablesById:{},primaryValue:()=>''}} groupField={group ? fields[2] : null} aggregations={aggs}
   onUpdateCell={(id,key,value)=>setRows(rows=>rows.map(row=>row.id===id?{...row,data:{...row.data,[key]:value}}:row))}
   onResizeField={(id,width)=>setFields(fields=>fields.map(f=>f.id===id?{...f,width}:f))} onSetAgg={(id,agg)=>setAggs(a=>({...a,[id]:agg}))}
   onAddRow={()=>{}} onOpenRecord={()=>{}} onAddField={()=>{}} onEditField={()=>{}} onPickLink={()=>{}}/></div>
  {editing&&<EventEditor draft={draft} calendars={[]} onClose={()=>setEditing(false)} onSave={async d=>{setSaved(JSON.stringify(d));setEditing(false)}}/>}
 </main>
}
createRoot(document.getElementById('root')!).render(<Theme theme={neutralTheme}><InternationalizationProvider locale="zh-CN" messages={{'zh-CN':zhCN}}><Checks/></InternationalizationProvider></Theme>);
