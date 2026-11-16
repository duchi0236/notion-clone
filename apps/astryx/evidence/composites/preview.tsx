import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Theme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral/built';
import {InternationalizationProvider} from '@astryxdesign/core/i18n';
import zhCN from '@astryxdesign/core/locales/zh-CN.generated.js';
import {HStack,VStack} from '@astryxdesign/core/Stack';
import {Dialog} from '@astryxdesign/core/Dialog';
import {TabList,Tab} from '@astryxdesign/core/TabList';
import {UIButton} from '../../src/components/clawnote/ui/controls';
import {MonthView} from '../../src/components/clawnote/calendar/MonthView';
import {TimeGridView} from '../../src/components/clawnote/calendar/TimeGridView';
import {YearView} from '../../src/components/clawnote/calendar/YearView';
import {EventEditor,eventToDraft,type EditorDraft} from '../../src/components/clawnote/calendar/EventEditor';
import type {CalendarEvent,Occurrence} from '../../src/components/clawnote/calendar/types';
import {GanttView} from '../../src/components/clawnote/bitable/GanttView';
import {KanbanView} from '../../src/components/clawnote/bitable/KanbanView';
import {DashboardView} from '../../src/components/clawnote/bitable/DashboardView';
import {CalendarBitableView} from '../../src/components/clawnote/bitable/CalendarBitableView';
import {ProductionSchedule} from '../../src/components/clawnote/production/ProductionSchedule';
import type {Field,Row,View,Table} from '../../src/components/clawnote/bitable/types';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';
import '../../src/app/globals.css';
import '../../src/styles/clawnote-product.css';
import '../../docs/design/ui-tokens.css';
import '../../src/styles/clawnote-astryx.css';
import '../../src/styles/clawnote-modules.css';
import '../../src/styles/clawnote-workbench.css';
const schema:Field[]=[{id:'title',name:'任务',type:'text',primary:true},{id:'status',name:'状态',type:'select',options:[{id:'todo',name:'待开始',color:'gray'},{id:'doing',name:'进行中',color:'blue'},{id:'done',name:'已完成',color:'green'}]},{id:'owner',name:'负责人',type:'text'},{id:'amount',name:'工作量',type:'number'},{id:'start',name:'开始日期',type:'date'},{id:'end',name:'结束日期',type:'date'}];
const initialRows:Row[]=[
 ['需求梳理与优先级','done','陈晨',8,'2026-11-02','2026-11-05'],['文档工作台交互','doing','林青',13,'2026-11-06','2026-11-16'],['日历视图适配','doing','陈晨',5,'2026-11-10','2026-11-18'],['组件一致性检查','todo','周越',8,'2026-11-13','2026-11-20'],['无障碍与键盘验收','todo','林青',3,'2026-11-18','2026-11-23'],['发布与回顾','todo','周越',5,'2026-11-23','2026-11-25'],['待确认需求','','陈晨',2,'','']
].map(([title,status,owner,amount,start,end],i)=>({id:'r'+i,sortIndex:i,data:{title,status,owner,amount,start,end}}));
const initialView={id:'dash',name:'项目统计',type:'dashboard',charts:[{id:'c1',title:'任务总量',kind:'stat',fieldId:null,agg:'count'},{id:'c2',title:'各阶段工作量',kind:'bar',fieldId:'status',valueFieldId:'amount',agg:'sum'},{id:'c3',title:'任务状态分布',kind:'pie',fieldId:'status',agg:'count'},{id:'c4',title:'成员工作量',kind:'line',fieldId:'owner',valueFieldId:'amount',agg:'sum'}]} as View;
const event=(id:string,title:string,day:number,hour:number,duration:number,color:string,allDay=false):CalendarEvent=>({id,title,startsAt:new Date(2026,10,day,hour).toISOString(),endsAt:new Date(2026,10,day,hour+duration).toISOString(),allDay,color});
const initialEvents=[event('e1','需求与交互评审',13,9,1,'blue'),event('e2','组件迁移验收',13,11,2,'green'),event('e3','文档工作台迭代',10,0,72,'purple',true),event('e4','版本发布',20,14,1,'blue'),event('e5','周计划',16,10,1,'orange')];
const names={calendar:'日历',gantt:'甘特图',charts:'统计图表',kanban:'看板',recordCalendar:'记录日历',schedule:'生产排期'};
function Preview(){
 const [view,setView]=useState<keyof typeof names>((new URLSearchParams(location.search).get('view') as keyof typeof names)||'calendar');
 const [rows,setRows]=useState(initialRows),[chartView,setChartView]=useState(initialView),[events,setEvents]=useState(initialEvents);
 const [mode,setMode]=useState('month'),[anchor,setAnchor]=useState(new Date(2026,10,13)),[draft,setDraft]=useState<EditorDraft|null>(null),[opened,setOpened]=useState<string|null>(null),[log,setLog]=useState<unknown[]>([]),[startField,setStartField]=useState('start'),[endField,setEndField]=useState('end');
 const record=(item:unknown)=>setLog(l=>[...l,item]);
 const occs:Occurrence[]=events.map(e=>({key:e.id,event:e,start:new Date(e.startsAt),end:new Date(e.endsAt)}));
 const ctx={tablesById:{},primaryValue:()=>''};
 const table={id:'preview',name:'产品迭代',schema,rows,views:[chartView]} as Table;
 const open=(id:string)=>{setOpened(id);record({open:id})};
 const newEvent=(start:Date,end=new Date(start.getTime()+3600000))=>setDraft({title:'',location:'',description:'',allDay:false,start,end,color:'blue',calendarId:null,repeat:'none',repeatUntil:null,reminderMinutes:null,attendees:''});
 const update=(o:Occurrence,start:Date,end:Date)=>{record({move:o.key,start:start.toISOString(),end:end.toISOString()});setEvents(es=>es.map(e=>e.id===o.event.id?{...e,startsAt:start.toISOString(),endsAt:end.toISOString()}:e))};
 return <main className="claw-product cn-composite-preview" style={{height:'100dvh',display:'flex'}}>
  <VStack gap={1} className="cn-preview-sidebar"><strong>ClawNote</strong><span className="cn-preview-caption">工作视图</span>{Object.entries(names).map(([key,label])=><UIButton key={key} aria-current={view===key?'page':undefined} onClick={()=>{setView(key as keyof typeof names);history.replaceState(null,'','?view='+key)}}>{label}</UIButton>)}<span className="cn-preview-caption" style={{marginTop:'auto'}}>交互预览 · 示例数据<br/>不会写入工作区</span></VStack>
  <VStack gap={0} style={{flex:1,minWidth:0,minHeight:0}}>
   <HStack gap={3} justify="between" vAlign="center" className="cn-preview-topbar"><strong>{names[view]}</strong><span>产品迭代 · Astryx 组合视图</span></HStack>
   {view==='calendar'&&<HStack gap={3} wrap="wrap" vAlign="center" className="cn-preview-toolbar"><strong>{anchor.getFullYear()} 年 {anchor.getMonth()+1} 月</strong><TabList role="tablist" aria-label="日历视图" value={mode} onChange={setMode}>{[['day','日'],['week','周'],['month','月'],['year','年']].map(([value,label])=><Tab key={value} value={value} label={label}/>)}</TabList><UIButton onClick={()=>newEvent(new Date(2026,10,13,9))}>新建事件</UIButton></HStack>}
   <div className="cn-preview-canvas">
    {view==='calendar'&&(mode==='month'?<MonthView anchor={anchor} occurrences={occs} onCreate={newEvent} onOpen={o=>setDraft(eventToDraft(o.event))} onExpandDay={d=>{setAnchor(d);setMode('day')}} onMoveToDay={(o,d)=>{const start=new Date(d);start.setHours(o.start.getHours(),o.start.getMinutes());update(o,start,new Date(start.getTime()+o.end.getTime()-o.start.getTime()))}}/>:mode==='year'?<YearView year={2026} eventDays={new Set(occs.map(o=>new Date(o.start.getFullYear(),o.start.getMonth(),o.start.getDate()).getTime()))} onSelectDay={d=>{setAnchor(d);setMode('day')}} onSelectMonth={m=>{setAnchor(new Date(2026,m,1));setMode('month')}}/>:<TimeGridView days={mode==='day'?[anchor]:Array.from({length:7},(_,i)=>new Date(2026,10,9+i))} occurrences={occs} onCreateRange={newEvent} onOpen={o=>setDraft(eventToDraft(o.event))} onUpdate={update}/>)}
    {view==='gantt'&&<GanttView rows={rows} schema={schema} startFieldId={startField} endFieldId={endField} onSetStartField={setStartField} onSetEndField={setEndField} onOpenRecord={open}/>}
    {view==='kanban'&&<KanbanView fields={schema} schema={schema} rows={rows} groupField={schema[1]} ctx={ctx} onOpenRecord={open} onUpdateCell={()=>{}} onAddRow={status=>{record({add:status});setRows(rs=>[...rs,{id:'r'+Date.now(),sortIndex:rs.length,data:{title:'新记录',status}}])}} onReorder={updates=>{record({reorder:updates});setRows(rs=>rs.map(r=>{const u=updates.find(u=>u.id===r.id);return u?{...r,sortIndex:u.sortIndex,data:{...r.data,...u.data}}:r}))}}/>}
    {view==='charts'&&<DashboardView table={table} view={chartView} rows={rows} ctx={ctx} onPatchView={patch=>{record({charts:patch});setChartView(v=>({...v,...patch}))}}/>}
    {view==='recordCalendar'&&<CalendarBitableView rows={rows} schema={schema} dateFieldId={startField} onSetDateField={setStartField} onOpenRecord={open} onAddRow={data=>{record({addDate:data});setRows(rs=>[...rs,{id:'r'+Date.now(),sortIndex:rs.length,data:{title:'新记录',...data}}])}}/>}
    {view==='schedule'&&<ProductionSchedule rows={rows.map(r=>({...r,data:{...r.data,planned_start:r.data.start,planned_end:r.data.end}}))} statusLabel={{todo:'待开始',doing:'进行中',done:'已完成'}} onOpenStage={open}/>}
   </div>
  </VStack>
  {draft&&<EventEditor draft={draft} calendars={[]} onClose={()=>setDraft(null)} onSave={d=>{const e={id:d.id??'new'+Date.now(),title:d.title,startsAt:d.start.toISOString(),endsAt:d.end.toISOString(),allDay:d.allDay,color:d.color};setEvents(es=>d.id?es.map(o=>o.id===d.id?e:o):[...es,e]);record({saved:e});setDraft(null)}}/>}
  {opened&&<Dialog isOpen onOpenChange={o=>{if(!o)setOpened(null)}} aria-label="记录详情"><h2>{rows.find(r=>r.id===opened)?.data.title as string}</h2><p>记录详情打开回调已触发。</p><UIButton onClick={()=>setOpened(null)}>关闭</UIButton></Dialog>}
  <output id="preview-state" hidden>{JSON.stringify({rows,events,log,chartView,startField,endField,mode})}</output>
 </main>
}
createRoot(document.getElementById('root')!).render(<Theme theme={neutralTheme}><InternationalizationProvider locale="zh-CN" messages={{'zh-CN':zhCN}}><Preview/></InternationalizationProvider></Theme>);
