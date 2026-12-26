import {TABLES,EDGES,MENU,ITEMS,CAPACITY,table,seats,connected,dateKey,nowTime,timestamp,endTime,blockers,suggestions,totalOrder,activeDay,report,applyOperation} from './model.js';
// Each Pages repository has a separate local-storage namespace.
const PROJECT_PATH=new URL('.',import.meta.url).pathname;
const DATA='kicsi-sushi-local-v1:'+PROJECT_PATH, STAFF='kicsi-sushi-staff-v1:'+PROJECT_PATH;
const root=document.querySelector('#app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const emptyDb=()=>({branch:'sushi',records:[],counters:{},reports:{},deleted:[],version:0});
function readDatabase(){
 const value=localStorage.getItem(DATA);
 if(value===null)return emptyDb();
 const parsed=JSON.parse(value);
 if(!parsed||!Array.isArray(parsed.records)||typeof parsed.counters!=='object'||!parsed.counters||typeof parsed.reports!=='object'||!parsed.reports)throw Error('Local records could not be read. Keep your backup and avoid clearing browser data.');
 parsed.deleted=Array.isArray(parsed.deleted)?parsed.deleted:[];
 parsed.version=Number.isInteger(parsed.version)?parsed.version:0;
 return parsed;
}
let db=emptyDb(), dataDate='', revision=-1, syncState='Loading', pending=0, bookingBusy=false, importBusy=false, refreshDeferred=false;
let queue=Promise.resolve();
let staff=read(STAFF,'');
let serviceDate=dateKey(),view='floor',floor='main',draft,orderId='',filter='all',reportOpen=false,highlightedBookingId='';
const blank=(type='walk-in')=>({type,name:'',date:serviceDate,time:nowTime(),duration:90,guests:2,notes:'',contact:'',demographics:{Asian:0,European:0,Other:0},tables:[],id:null,status:type==='walk-in'?'seated':'booked'});
draft=blank();
const get=id=>db.records.find(b=>b.id===id);
const highlighted=()=>db.records.find(b=>b.id===highlightedBookingId&&!['cancelled','completed'].includes(b.status));
function focusBooking(b){
 highlightedBookingId=highlightedBookingId===b.id?'':b.id;
 render();
}
function scrollToHighlighted(){
 const row=Array.from(document.querySelectorAll('[data-booking-row]')).find(el=>el.dataset.bookingRow===highlightedBookingId);
 if(row){row.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center',inline:'nearest'});row.focus({preventScroll:true})}
}

function syncLabel(){const el=document.querySelector('#syncStatus');if(el){el.textContent=pending?'Saving…':syncState;el.className='sync-status '+(syncState==='Saved locally'?'online':syncState==='Storage unavailable'?'offline':'');}}
function refreshView(){
 if(!staff)return;
 if(document.activeElement?.matches('input:not([type=hidden]),textarea,select')&&dataDate===serviceDate){refreshDeferred=true;syncLabel();return}
 refreshDeferred=false;render();
}
function syncNow(force=false){
 if(!staff||pending&&!force)return;
 try{
  const fresh=readDatabase();
  const changed=revision!==fresh.version||dataDate!==serviceDate||force;
  db=fresh;revision=db.version;dataDate=serviceDate;syncState='Saved locally';
  if(changed)refreshView();else syncLabel();
 }catch(e){syncState='Storage unavailable';syncLabel();if(dataDate!==serviceDate)render();if(force)toast('Browser storage is unavailable or could not be read. '+e.message,true)}
}
// The Web Locks API serializes updates across multiple tabs of this same browser.
// This is NOT a shared online account or a cross-device database.
function localLock(fn){const locks=globalThis.navigator?.locks;return locks?locks.request(DATA,fn):Promise.resolve().then(fn)}
function action(actionName,payload={},opts={}){
 if(!staff)return Promise.resolve(null);
 const op={action:actionName,date:payload.date||serviceDate,staff,...payload};
 pending++;syncLabel();
 const task=async()=>{
  try{
   const saved=await localLock(()=>{
    const fresh=readDatabase();
    const deleted=new Set(fresh.deleted);
    const result=applyOperation(fresh,op,op.staff,Date.now(),deleted);
    if(result.deletedId)deleted.add(result.deletedId);
    fresh.deleted=[...deleted];fresh.version++;
    localStorage.setItem(DATA,JSON.stringify(fresh));
    return {fresh,result};
   });
   if(!staff)return null;
   db=saved.fresh;revision=db.version;dataDate=serviceDate;syncState='Saved locally';
   if(opts.success)opts.success(saved.result);
   if(!opts.silent)toast(saved.result.message);
   return saved.result;
  }catch(e){
   if(!e.status)syncState='Storage unavailable';
   toast(e.status?e.message:'Could not save this change to browser storage. '+e.message,true);
   return null;
  }finally{pending--;if(staff){if(!pending)refreshView();syncLabel();if(!pending)syncNow(false)}}
 };
 const promise=queue.then(task,task);queue=promise.catch(()=>{});return promise;
}
function backupAll(){try{const data=readDatabase();download('kicsi-sushi-backup-'+dateKey()+'.json',JSON.stringify(data,null,2),'application/json')}catch(e){toast(e.message,true)}}
async function importRecords(raw){
 if(importBusy)return;
 if(!raw||!Array.isArray(raw.records)||raw.branch&&raw.branch!=='sushi'){toast('This file is not a valid Kicsi Japan Sushi backup.',true);return}
 if(!raw.records.length){toast('No bookings in this backup.');return}
 if(!confirm('Import '+raw.records.length+' saved bookings into this browser? Existing booking IDs are kept; conflicting records are skipped. The original backup remains unchanged.'))return;
 importBusy=true;let totals={imported:0,skipped:0,duplicates:0},failed=false;
 for(let i=0;i<raw.records.length;i+=25){const r=await action('import',{records:raw.records.slice(i,i+25)},{silent:true});if(!r){failed=true;break}for(const k of Object.keys(totals))totals[k]+=r[k]||0;}
 importBusy=false;
 render();toast((failed?'Import interrupted. ':'')+totals.imported+' imported, '+totals.duplicates+' already present, '+totals.skipped+' conflicts or invalid records. '+(totals.skipped?'Keep the backup to review skipped records.':''),failed||totals.skipped>0);
}
let toastTimer;
function toast(message,error=false){const el=document.querySelector('#toast');el.className='toast'+(error?' error':'');el.textContent=message;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.className='';el.textContent=''},4000)}
const dateLabel=date=>new Date(date+'T12:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const statusLabel=s=>({booked:'Reserved',seated:'Seated',completed:'Completed',cancelled:'Cancelled'}[s]||s);
const typeLabel=t=>t==='walk-in'?'Walk-in':'Reservation';
const groupKey=ids=>ids.join('|');
const chosen=()=>draft.tables;
const validOptions=()=>suggestions(db.records,draft.date,draft.time,Number(draft.duration),Number(draft.guests),draft.id);
const nextWalk=()=>Math.max(db.counters[draft.date]||0,...db.records.filter(b=>b.date===draft.date&&b.type==='walk-in').map(b=>b.walkNumber||0),0)+1;
function chooseBest(preferExisting=true){const opts=validOptions();if(preferExisting&&opts.some(o=>groupKey(o)===groupKey(draft.tables)))return;draft.tables=opts[0]||[];if(draft.tables.length)floor=table(draft.tables[0]).floor}
function ensureDraft(){if(!draft.tables.length)chooseBest(false)}
function brand(){return '<div class="brand"><div class="brand-mark" aria-hidden="true">K.</div><div class="brand-name">Kicsi Japan<span>Sushi</span></div></div>'}
function renderLogin(error=''){
 root.innerHTML=`<main class="login"><div class="login-left">${brand()}<div class="login-big"><div class="kicker">Staff reservations &amp; service</div><h1 class="restaurant-headline">Authentic Japanese Restaurant</h1><p>Manage your tables, welcome guests and keep every order in one place.</p><div class="creator-credit">Made by Alyda Temsulivan</div></div><div class="login-foot">Kicsi Japan Sushi · Staff desk</div><div class="login-art"></div></div><div class="login-main"><form id="loginForm" class="login-form"><div><h2>Staff sign in</h2><p class="subtitle">Enter your name and local access PIN.</p></div><label><span>Staff name</span><input name="name" autocomplete="given-name" placeholder="Your name" required maxlength="70"></label><label><span>PIN</span><input name="pin" type="password" inputmode="numeric" autocomplete="off" placeholder="••••" maxlength="4" required></label>${error?`<p class="warning" role="alert">${esc(error)}</p>`:''}<button class="btn primary" type="submit">Sign in</button><div class="demo"><strong>Demo PIN: 1234</strong></div></form></div></main>`;
}
const NAV=[['floor','▦','Floor plan'],['bookings','▤','Bookings'],['orders','≡','Orders'],['report','▥','Reports']];
function shell(content){
 return `<div class="shell"><aside>${brand()}<nav class="nav" aria-label="Staff pages">${NAV.map(([id,icon,label])=>`<button data-action="nav" data-view="${id}" class="${view===id?'active':''}" ${view===id?'aria-current="page"':''}><span class="nav-icon" aria-hidden="true">${icon}</span>${label}</button>`).join('')}</nav><div class="side-bottom"><div class="staff"><div class="avatar">${esc(staff.charAt(0).toUpperCase())}</div><div><strong>${esc(staff)}</strong><small>Staff desk</small></div></div><button class="signout" data-action="logout">⏻ &nbsp; Sign out</button></div></aside><main class="main">${content}</main></div>`;
}
function title(heading,sub,action=''){return `<div class="page-title"><div><h1>${heading}</h1><p class="subtitle">${sub}</p></div>${action}</div>`}
function toolbar(showTime=false){
 return `<div class="toolbar"><label class="date-input"><span>Service date</span><input type="date" id="serviceDate" value="${serviceDate}"></label>${showTime?`<label class="time-input"><span>Availability at</span><input type="time" id="availabilityTime" value="${draft.time}"></label><button class="btn" data-action="now">Now</button>`:''}<div class="timezone small">Budapest time · <span id="syncStatus" role="status" class="sync-status ${syncState==='Saved locally'?'online':''}">${pending?'Saving…':syncState}</span> <button class="btn mini" data-action="sync">Refresh</button></div></div>`;
}
function stats(cards){return `<div class="stats">${cards.map(([name,value,cls=''])=>`<div class="stat"><div class="num ${cls}">${value}</div><div class="name">${name}</div></div>`).join('')}</div>`}
const fixture=(x,y,w,h,name)=>`<div class="fixture" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%">${name}</div>`;
function mapCard(){
 const tables=TABLES;
 const available=t=>!blockers(db.records,t.id,draft.date,draft.time,draft.duration,draft.id).length;
 const diningFree=tables.filter(t=>t.kind==='dining'&&available(t)).length,barFree=tables.filter(t=>t.kind==='bar'&&available(t)).length, focused=highlighted();
 return `<section class="card"><div class="card-header"><div><h2>Restaurant floor plan</h2><p class="subtitle">Available for the full selected stay</p></div><div class="legend"><span><i class="dot"></i>Free</span><span><i class="dot red"></i>Unavailable</span><span><i class="dot selected"></i>Selected</span><span><i class="dot focus-dot"></i>Busy booking</span></div></div><div class="floor-inner"><div class="floor-meta"><strong>Dining room and counter</strong><small>${diningFree}/9 tables · ${barFree}/5 counter seats free</small></div><div class="map-scroll"><div class="map sushi-map" aria-label="Sushi restaurant floor plan">${fixture(75.5,3.8,21,11,'Stock room')+fixture(75.5,18.5,21,21,'Bar / cocktails /<br>dessert prep')+fixture(88,42,8.5,9.5,'Fridge')+fixture(89,55,8,16,'Entrance')+fixture(7,76.4,81,6.3,'Kitchen bar / cashier')}${tables.map(t=>{
 const conflicting=blockers(db.records,t.id,draft.date,draft.time,draft.duration,draft.id), selected=chosen().includes(t.id);
 const b=conflicting.find(x=>x.id===highlightedBookingId)||conflicting.find(x=>x.status==='seated')||conflicting[0];
 const linked=!!b&&b.id===highlightedBookingId;
 return `<button type="button" class="table-tile ${t.kind==='bar'?'counter-tile':''} ${b?'busy':''} ${selected?'selected':''} ${linked?'busy-focused':''}" aria-pressed="${b?linked:selected}" data-action="table" data-table="${t.id}" aria-label="${t.id}, ${t.seats} seats, ${b?'unavailable, '+esc(b.name):'free'}${linked?', highlighted booking':selected?', selected':''}" title="${b?esc(b.name+' · '+b.time+'–'+endTime(b.date,b.time,b.duration)):t.seats+' seats available'}" style="left:${t.x}%;top:${t.y}%;width:${t.w}%;height:${t.h}%"><strong>${t.id}</strong><span>${b?'Busy':t.seats+' seat'+(t.seats===1?'':'s')}</span>${t.chairs.map(([x,y])=>`<i class="chair" aria-hidden="true" style="left:${x}%;top:${y}%"></i>`).join('')}</button>`
 }).join('')}</div></div><p class="floor-note">Each circle = 1 chair. Tap a green table to select seating or a red table to highlight its daily booking.</p>${focused?`<div class="focused-booking-note" role="status"><div><strong>${esc(focused.name)} · ${focused.tables.join(' + ')}</strong><small>${focused.guests} guests · ${focused.time}–${endTime(focused.date,focused.time,focused.duration)}</small></div><button class="btn mini" data-action="view-highlight">View booking</button><button class="btn mini" data-action="clear-highlight" aria-label="Clear booking highlight">×</button></div>`:''}</div></section>`
}
function stepper(label,value,field,max){return `<label><span>${label}</span><div class="stepper"><button type="button" data-action="step" data-field="${field}" data-delta="-1" aria-label="Decrease ${label.toLowerCase()}">−</button><input id="${field}" data-field="${field}" type="number" min="1" max="${max}" step="1" value="${esc(value)}" aria-label="${label}"><button type="button" data-action="step" data-field="${field}" data-delta="1" aria-label="Increase ${label.toLowerCase()}">+</button></div></label>`}
function bookingCard(){
 const opts=validOptions(),chosenValid=opts.some(o=>groupKey(o)===groupKey(draft.tables));
 const end=Number.isFinite(timestamp(draft.date,draft.time))?endTime(draft.date,draft.time,Number(draft.duration)||0):'Invalid time';
 const overnight=Number.isFinite(timestamp(draft.date,draft.time))&&dateKey(new Date(timestamp(draft.date,draft.time)+Number(draft.duration)*60000))!==draft.date;
 const sums=['Asian','European','Other'].reduce((n,k)=>n+Number(draft.demographics[k]||0),0);
 return `<section class="card booking-card"><div class="flex spread"><h2>${draft.id?'Edit booking':'New booking'}</h2>${draft.id?`<button class="btn mini" data-action="reset">Cancel edit</button>`:''}</div><div class="segmented"><button data-action="type" data-type="walk-in" class="${draft.type==='walk-in'?'active':''}" ${draft.id?'disabled':''}>Walk-in</button><button data-action="type" data-type="reservation" class="${draft.type==='reservation'?'active':''}" ${draft.id?'disabled':''}>Reservation</button></div><form id="bookingForm" class="form-fields">${draft.type==='walk-in'?'<div class="walk-box">'+(draft.id?esc(draft.name):'Walk-in #'+nextWalk()+' · automatic number')+'</div>':`<label><span>Customer name</span><input data-field="name" placeholder="Guest name" required maxlength="80" value="${esc(draft.name)}"></label>`}<div class="row2">${stepper('Guests',draft.guests,'guests',CAPACITY)}<label><span>Arrival time</span><input data-field="time" required type="time" value="${draft.time}"></label></div><label><span>Duration (minutes)</span><div class="flex"><input type="number" data-field="duration" min="15" max="720" step="1" required value="${draft.duration}" aria-label="Duration in minutes"><button type="button" class="btn mini" data-action="duration" data-min="60">60</button><button type="button" class="btn mini" data-action="duration" data-min="90">90</button><button type="button" class="btn mini" data-action="duration" data-min="120">120</button></div><small>Until ${end}${overnight?' (next day)':''}</small></label><div class="selection ${opts.length?'':'empty'}"><div class="flex spread"><strong style="font-size:14px">Suggested seating</strong><small>${opts.length} option${opts.length===1?'':'s'}</small></div>${opts.length?`<div class="suggest-list">${opts.map((ids,i)=>`<button type="button" data-action="choose" data-ids="${ids.join('|')}" class="suggestion ${groupKey(ids)===groupKey(draft.tables)?'selected':''}"><span>${ids.join(' + ')}</span><span>${seats(ids)} seats · ${table(ids[0]).kind==='bar'?'Counter':'Dining'}</span></button>`).join('')}</div>`:'<div class="warning">No free connected tables fit this party for the full duration. Try another arrival time or duration.</div>'}</div><details class="details" ${sums>0||draft.contact||draft.notes?'open':''}><summary>Optional guest details</summary><div class="body">${draft.type==='reservation'?`<label><span>Contact (optional)</span><input data-field="contact" placeholder="Phone / contact" value="${esc(draft.contact)}"></label>`:''}<label><span>Notes</span><textarea data-field="notes" placeholder="Special requests, allergies…">${esc(draft.notes)}</textarea></label><div class="small">Guest background counts · optional, self-reported only.</div><div class="row3">${['Asian','European','Other'].map(key=>`<label><span>${key}</span><input type="number" min="0" max="${draft.guests}" data-demo="${key}" value="${Number(draft.demographics[key]||0)}" aria-label="${key} guests"></label>`).join('')}</div><small>Not recorded: ${Math.max(0,draft.guests-sums)}${sums>draft.guests?' · counts exceed party size':''}</small></div></details><div class="flex"><button type="submit" class="btn rose full" ${!chosenValid||bookingBusy?'disabled':''}>${draft.id?'Save changes':draft.type==='walk-in'?'Seat walk-in':'Save reservation'}</button>${draft.id?'':'<button type="button" class="btn" data-action="reset">Clear</button>'}</div></form></section>`
}
function bookingRows(records){
 return records.length?`<div class="table-scroll"><table><thead><tr><th>Time</th><th>Guest</th><th>Guests</th><th>Tables</th><th>Type</th><th>Status</th><th>Actions</th></tr></thead><tbody>${records.map(b=>`<tr data-booking-row="${esc(b.id)}" tabindex="-1" class="${highlighted()?.id===b.id?'booking-highlight':''}"><td><strong>${b.time}–${endTime(b.date,b.time,b.duration)}</strong><small>${b.duration} min${b.date!==serviceDate?' · '+esc(b.date):''}</small></td><td><strong>${esc(b.name)}</strong>${b.notes?'<small>'+esc(b.notes.slice(0,40))+(b.notes.length>40?'…':'')+'</small>':''}</td><td>${b.guests}</td><td><span class="${highlighted()?.id===b.id?'highlighted-table-name':''}">${b.tables.join(' + ')}</span></td><td>${typeLabel(b.type)}</td><td><span class="status ${b.status}">${statusLabel(b.status)}</span></td><td><div class="actions">${b.status==='booked'?`<button class="btn mini rose" data-action="seat" data-id="${b.id}">Seat</button>`:''}${b.status==='seated'?`<button class="btn mini" data-action="complete" data-id="${b.id}">Finish</button>`:''}${!['cancelled','completed'].includes(b.status)?`<button class="btn mini" data-action="edit" data-id="${b.id}">Edit</button>`:''}${b.status!=='cancelled'?`<button class="btn mini" data-action="order" data-id="${b.id}">Orders${totalOrder(b)?' ('+totalOrder(b)+')':''}</button>`:''}${b.status==='booked'||b.status==='seated'?`<button class="btn mini danger" data-action="cancel" data-id="${b.id}">Cancel</button>`:''}<button class="btn mini danger" data-action="delete" data-id="${b.id}" title="Delete booking">Delete</button></div></td></tr>`).join('')}</tbody></table></div>`:`<div class="empty-state"><div class="empty-symbol">▤</div><strong>No bookings yet</strong><p class="small">Add a walk-in or reservation to get started.</p></div>`
}
const recordsFor=()=>db.records.filter(b=>b.date===serviceDate).sort((a,b)=>a.time.localeCompare(b.time)||a.name.localeCompare(b.name));
function bookingsCard(all=false){
 let list=recordsFor();const focused=highlighted();if(focused&&focused.date!==serviceDate&&!all&&!list.some(b=>b.id===focused.id))list=[...list,focused];if(all&&filter!=='all')list=list.filter(b=>b.status===filter);
 return `<section class="card ${all?'':'bookings-card'}"><div class="card-header"><div><h2>${all?'All bookings':'Daily bookings'}</h2><p class="subtitle">${dateLabel(serviceDate)}</p></div>${all?`<div class="filters"><select id="bookingFilter" aria-label="Filter bookings">${['all','booked','seated','completed','cancelled'].map(k=>`<option value="${k}" ${filter===k?'selected':''}>${k==='all'?'All statuses':statusLabel(k)}</option>`).join('')}</select><button class="btn" data-action="csv">Export CSV</button></div>`:'<button class="btn mini" data-action="nav" data-view="bookings">View all</button>'}</div>${bookingRows(list)}</section>`
}
function floorPage(){
 const records=activeDay(db.records,serviceDate), free=TABLES.filter(t=>!blockers(db.records,t.id,draft.date,draft.time,draft.duration,draft.id).length);
 return title('Floor plan',dateLabel(serviceDate),'<button class="btn" data-action="nav" data-view="report">▥ &nbsp; Daily report</button>')+toolbar(true)+stats([['Bookings',records.length],['Dining tables free',free.filter(t=>t.kind==='dining').length+'/9','green'],['Bar seats free',free.filter(t=>t.kind==='bar').length+'/5','green'],['Seats available',free.reduce((n,t)=>n+t.seats,0)+'/'+CAPACITY,'green']])+`<div class="layout">${mapCard()}${bookingCard()}</div>`+bookingsCard()
}
function bookingsPage(){return title('Bookings',dateLabel(serviceDate),'<button class="btn rose" data-action="new">+ New booking</button>')+toolbar()+bookingsCard(true)}
function orderPage(){
 const parties=recordsFor().filter(b=>b.status!=='cancelled'),chosen=parties.find(b=>b.id===orderId)||parties.find(b=>b.status==='seated')||parties[0];
 if(chosen)orderId=chosen.id;
 const totals=Object.fromEntries(ITEMS.map(item=>[item,parties.reduce((n,b)=>n+(b.orders?.[item]||0),0)]));
 return title('Orders','Track items for each guest party and the full service.', '<button class="btn" data-action="nav" data-view="floor">Floor plan</button>')+toolbar()+(!chosen?`<div class="card empty-state"><div class="empty-symbol">≡</div><strong>No bookings to record orders for</strong><p class="small">Seat a walk-in or add a reservation first.</p><button class="btn rose" data-action="new" style="margin-top:14px">+ New booking</button></div>`:`<div class="orders-layout"><section class="card"><div class="card-header"><h2>Guest parties</h2></div><div class="order-parties">${parties.map(b=>`<button class="party-btn ${b.id===chosen.id?'active':''}" data-action="select-order" data-id="${b.id}"><span><strong>${esc(b.name)}</strong><small style="display:block">${b.tables.join(' + ')} · ${b.guests} guests</small><span class="status ${b.status}">${statusLabel(b.status)}</span></span><strong>${totalOrder(b)}</strong></button>`).join('')}</div></section><div><section class="card order-head flex spread"><div><h2>${esc(chosen.name)}</h2><p class="subtitle">${chosen.tables.join(' + ')} · ${chosen.guests} guests · ${chosen.time}</p></div><div style="text-align:right"><div class="report-metric">${totalOrder(chosen)}</div><small>Total items</small></div></section><div class="order-grid">${MENU.map(g=>`<section class="card order-group"><h2>${g.title}</h2>${g.items.map(item=>`<div class="item-row"><div><div class="item-name">${item}</div><small>All tables today: ${totals[item]}</small></div><div class="counter"><button data-action="order-delta" data-item="${item}" data-delta="-1" aria-label="Remove one ${item}" ${!(chosen.orders?.[item]>0)?'disabled':''}>−1</button><strong>${chosen.orders?.[item]||0}</strong><button class="plus" data-action="order-delta" data-item="${item}" data-delta="1" aria-label="Add one ${item}">+1</button></div></div>`).join('')}<div class="group-total"><span>${g.title} total</span><span>${g.items.reduce((n,i)=>n+(chosen.orders?.[i]||0),0)} this party</span></div><small>Daily total: ${g.items.reduce((n,i)=>n+totals[i],0)}</small></section>`).join('')}<section class="card order-group"><h2>Service total</h2><div class="report-metric">${Object.values(totals).reduce((a,b)=>a+b,0)}</div><small>All recorded items for ${dateLabel(serviceDate)}</small>${MENU.map(g=>`<div class="item-row"><span>${g.title}</span><strong>${g.items.reduce((n,i)=>n+totals[i],0)}</strong></div>`).join('')}</section></div></div></div>`)
}
function pct(n,total){return total?Math.round(n/total*1000)/10:0}
function split(items,total,colors){return `<div class="split-bar" role="img" aria-label="${Object.entries(items).map(([k,v])=>k+': '+pct(v,total)+'%').join(', ')}">${Object.values(items).map((v,i)=>`<div style="width:${pct(v,total)}%;background:${colors[i]}"></div>`).join('')}</div><div class="donut-key">${Object.entries(items).map(([k,v],i)=>`<div><span><i style="background:${colors[i]}"></i>${k}</span><strong>${pct(v,total)}% <small>(${v})</small></strong></div>`).join('')}</div>`}
function barRows(items){const max=Math.max(1,...Object.values(items));return Object.entries(items).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="chart-row"><span>${k}</span><div class="bar-track"><div class="bar-fill" style="width:${v/max*100}%"></div></div><strong>${v}</strong></div>`).join('')}
// Saved reports from earlier menu versions keep their historical quantities.
function withCurrentMenu(data){return {...data,items:Object.fromEntries(ITEMS.map(item=>[item,Number(data.items?.[item]||0)]))}}
function reportBody(data){
 const r=withCurrentMenu(data||report(db.records,serviceDate));
 const max=Math.max(1,...r.hourly);
 const peak=r.guests?r.hourly.indexOf(Math.max(...r.hourly)):null;
 const ranked=Object.entries(r.items).sort((a,b)=>b[1]-a[1]);
 const leader=r.orders?ranked.filter(x=>x[1]===ranked[0][1]).map(x=>x[0]).join(', '):'—';
 const hours=r.hourly.map((v,h)=>({v,h})); // show full day, including overnight/morning hours
 return stats([['Bookings',r.bookings],['Parties served',r.served],['Guests served',r.guests],['Items ordered',r.orders]])+`<div class="report-grid"><section class="card report-card"><h2>Guest background</h2><p class="subtitle">Percent of served guests</p>${split(r.demographic,r.guests,['#cf617c','#284e75','#64a794','#c8d1dd'])}<p class="report-note">Optional self-reported counts; unreported guests remain in the denominator.</p></section><section class="card report-card"><h2>Walk-in vs reservation</h2><p class="subtitle">Percent of non-cancelled bookings</p>${split(r.bookingMix,r.bookings,['#cf617c','#284e75'])}<p class="report-note">Guests served: ${r.walk} walk-in · ${r.reserve} reservations.</p></section><section class="card report-card wide"><div class="flex spread wrap"><div><h2>Arrival times</h2><p class="subtitle">Guests served by arrival hour</p></div><div><strong>${peak===null?'No arrivals':String(peak).padStart(2,'0')+':00 – '+String(peak+1).padStart(2,'0')+':00'}</strong><small style="display:block">Peak hour (first if tied)</small></div></div><div class="hour-chart" role="img" aria-label="Guests per arrival hour">${hours.map(({v,h})=>`<div class="hour" title="${String(h).padStart(2,'0')}:00 — ${v} guests"><small>${v||''}</small><div class="hour-bar" style="height:${v?Math.max(2,v/max*76):1}%"></div><small>${String(h).padStart(2,'0')}</small></div>`).join('')}</div></section><section class="card report-card wide"><div class="flex spread wrap"><div><h2>Most ordered menu items</h2><p class="subtitle">Items recorded across the day</p></div><div><strong>${esc(leader)}</strong><small style="display:block">Top item${leader.includes(',')?'s':''}</small></div></div>${barRows(r.items)}<div class="rule"></div><div class="row3">${MENU.map(g=>`<div><small>${g.title}</small><div style="font-size:22px;font-weight:800">${g.items.reduce((n,i)=>n+r.items[i],0)}</div></div>`).join('')}</div></section></div>`
}
function reportPage(){return title('Daily report',dateLabel(serviceDate),'<div class="flex wrap">'+(db.reports[serviceDate]?'<button class="btn" data-action="view-report">View saved</button>':'')+'<button class="btn rose" data-action="save-report">Save report</button></div>')+toolbar()+`<div class="mini-banner">Reports update from saved bookings and orders. Guest background and arrival charts count seated or completed parties only.${db.reports[serviceDate]?' Last saved: '+esc(new Date(db.reports[serviceDate].savedAt).toLocaleString('en-GB'))+'.':''}</div>`+reportBody()+`<div class="flex wrap no-print" style="margin-top:16px"><button class="btn" data-action="csv">Export day CSV</button><button class="btn" data-action="backup">Backup all records</button><label class="btn" for="restore" style="cursor:pointer">Import backup</label><input id="restore" type="file" accept=".json,application/json" class="sr-only"></div>`}
function render(){if(!staff){renderLogin();return}if(dataDate!==serviceDate){root.innerHTML=shell(title('Staff desk','Loading browser records…')+'<section class="card empty-state"><strong>'+(syncState==='Storage unavailable'?'Browser storage unavailable':'Loading bookings')+'</strong><p class="small">Allow local browser storage to use the desk. Records only stay on this browser.</p><button class="btn rose" data-action="sync" style="margin-top:12px">Retry</button></section>');return}ensureDraft();root.innerHTML=shell(({floor:floorPage,bookings:bookingsPage,orders:orderPage,report:reportPage}[view])());document.body.classList.toggle('report-modal-open',reportOpen);if(reportOpen&&db.reports[serviceDate]){let snap=db.reports[serviceDate];root.insertAdjacentHTML('beforeend',`<div class="report-modal" role="dialog" aria-modal="true" aria-label="Saved daily report"><div class="modal-panel"><div class="modal-head"><div><h2>Kicsi Japan Sushi · Daily report</h2><p class="subtitle">${dateLabel(serviceDate)} · Saved ${esc(new Date(snap.savedAt).toLocaleString('en-GB'))}</p></div><div class="flex wrap"><button class="btn rose" data-action="print">Save / print PDF</button><button class="btn" data-action="report-download">Download CSV</button><button class="btn icon" data-action="close-report" aria-label="Close report">×</button></div></div>${reportBody(snap.data)}</div></div>`)}}
function navigate(v){view=v;reportOpen=false;render();window.scrollTo({top:0,behavior:'instant'})}
function updateDraft(k,v){draft[k]=v;if(['guests','duration','time'].includes(k)){chooseBest();render()}}
function edit(id){const b=get(id);if(!b)return;const changed=serviceDate!==b.date;serviceDate=b.date;draft={...b,tables:[...b.tables],demographics:{...(b.demographics||{})}};floor=table(b.tables[0]).floor;view='floor';if(changed){dataDate='';revision=-1;syncNow(true)}render();window.scrollTo(0,0)}
async function createBooking(){
 if(bookingBusy)return;
 const old=draft.id?get(draft.id):null;
 if(!Number.isInteger(draft.guests)||draft.guests<1||draft.guests>CAPACITY||!Number.isInteger(draft.duration)||draft.duration<15||draft.duration>720||!draft.time||!draft.date){toast('Check guests, time and duration (15–720 minutes).',true);return}
 const counts=Object.fromEntries(['Asian','European','Other'].map(k=>[k,Number(draft.demographics[k]||0)]));
 if(Object.values(counts).some(v=>!Number.isInteger(v)||v<0)||Object.values(counts).reduce((a,b)=>a+b,0)>draft.guests){toast('Guest background counts cannot exceed total guests.',true);return}
 if(!validOptions().some(o=>groupKey(o)===groupKey(draft.tables))){toast('Those tables are no longer available. Choose another option.',true);chooseBest();render();return}
 if(draft.type==='reservation'&&!draft.name.trim()){toast('Enter the customer name.',true);return}
 const b={id:draft.id||crypto.randomUUID(),date:draft.date,time:draft.time,duration:draft.duration,guests:draft.guests,tables:[...draft.tables],name:draft.name.trim(),type:draft.type,notes:draft.notes,contact:draft.contact,demographics:counts};
 bookingBusy=true;const result=await action(draft.id?'edit':'create',{date:b.date,booking:b,expectedRev:draft.rev},{success:r=>{orderId=r.bookingId;draft=blank(b.type);chooseBest(false)}});
 bookingBusy=false;render();

}
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
const csvCell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
const csv=rows=>rows.map(row=>row.map(csvCell).join(',')).join('\r\n');
function dayCSV(){download('kicsi-sushi-bookings-'+serviceDate+'.csv',csv([['Date','Arrival','Duration minutes','Guest','Guests','Tables','Type','Status','Asian','European','Other','Not recorded',...ITEMS,'Staff','Notes'],...recordsFor().map(b=>[b.date,b.time,b.duration,b.name,b.guests,b.tables.join(' + '),b.type,b.status,...['Asian','European','Other'].map(k=>b.demographics?.[k]||0),b.guests-['Asian','European','Other'].reduce((n,k)=>n+(b.demographics?.[k]||0),0),...ITEMS.map(i=>b.orders?.[i]||0),b.createdBy,b.notes])]),'text/csv;charset=utf-8')}
function reportCSV(){const r=withCurrentMenu(db.reports[serviceDate]?.data||report(db.records,serviceDate));download('kicsi-sushi-report-'+serviceDate+'.csv',csv([['Service date',serviceDate],['Bookings',r.bookings],['Parties served',r.served],['Guests served',r.guests],['Items ordered',r.orders],[],['Guest background','Count','Percentage'],...Object.entries(r.demographic).map(([k,v])=>[k,v,pct(v,r.guests)+'%']),[],['Booking type','Count','Percentage'],...Object.entries(r.bookingMix).map(([k,v])=>[k,v,pct(v,r.bookings)+'%']),[],['Arrival hour','Guests'],...r.hourly.map((v,h)=>[String(h).padStart(2,'0')+':00',v]),[],['Item','Quantity'],...Object.entries(r.items)]),'text/csv;charset=utf-8')}
function setStatus(id,status){const b=get(id);if(!b)return;action('status',{bookingId:id,status,expectedRev:b.rev,date:b.date},{success:()=>chooseBest()})}
root.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='loginForm'){const d=new FormData(e.target);if(!String(d.get('name')).trim()||d.get('pin')!=='1234'){renderLogin('Enter a staff name and the correct PIN (1234).');return}staff=String(d.get('name')).trim();try{localStorage.setItem(STAFF,JSON.stringify(staff))}catch{}draft=blank();render();syncNow(true);return}if(e.target.id==='bookingForm')createBooking()});
root.addEventListener('input',e=>{const el=e.target;if(el.dataset.field&&['name','contact','notes'].includes(el.dataset.field))draft[el.dataset.field]=el.value;if(el.dataset.demo)draft.demographics[el.dataset.demo]=Number(el.value||0)});
root.addEventListener('change',async e=>{const el=e.target;if(el.id==='serviceDate'&&el.value){const date=el.value;serviceDate=date;highlightedBookingId='';draft=blank(draft.type);dataDate='';revision=-1;reportOpen=false;render();syncNow(true)}else if(el.id==='availabilityTime'&&el.value)updateDraft('time',el.value);else if(el.id==='bookingFilter'){filter=el.value;render()}else if(el.dataset.field&&['guests','duration','time'].includes(el.dataset.field)){draft[el.dataset.field]=el.dataset.field==='time'?el.value:Number(el.value);chooseBest();setTimeout(()=>{if(view==='floor'&&staff)render()},160);}else if(el.dataset.demo){draft.demographics[el.dataset.demo]=Number(el.value||0);setTimeout(()=>{if(view==='floor'&&staff)render()},160)}else if(el.id==='restore'&&el.files[0]){
 try{const parsed=JSON.parse(await el.files[0].text());await importRecords(parsed)}catch{toast('This file is not a valid Kicsi backup.',true)}
 }});
root.addEventListener('click',e=>{const btn=e.target.closest('[data-action]');if(!btn||btn.disabled)return;const a=btn.dataset.action,id=btn.dataset.id,b=get(id);
 switch(a){
 case 'nav':navigate(btn.dataset.view);break;
 case 'logout':highlightedBookingId='';if(pending){toast('Wait for pending changes to save first.',true);break}staff='';db={records:[],counters:{},reports:{}};dataDate='';revision=-1;try{localStorage.removeItem(STAFF)}catch{}view='floor';reportOpen=false;document.body.classList.remove('report-modal-open');renderLogin();break;
 case 'floor':floor=btn.dataset.floor;render();break;
 case 'now':{highlightedBookingId='';const date=dateKey();if(serviceDate!==date){serviceDate=date;dataDate='';revision=-1;draft=blank(draft.type);render();syncNow(true)}else{draft=blank(draft.type);chooseBest(false);render()}break}
 case 'new':draft=blank();chooseBest(false);navigate('floor');break;
 case 'reset':draft=blank(draft.type);chooseBest(false);render();break;
 case 'type':if(draft.id)break;draft.type=btn.dataset.type;draft.status=draft.type==='walk-in'?'seated':'booked';draft.name='';render();break;
 case 'step':updateDraft(btn.dataset.field,Math.max(1,Math.min(CAPACITY,Number(draft[btn.dataset.field])+Number(btn.dataset.delta))));break;
 case 'duration':updateDraft('duration',Number(btn.dataset.min));break;
 case 'choose':highlightedBookingId='';draft.tables=btn.dataset.ids.split('|');floor=table(draft.tables[0]).floor;render();break;
 case 'table':{
  const blocked=blockers(db.records,btn.dataset.table,draft.date,draft.time,draft.duration,draft.id);
  if(blocked.length){const target=blocked.find(b=>b.id===highlightedBookingId)||blocked.find(b=>b.status==='seated')||[...blocked].sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time))[0];focusBooking(target);break}
  highlightedBookingId='';
  const possible=validOptions().filter(ids=>ids.includes(btn.dataset.table));if(possible.length){draft.tables=possible[0];render()}else toast('No connected seating option includes that table and fits this party.',true);break
 }
 case 'view-highlight':scrollToHighlighted();break;
 case 'clear-highlight':highlightedBookingId='';render();break;
 case 'edit':edit(id);break;
 case 'seat':setStatus(id,'seated');break;
 case 'complete':if(confirm('Finish this visit and free its tables?'))setStatus(id,'completed');break;
 case 'cancel':if(confirm('Cancel this booking? It will no longer block a table or count in reports.'))setStatus(id,'cancelled');break;
 case 'delete':if(b&&confirm('Permanently delete '+b.name+' and its recorded orders?')){action('delete',{bookingId:id,expectedRev:b.rev,date:b.date},{success:()=>{if(draft.id===id)draft=blank();chooseBest()}})}break;
 case 'order':orderId=id;navigate('orders');break;
 case 'select-order':orderId=id;render();break;
 case 'order-delta':{const party=get(orderId),item=btn.dataset.item;if(party&&ITEMS.includes(item)&&party.status!=='cancelled'){action('order',{bookingId:party.id,item,delta:Number(btn.dataset.delta),date:party.date},{silent:true})}break}
 case 'save-report':action('report',{date:serviceDate},{success:()=>{reportOpen=true}});break;
 case 'view-report':if(db.reports[serviceDate]){reportOpen=true;render()}break;
 case 'close-report':reportOpen=false;render();break;
 case 'print':window.print();break;
 case 'csv':dayCSV();break;
 case 'report-download':reportCSV();break;
 case 'backup':backupAll();break;
 
 case 'sync':syncNow(true);break;
 }
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&reportOpen){reportOpen=false;render()}});
root.addEventListener('focusout',()=>{if(refreshDeferred)setTimeout(()=>{if(!document.activeElement?.matches('input,textarea,select'))refreshView()},180)});
window.addEventListener('focus',()=>syncNow());
window.addEventListener('storage',e=>{if(e.key===DATA)syncNow()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncNow()});

render();if(staff)syncNow(true);
