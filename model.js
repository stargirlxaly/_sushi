// Nine two-chair dining tables and five individual counter stools.
// Seating runs are ordered left to right, following the provided floor plan.
const dining=(id,x,y)=>({id,floor:'main',kind:'dining',seats:2,x,y,w:10.7,h:22,chairs:[[50,-11],[50,111]]});
const bar=(id,x)=>({id,floor:'main',kind:'bar',seats:1,x,y:86.2,w:12.3,h:8.7,chairs:[[50,132]]});
export const TABLES=[
 dining('TAKO',10,13),dining('UNI',23.3,13),dining('FUGU',42,13),dining('IKA',58.3,13),
 dining('IKURA',10,49),dining('TAI',26.1,49),dining('EBI',42,49),dining('MAGURO',58.3,49),dining('KATSUO',74.1,49),
 bar('BAR 1',9.2),bar('BAR 2',25.3),bar('BAR 3',41.2),bar('BAR 4',57.5),bar('BAR 5',73.3)
];
export const ROWS=[['TAKO','UNI','FUGU','IKA'],['IKURA','TAI','EBI','MAGURO','KATSUO'],['BAR 1','BAR 2','BAR 3','BAR 4','BAR 5']];
export const EDGES=ROWS.flatMap(row=>row.slice(0,-1).map((id,i)=>[id,row[i+1]]));
export const MENU=[
 {key:'mori',title:'Mori',items:[
  'KJ Mori Sakura · 3 persons','KJ Mori Sakura · 4 persons',
  'Grilled Mori Kiku · 3 persons','Grilled Mori Kiku · 4 persons',
  'Mix Mori Ume · 4 persons','Mayo Mori Matsu · 4 persons','Deluxe Mori Sushi Plate'
 ]},
 {key:'plates',title:'Sushi plates',items:['KJ Sushi Plate','Grilled Sushi Plate','Salmon Sushi Plate','Mayo Sushi Plate']},
 {key:'special',title:'Special',items:['Wagyu','Bluefin Fatty Tuna','Uni','Oysters','Jumbo Ebi']}
];
export const ITEMS=MENU.flatMap(g=>g.items);
export const table=id=>TABLES.find(t=>t.id===id);
export const seats=ids=>ids.reduce((sum,id)=>sum+(table(id)?.seats||0),0);
export const CAPACITY=seats(TABLES.map(t=>t.id));
export const connected=ids=>{
 if(!ids.length||new Set(ids).size!==ids.length)return false;
 return ROWS.some(row=>{
   if(!ids.every(id=>row.includes(id)))return false;
   const indexes=ids.map(id=>row.indexOf(id));
   return Math.max(...indexes)-Math.min(...indexes)+1===ids.length;
 });
};
const serviceZone='Europe/Budapest';
const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:serviceZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function localParts(d){return Object.fromEntries(fmt.formatToParts(d).map(x=>[x.type,x.value]))}
export function dateKey(d=new Date()){const p=localParts(d);return p.year+'-'+p.month+'-'+p.day}
export function nowTime(d=new Date()){const p=localParts(d);return p.hour+':'+p.minute}
export function timestamp(date,time){if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time))return NaN;const naive=Date.parse(date+'T'+time+':00Z');if(!Number.isFinite(naive))return NaN;let guess=naive;for(let i=0;i<3;i++){const p=localParts(new Date(guess));const at=Date.parse(p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute+':'+p.second+'Z');const delta=naive-at;if(!delta)break;guess+=delta;}const d=new Date(guess);return dateKey(d)===date&&nowTime(d)===time?guess:NaN}

