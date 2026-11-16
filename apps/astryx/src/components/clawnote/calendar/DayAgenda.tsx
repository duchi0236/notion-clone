import {Card} from '@astryxdesign/core/Card';
import {HStack,VStack} from '@astryxdesign/core/Stack';
import {UIButton} from '../ui/controls';

/** Compact date grid + readable day list; shares the original open/create callbacks. */
export function DayAgenda({day,items,onCreate}:{day:Date;items:{id:string;title:string;detail?:string;onOpen:()=>void}[];onCreate:()=>void}){
 return <VStack gap={2} className="cn-day-agenda">
  <HStack gap={2} justify="between" className="cn-day-agenda-heading"><strong>{day.getMonth()+1}月{day.getDate()}日</strong><UIButton onClick={onCreate} aria-label="在所选日期新增">＋ 新增</UIButton></HStack>
  {items.length?items.map(item=><Card key={item.id} padding={0} className="cn-day-agenda-item"><UIButton onClick={item.onOpen} aria-label={`打开：${item.title}`}><VStack gap={0}><strong>{item.title}</strong>{item.detail&&<span>{item.detail}</span>}</VStack></UIButton></Card>):<p>这一天暂无记录</p>}
 </VStack>;
}