export function endTime(date,time,duration){return nowTime(new Date(timestamp(date,time)+duration*60000))}
export function overlap(b,date,time,duration,ignoreId,now=Date.now()){
 if(b.id===ignoreId||['completed','cancelled'].includes(b.status))return false;
 const start=timestamp(b.date,b.time),end=start+b.duration*60000, req=timestamp(date,time),reqEnd=req+duration*60000;
 // A seated visit that has run over its planned end needs staff to complete it.
 const effectiveEnd=b.status==='seated'&&end<=now?Infinity:end;
 return start<reqEnd&&effectiveEnd>req;
}
export function blockers(records,id,date,time,duration,ignoreId,now){return records.filter(b=>b.tables.includes(id)&&overlap(b,date,time,duration,ignoreId,now))}
export function suggestions(records,date,time,duration,guests,ignoreId,now){
 if(!date||!time||!(duration>0)||!(guests>0)||!Number.isFinite(timestamp(date,time)))return [];
 const free=new Set(TABLES.filter(t=>!blockers(records,t.id,date,time,duration,ignoreId,now).length).map(t=>t.id));
 const valid=[];
 // Only contiguous runs of free seats are allowed; never cross aisles or mix bar and dining.
 for(const row of ROWS){
  for(let start=0;start<row.length;start++){
   const group=[];
   for(let end=start;end<row.length;end++){
    if(!free.has(row[end]))break;
    group.push(row[end]);
    if(seats(group)>=guests){
     if(group.length===1||seats(group.slice(1))<guests)valid.push([...group]);
     break;
    }
   }
  }
 }
 // Dining tables first, then adjacent bar stools.
 return valid.sort((a,b)=>Number(table(a[0]).kind==='bar')-Number(table(b[0]).kind==='bar')||a.length-b.length||seats(a)-seats(b));
}
export const totalOrder=b=>ITEMS.reduce((n,item)=>n+(b.orders?.[item]||0),0);
export const activeDay=(records,date)=>records.filter(b=>b.date===date&&b.status!=='cancelled');
export function report(records,date){
 const bookings=activeDay(records,date), served=bookings.filter(b=>['seated','completed'].includes(b.status)), guests=served.reduce((n,b)=>n+b.guests,0);
 const demographic={Asian:0,European:0,Other:0,'Not recorded':0};
 const items=Object.fromEntries(ITEMS.map(item=>[item,0]));
 const hourly=Array(24).fill(0);
 let walk=0,reserve=0;
 for(const b of served){
  const counts=b.demographics||{};
  for(const key of ['Asian','European','Other'])demographic[key]+=Number(counts[key]||0);
  demographic['Not recorded']+=Math.max(0,b.guests-['Asian','European','Other'].reduce((n,k)=>n+Number(counts[k]||0),0));
  hourly[Number((b.actualTime||b.time).split(':')[0])]+=b.guests;
  if(b.type==='walk-in')walk+=b.guests;else reserve+=b.guests;
 }
 for(const b of bookings)for(const item of ITEMS)items[item]+=b.orders?.[item]||0;
 return {bookings:bookings.length,served:served.length,guests,walk,reserve,demographic,items,hourly,orders:Object.values(items).reduce((a,b)=>a+b,0),bookingMix:{'Walk-in':bookings.filter(b=>b.type==='walk-in').length,Reservation:bookings.filter(b=>b.type==='reservation').length}};
}
export const fail=(message,status=400)=>{const e=new Error(message);e.status=status;throw e};
export const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(timestamp(d,'12:00'));
export const safeString=(v,max=100)=>typeof v==='string'?v.trim().slice(0,max):'';
export const safeId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
export const clone=x=>JSON.parse(JSON.stringify(x));
export function nextWalk(db,date){return Math.max(db.counters[date]||0,...db.records.filter(b=>b.date===date&&b.type==='walk-in').map(b=>b.walkNumber||0),0)+1}
function normalizeBooking(raw,old,staff,importing=false){
 const date=raw.date,time=raw.time,duration=Number(raw.duration),guests=Number(raw.guests),type=raw.type;
 if(!validDate(date)||!Number.isFinite(timestamp(date,time))||!Number.isInteger(duration)||duration<15||duration>720||!Number.isInteger(guests)||guests<1||guests>CAPACITY)fail('Check arrival time, guests and duration (15–720 minutes).');
 if(!['walk-in','reservation'].includes(type)||old&&old.type!==type)fail('Invalid booking type.');
 if(!Array.isArray(raw.tables)||!raw.tables.length||new Set(raw.tables).size!==raw.tables.length||raw.tables.some(id=>!table(id))||!connected(raw.tables)||seats(raw.tables)<guests)fail('Choose connected tables with enough seats.');
 const tables=TABLES.filter(t=>raw.tables.includes(t.id)).map(t=>t.id);
 const demographics=Object.fromEntries(['Asian','European','Other'].map(k=>[k,Number(raw.demographics?.[k]||0)]));
 if(Object.values(demographics).some(v=>!Number.isInteger(v)||v<0)||Object.values(demographics).reduce((a,b)=>a+b,0)>guests)fail('Guest background counts cannot exceed total guests.');
 const name=safeString(raw.name,80);
 if(type==='reservation'&&!name)fail('Enter the customer name.');
 const orders=old?.orders||{};
 if(importing){for(const item of ITEMS){const n=Number(raw.orders?.[item]||0);if(!Number.isInteger(n)||n<0||n>10000)fail('Invalid order count in backup.');if(n)orders[item]=n}}
 return {id:old?.id||raw.id,date,time,duration,guests,tables,name,type,walkNumber:old?.walkNumber||null,notes:safeString(raw.notes,1000),contact:safeString(raw.contact,120),demographics,status:old?.status||(importing&&['booked','seated','completed','cancelled'].includes(raw.status)?raw.status:type==='walk-in'?'seated':'booked'),actualTime:old?.actualTime||(importing&&/^\d{2}:\d{2}$/.test(raw.actualTime||'')?raw.actualTime:type==='walk-in'?time:null),orders,createdBy:old?.createdBy||safeString(importing?raw.createdBy:staff,70)||staff,rev:(old?.rev||0)+1};
}
function assertFree(db,b,now){if(['completed','cancelled'].includes(b.status))return;if(b.tables.some(i=>blockers(db.records,i,b.date,b.time,b.duration,b.id,now).length))fail('One of these tables is already reserved. Choose a new seating option.',409)}
export function applyOperation(db,p,staff,now=Date.now(),deleted=new Set()){
 const id=p.bookingId||p.booking?.id;
 const old=id?db.records.find(b=>b.id===id):null;
 const result={message:'Saved'};
 const requireOld=()=>{if(!old)fail('This booking no longer exists.',409);return old};
 const guard=()=>{requireOld();if(old.rev!==p.expectedRev)fail('This booking was changed in another tab. Reopen it and try again.',409)};
 switch(p.action){
 case 'create':{
  if(!safeId(id)||old||deleted.has(id))fail('Booking ID already exists.',409);
  const b=normalizeBooking(p.booking,null,staff);
  assertFree(db,b,now);
  if(b.type==='walk-in'){b.walkNumber=nextWalk(db,b.date);b.name='Walk-in #'+b.walkNumber;db.counters[b.date]=b.walkNumber;}
  db.records.push(b);result.bookingId=b.id;result.message=b.name+' saved';break
 }
 case 'edit':{
  guard();if(['completed','cancelled'].includes(old.status))fail('This visit is already closed.',409);
  if(p.booking.date!==old.date)fail('Edit the booking on its service date.');
  const b=normalizeBooking(p.booking,old,staff);if(b.type==='walk-in')b.name=old.name;assertFree(db,b,now);
  db.records[db.records.indexOf(old)]=b;result.bookingId=b.id;result.message='Booking updated';break
 }
 case 'status':{
  guard();const b=old,target=p.status;
  if(target==='seated'&&b.status==='booked'){
   if(b.date!==dateKey(new Date(now)))fail('Seat a reservation on its service date.');
   const arrival=nowTime(new Date(now));const changed={...b,time:arrival,actualTime:arrival};assertFree(db,changed,now);Object.assign(b,changed);
  }else if(target==='completed'&&b.status==='seated'){b.completedAt=new Date(now).toISOString()}
  else if(target==='cancelled'&&['booked','seated'].includes(b.status)){}else fail('This visit has already changed status.',409);
  b.status=target;b.rev++;result.message=b.name+' · '+target;break
 }
 case 'delete':guard();db.records=db.records.filter(b=>b.id!==id);result.deletedId=id;result.message='Booking deleted';break;
 case 'order':{
  const b=requireOld();if(b.status==='cancelled'||!ITEMS.includes(p.item)||![1,-1].includes(p.delta))fail('Invalid order change.',409);
  b.orders??={};const value=Math.max(0,(b.orders[p.item]||0)+p.delta);if(value>10000)fail('Order limit reached.');
  b.orders[p.item]=value;result.message='Order saved';break;
 }
 case 'report':{
  if(!validDate(p.date))fail('Invalid service date.');
  db.reports[p.date]={savedAt:new Date(now).toISOString(),data:report(db.records,p.date)};result.message='Daily report saved';break;
 }
 case 'import':{
  if(!Array.isArray(p.records)||p.records.length>25)fail('Import up to 25 bookings at a time.');
  let imported=0,skipped=0,duplicates=0;
  for(const raw of p.records){
   if(!safeId(raw?.id)){skipped++;continue}
   if(db.records.some(x=>x.id===raw.id)||deleted.has(raw.id)){duplicates++;continue}
   try{const b=normalizeBooking(raw,null,staff,true);assertFree(db,b,now);
    if(b.type==='walk-in'){let n=Number(raw.walkNumber)||0;if(!Number.isInteger(n)||n<1||db.records.some(x=>x.type==='walk-in'&&x.date===b.date&&x.walkNumber===n))n=nextWalk(db,b.date);b.walkNumber=n;b.name='Walk-in #'+n;db.counters[b.date]=Math.max(db.counters[b.date]||0,n)}
    db.records.push(b);imported++;
   }catch{skipped++}
  }
  result.imported=imported;result.skipped=skipped;result.duplicates=duplicates;result.message='Import checked';break
 }
 default: fail('Unknown operation.');
 }
 return result;
}
