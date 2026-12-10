const $=id=>document.getElementById(id);
const peso=n=>'₱'+Number(n||0).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
let data={attendance:[],holidays:[],deductions:{}},pay=null,toastTimer,offlineSnapshotAttendance=[];
const OFFLINE_DB='my-timecard-offline-v1';
let offlineDbPromise=null,offlineMode=false,offlineStorageReady=false,offlineSyncing=false;
const PH_HOLIDAYS_2026=[
  {holiday_date:'2026-01-01',holiday_name:"New Year's Day",holiday_type:'regularHoliday'},
  {holiday_date:'2026-02-17',holiday_name:'Chinese New Year',holiday_type:'specialHoliday'},
  {holiday_date:'2026-02-25',holiday_name:'EDSA People Power Revolution Anniversary',holiday_type:'specialWorking'},
  {holiday_date:'2026-03-20',holiday_name:"Eid'l Fitr",holiday_type:'regularHoliday'},
  {holiday_date:'2026-04-02',holiday_name:'Maundy Thursday',holiday_type:'regularHoliday'},
  {holiday_date:'2026-04-03',holiday_name:'Good Friday',holiday_type:'regularHoliday'},
  {holiday_date:'2026-04-04',holiday_name:'Black Saturday',holiday_type:'specialHoliday'},
  {holiday_date:'2026-04-09',holiday_name:'Araw ng Kagitingan',holiday_type:'regularHoliday'},
  {holiday_date:'2026-05-01',holiday_name:'Labor Day',holiday_type:'regularHoliday'},
  {holiday_date:'2026-05-27',holiday_name:"Eid'l Adha",holiday_type:'regularHoliday'},
  {holiday_date:'2026-06-12',holiday_name:'Independence Day',holiday_type:'regularHoliday'},
  {holiday_date:'2026-08-21',holiday_name:'Ninoy Aquino Day',holiday_type:'specialHoliday'},
  {holiday_date:'2026-08-31',holiday_name:'National Heroes Day',holiday_type:'regularHoliday'},
  {holiday_date:'2026-11-01',holiday_name:"All Saints' Day",holiday_type:'specialHoliday'},
  {holiday_date:'2026-11-02',holiday_name:"All Souls' Day",holiday_type:'specialHoliday'},
  {holiday_date:'2026-11-30',holiday_name:'Bonifacio Day',holiday_type:'regularHoliday'},
  {holiday_date:'2026-12-08',holiday_name:'Feast of the Immaculate Conception of Mary',holiday_type:'specialHoliday'},
  {holiday_date:'2026-12-24',holiday_name:'Christmas Eve',holiday_type:'specialHoliday'},
  {holiday_date:'2026-12-25',holiday_name:'Christmas Day',holiday_type:'regularHoliday'},
  {holiday_date:'2026-12-30',holiday_name:'Rizal Day',holiday_type:'regularHoliday'},
  {holiday_date:'2026-12-31',holiday_name:'Last Day of the Year',holiday_type:'specialHoliday'}
];

async function api(action,body=null){
  const opt={headers:{'X-CSRF-Token':APP.csrf}};
  if(body){opt.method='POST';opt.headers['Content-Type']='application/json';opt.body=JSON.stringify(body)}
  const response=await fetch('api.php?action='+action,opt);
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'Request failed');
  return result;
}
async function uploadProfilePhoto(file){
  const form=new FormData();
  form.append('photo',file);
  const response=await fetch('api.php?action=profile_photo',{method:'POST',headers:{'X-CSRF-Token':APP.csrf},body:form});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'Photo upload failed');
  return result;
}
function notify(message){
  const toast=$('toast');
  if(!toast){window.alert(message);return}
  toast.textContent=message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>toast.classList.remove('visible'),3200);
}
function openOfflineDb(){
  if(!('indexedDB' in window))return Promise.reject(new Error('This browser does not support offline attendance storage.'));
  if(!offlineDbPromise)offlineDbPromise=new Promise((resolve,reject)=>{
    const request=indexedDB.open(OFFLINE_DB,1);
    request.onupgradeneeded=()=>{
      const db=request.result;
      if(!db.objectStoreNames.contains('snapshots'))db.createObjectStore('snapshots',{keyPath:'user_id'});
      if(!db.objectStoreNames.contains('pending'))db.createObjectStore('pending',{keyPath:'id'});
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error||new Error('Could not open offline attendance storage.'));
  });
  return offlineDbPromise;
}
function offlineRequest(storeName,mode,operation){
  return openOfflineDb().then(db=>new Promise((resolve,reject)=>{
    const transaction=db.transaction(storeName,mode);
    const request=operation(transaction.objectStore(storeName));
    let result;
    request.onsuccess=()=>{result=request.result};
    request.onerror=()=>reject(request.error||new Error('Could not access offline attendance storage.'));
    transaction.oncomplete=()=>resolve(result);
    transaction.onerror=transaction.onabort=()=>reject(transaction.error||new Error('Offline attendance storage transaction failed.'));
  }));
}
function offlineUserId(){return String(APP.user.id)}
function saveOfflineSnapshot(attendance){
  const savedFields=['work_date','time_in','time_out','lunch_out','lunch_in','coffee_out','coffee_in','break_hours','overtime_hours','day_type','notes'];
  const records=attendance.map(entry=>Object.fromEntries(savedFields.map(field=>[field,entry[field]])));
  const user={id:APP.user.id,paid_hours:APP.user.paid_hours,break_hours:APP.user.break_hours,duty_start:APP.user.duty_start,duty_end:APP.user.duty_end,rest_day:APP.user.rest_day};
  return offlineRequest('snapshots','readwrite',store=>store.put({user_id:offlineUserId(),attendance:records,user}));
}
function readOfflineSnapshot(){
  return offlineRequest('snapshots','readonly',store=>store.get(offlineUserId()));
}
function readPendingAttendance(){
  return offlineRequest('pending','readonly',store=>store.getAll()).then(items=>items.filter(item=>item.user_id===offlineUserId()));
}
function queueOfflineAttendance(payload){
  const item={id:offlineUserId()+':'+payload.work_date,user_id:offlineUserId(),payload:{...payload},queued_at:Date.now()};
  return offlineRequest('pending','readwrite',store=>store.put(item)).then(()=>{offlineStorageReady=true;return item});
}
function removePendingAttendance(workDate){
  return offlineRequest('pending','readwrite',store=>store.delete(offlineUserId()+':'+workDate));
}
function isNetworkUnavailable(error){return !navigator.onLine||error instanceof TypeError}
function setOfflineMode(offline){
  offlineMode=offline;
  if(offline&&document.querySelector('.tab.active')?.dataset.tab!=='attendance')activateTab(document.querySelector('[data-tab="attendance"]'));
  document.body.classList.toggle('offline-mode',offline);
  $('connectionStatus').classList.toggle('is-offline',offline);
  $('connectionStatus').classList.toggle('is-online',!offline);
  $('connectionLabel').textContent=offline?'Offline mode':'Online';
  $('offlineNotice').hidden=!offline;
  $('offlineNoticeText').textContent=offline&&!offlineStorageReady?'Offline storage is not ready on this device. Reconnect and open your timecard before recording attendance offline.':'Offline mode: attendance changes are saved on this device and will sync when you reconnect. Use a private device and avoid changing the same date elsewhere before it syncs.';
  document.querySelectorAll('.tab').forEach(tab=>tab.disabled=offline&&tab.dataset.tab!=='attendance');
  $('saveAtt').disabled=offline&&!offlineStorageReady;
  if(typeof syncPunchCard==='function')syncPunchCard();
  updatePendingIndicator();
}
async function updatePendingIndicator(){
  if(!offlineStorageReady){$('retryOfflineSync').hidden=true;return}
  try{
    const pending=await readPendingAttendance();
    $('connectionLabel').textContent=offlineMode?`Offline mode${pending.length?' · '+pending.length+' pending':''}`:pending.length?`Online · ${pending.length} to sync`:'Online';
    $('offlineNotice').hidden=!offlineMode&&!pending.length;
    $('offlineNoticeText').textContent=offlineMode?'Offline mode: attendance changes are saved on this device and will sync when you reconnect. Use a private device and avoid changing the same date elsewhere before it syncs.':pending.length?`${pending.length} attendance record${pending.length===1?' is':'s are'} waiting to sync.`:'';
    $('retryOfflineSync').hidden=!navigator.onLine||(!offlineMode&&!pending.length);
    $('retryOfflineSync').textContent=pending.length?'Retry sync':'Retry connection';
  }catch(error){notify('Could not read the offline attendance queue: '+error.message)}
}
function registerOfflineWorker(){
  if(!('serviceWorker' in navigator)){
    notify('Offline page access is not supported by this browser.');
    return;
  }
  navigator.serviceWorker.register('sw.js').catch(error=>notify('Could not enable offline page access: '+error.message));
}
function manilaDate(){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const part=type=>parts.find(item=>item.type===type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
function manilaTime(){
  return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Manila',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
}
function formatTime12h(value){
  const match=/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(String(value||''));
  if(!match)return '—';
  const hour=Number(match[1]);
  return `${hour%12||12}:${match[2]} ${hour<12?'AM':'PM'}`;
}
function formatTimeRange(start,end){
  if(!start&&!end)return '—';
  return `${start?formatTime12h(start):'—'} – ${end?formatTime12h(end):'—'}`;
}
function updateClock(){
  $('liveClock').textContent=new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true}).format(new Date());
  $('liveDate').textContent=new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',weekday:'long',month:'long',day:'numeric'}).format(new Date());
}
function paidHours(entry){
  if(!entry.time_in||!entry.time_out)return 0;
  let [start,end]=[entry.time_in,entry.time_out].map(time=>{let [h,m]=time.split(':').map(Number);return h*60+m});
  if(end<=start)end+=1440;
  return Math.min(Number(APP.user.paid_hours),Math.max(0,(end-start)/60-Number(entry.break_hours)));
}
function multiplier(kind){return ({regular:1,specialWorking:1,rest:1.3,regularHoliday:2,specialHoliday:1.3,regularHolidayRest:2.6,specialHolidayRest:1.5})[kind]||1}
function kindName(kind){return ({regular:'Regular',specialWorking:'Special working day',rest:'Rest day',regularHoliday:'Regular holiday',specialHoliday:'Special non-working holiday',regularHolidayRest:'Regular holiday + rest day',specialHolidayRest:'Special non-working holiday + rest day'})[kind]||kind}
function formatYearDate(year,month,day){return `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`}
function shiftDate(date,days){
  const [year,month,day]=date.split('-').map(Number);
  const shifted=new Date(Date.UTC(year,month-1,day+days));
  return formatYearDate(shifted.getUTCFullYear(),shifted.getUTCMonth()+1,shifted.getUTCDate());
}
function easterSunday(year){
  const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4;
  const f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30;
  const i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
  const month=Math.floor((h+l-7*m+114)/31),day=(h+l-7*m+114)%31+1;
  return formatYearDate(year,month,day);
}
function recurringHolidayForDate(date){
  const [year,month,day]=date.split('-').map(Number);
  const mmdd=date.slice(5);
  const fixed={
    '01-01':["New Year's Day",'regularHoliday'],
    '04-09':['Araw ng Kagitingan','regularHoliday'],
    '05-01':['Labor Day','regularHoliday'],
    '06-12':['Independence Day','regularHoliday'],
    '08-21':['Ninoy Aquino Day','specialHoliday'],
    '11-01':["All Saints' Day",'specialHoliday'],
    '11-30':['Bonifacio Day','regularHoliday'],
    '12-08':['Feast of the Immaculate Conception of Mary','specialHoliday'],
    '12-25':['Christmas Day','regularHoliday'],
    '12-30':['Rizal Day','regularHoliday'],
    '12-31':['Last Day of the Year','specialHoliday']
  }[mmdd];
  if(fixed)return {holiday_date:date,holiday_name:fixed[0],holiday_type:fixed[1]};
  const augustLast=new Date(Date.UTC(year,7,31));
  const heroesDay=new Date(Date.UTC(year,7,31-((augustLast.getUTCDay()+6)%7)));
  if(date===formatYearDate(year,8,heroesDay.getUTCDate()))return {holiday_date:date,holiday_name:'National Heroes Day',holiday_type:'regularHoliday'};
  const easter=easterSunday(year);
  const movable={
    [shiftDate(easter,-3)]:['Maundy Thursday','regularHoliday'],
    [shiftDate(easter,-2)]:['Good Friday','regularHoliday'],
    [shiftDate(easter,-1)]:['Black Saturday','specialHoliday']
  }[date];
  return movable?{holiday_date:date,holiday_name:movable[0],holiday_type:movable[1]}:null;
}
function nationalHolidaysForYear(year){
  if(year===2026)return PH_HOLIDAYS_2026;
  const holidays=[];
  const daysInYear=(new Date(Date.UTC(year+1,0,1))-new Date(Date.UTC(year,0,1)))/86400000;
  for(let offset=0;offset<daysInYear;offset++){
    const date=shiftDate(formatYearDate(year,1,1),offset);
    const holiday=recurringHolidayForDate(date);
    if(holiday)holidays.push(holiday);
  }
  return holidays;
}
function holidayForDate(date){
  if(date.endsWith('-12-08'))return {holiday_date:date,holiday_name:'Feast of the Immaculate Conception of Mary',holiday_type:'specialHoliday'};
  const officialHoliday=PH_HOLIDAYS_2026.find(item=>item.holiday_date===date);
  if(officialHoliday)return officialHoliday;
  const savedHoliday=data.holidays.find(item=>item.holiday_date===date);
  if(savedHoliday)return savedHoliday;
  return recurringHolidayForDate(date);
}
function entryKind(entry){
  if(holidayForDate(entry.work_date)||entry.day_type==='auto')return autoKind(entry.work_date);
  return entry.day_type;
}
function overtimeHours(entry){return Math.max(0,Number(entry?.overtime_hours||0))}
function hourlyRate(){
  const paidHoursPerDay=Number(APP.user.paid_hours);
  return paidHoursPerDay>0?Number(APP.user.daily_rate)/paidHoursPerDay:0;
}
function overtimePay(entry){
  if(hourlyRate()<=0||overtimeHours(entry)<=0)return 0;
  return Math.round(overtimeHours(entry)*hourlyRate()*multiplier(entryKind(entry))*1.30*100)/100;
}
function autoKind(date){
  const holiday=holidayForDate(date);
  const weekday=new Date(date+'T12:00:00').toLocaleDateString('en-US',{weekday:'long'});
  const rest=weekday===APP.user.rest_day;
  if(holiday?.holiday_type==='regularHoliday')return rest?'regularHolidayRest':'regularHoliday';
  if(holiday?.holiday_type==='specialHoliday')return rest?'specialHolidayRest':'specialHoliday';
  if(holiday?.holiday_type==='specialWorking')return rest?'rest':'specialWorking';
  return rest?'rest':'regular';
}
function entryGrossPay(entry){
  return Math.round(paidHours(entry)*hourlyRate()*multiplier(entryKind(entry))*100)/100;
}
function timeInLateMinutes(entry){
  if(!entry?.time_in||!APP.user.duty_start)return 0;
  const toMinutes=time=>{const [hours,minutes]=time.split(':').map(Number);return hours*60+minutes};
  const scheduled=toMinutes(APP.user.duty_start);
  let actual=toMinutes(entry.time_in);
  if(actual<scheduled&&scheduled-actual>720)actual+=1440;
  return Math.max(0,actual-scheduled);
}
function lunchReturnLateMinutes(entry){
  if(!entry?.time_in||!entry?.lunch_out||!entry?.lunch_in)return 0;
  const toMinutes=time=>{const [hours,minutes]=time.split(':').map(Number);return hours*60+minutes};
  const lunchStart=toMinutes(entry.lunch_out);
  let lunchEnd=toMinutes(entry.lunch_in);
  if(lunchEnd<=lunchStart)lunchEnd+=1440;
  const allowedBreakMinutes=Number(entry.break_hours??APP.user.break_hours)*60;
  return Math.max(0,lunchEnd-lunchStart-allowedBreakMinutes);
}
function lateMinutes(entry){return timeInLateMinutes(entry)+lunchReturnLateMinutes(entry)}
function formatDuration(minutes){
  if(minutes<=0)return '—';
  return minutes<60?`${minutes} min`:`${Math.floor(minutes/60)}h ${minutes%60}m`;
}
function formatLateDetails(entry){
  const timeIn=timeInLateMinutes(entry),lunchReturn=lunchReturnLateMinutes(entry);
  return [timeIn?`In ${formatDuration(timeIn)}`:'',lunchReturn?`Lunch +${formatDuration(lunchReturn)}`:''].filter(Boolean).join(' / ')||'—';
}
function lateDeduction(entry){
  const paidHoursPerDay=Number(APP.user.paid_hours);
  if(paidHoursPerDay<=0)return 0;
  const deduction=lateMinutes(entry)*Number(APP.user.daily_rate)*multiplier(entryKind(entry))/(paidHoursPerDay*60);
  return Math.min(entryGrossPay(entry),Math.round(deduction*100)/100);
}
function entryPay(entry){return entryGrossPay(entry)-lateDeduction(entry)+overtimePay(entry)}
function findTodayEntry(){return data.attendance.find(entry=>entry.work_date===manilaDate())}
function canPunch(entry,kind){
  const started=Boolean(entry?.time_in),finished=Boolean(entry?.time_out);
  const onLunch=Boolean(entry?.lunch_out&&!entry?.lunch_in);
  const onCoffee=Boolean(entry?.coffee_out&&!entry?.coffee_in);
  if(kind==='in')return !started;
  if(kind==='lunchOut')return started&&!finished&&!onLunch&&!onCoffee&&!entry?.lunch_out;
  if(kind==='lunchIn')return started&&!finished&&onLunch;
  if(kind==='coffeeOut')return started&&!finished&&!onLunch&&!onCoffee&&!entry?.coffee_out;
  if(kind==='coffeeIn')return started&&!finished&&onCoffee;
  if(kind==='out')return started&&!finished&&!onLunch&&!onCoffee;
  return false;
}
function syncPunchCard(){
  const entry=findTodayEntry();
  const hasIn=Boolean(entry?.time_in),hasOut=Boolean(entry?.time_out);
  $('todayIn').textContent=entry?.time_in?formatTime12h(entry.time_in):'--:--';
  $('todayLunchOut').textContent=entry?.lunch_out?formatTime12h(entry.lunch_out):'--:--';
  $('todayLunchIn').textContent=entry?.lunch_in?formatTime12h(entry.lunch_in):'--:--';
  $('todayCoffeeOut').textContent=entry?.coffee_out?formatTime12h(entry.coffee_out):'--:--';
  $('todayCoffeeIn').textContent=entry?.coffee_in?formatTime12h(entry.coffee_in):'--:--';
  $('todayOut').textContent=entry?.time_out?formatTime12h(entry.time_out):'--:--';
  ['in','lunchOut','lunchIn','coffeeOut','coffeeIn','out'].forEach(kind=>{
    const ids={in:'punchIn',lunchOut:'lunchOut',lunchIn:'lunchIn',coffeeOut:'coffeeOut',coffeeIn:'coffeeIn',out:'punchOut'};
      $(ids[kind]).disabled=!canPunch(entry,kind)||(offlineMode&&!offlineStorageReady);
  });
  const onLunch=Boolean(entry?.lunch_out&&!entry?.lunch_in);
  const onCoffee=Boolean(entry?.coffee_out&&!entry?.coffee_in);
  const status=$('shiftStatus');
  status.classList.toggle('is-working',hasIn&&!hasOut);
  status.classList.toggle('is-complete',hasOut);
  status.textContent=hasOut?'Shift complete':onLunch?'On lunch break':onCoffee?'On coffee break':hasIn?'Clocked in':'Not clocked in';
  $('punchNote').textContent=offlineMode?offlineStorageReady?'Offline: punches are saved on this device and will sync when online.':'Connect once to prepare secure offline storage.':hasOut?'Your attendance for today is complete.':onLunch?'Remember to clock back in after lunch.':onCoffee?'Remember to clock back in after your coffee break.':hasIn?'You are on shift. Record each break and clock out when you finish.':'Time punches are recorded using Philippine time.';
}
function syncManualEntry(){
  const entry=data.attendance.find(record=>record.work_date===$('date').value);
  $('tin').value=entry?.time_in||'';
  $('tout').value=entry?.time_out||'';
  $('manualLunchOut').value=entry?.lunch_out||'';
  $('manualLunchIn').value=entry?.lunch_in||'';
  $('manualCoffeeOut').value=entry?.coffee_out||'';
  $('manualCoffeeIn').value=entry?.coffee_in||'';
  $('brk').value=entry?.break_hours??APP.user.break_hours;
  $('overtime').value=overtimeHours(entry).toFixed(overtimeHours(entry)%1?2:0);
  $('kind').value=entry?.day_type||'auto';
  $('notes').value=entry?.notes||'';
}
async function load(){
  let result;
  try{result=await api('load')}
  catch(error){
    if(isNetworkUnavailable(error)){await loadOfflineState();return false}
    throw error;
  }
  data=result;
  APP.user=result.user;
  APP.csrf=result.csrf;
  try{
    offlineSnapshotAttendance=data.attendance.slice();
    await saveOfflineSnapshot(offlineSnapshotAttendance);
    offlineStorageReady=true;
    for(const item of await readPendingAttendance())upsertAttendance(item.payload);
  }catch(error){
    offlineStorageReady=false;
    notify('Offline attendance storage is unavailable: '+error.message);
  }
  setOfflineMode(!navigator.onLine);
  renderProfile();
  $('date').value=manilaDate();
  $('month').value=manilaDate().slice(0,7);
  $('from').value=manilaDate().slice(0,8)+'01';
  $('to').value=manilaDate();
  $('rest').value=APP.user.rest_day;
  $('shiftSchedule').textContent=formatTime12h(APP.user.duty_start)+' – '+formatTime12h(APP.user.duty_end);
  $('slipSchedule').textContent=$('shiftSchedule').textContent;
  const deductions=result.deductions;
  $('sss').value=deductions.sss??500;
  $('philhealth').value=deductions.philhealth??125;
  $('pagibig').value=deductions.pagibig??100;
  $('hic').value=deductions.hic??50.9;
  $('tax').value=deductions.tax??0;
  $('other').value=deductions.other_deductions??0;
  syncManualEntry();
  render();
  calculatePayroll(false,false);
  return true;
}
async function loadOfflineState(){
  const snapshot=await readOfflineSnapshot();
  const pending=await readPendingAttendance();
  if(snapshot?.user)APP.user={...APP.user,...snapshot.user};
  offlineSnapshotAttendance=snapshot?.attendance||[];
  offlineStorageReady=Boolean(snapshot||pending.length);
  const records=new Map((snapshot?.attendance||[]).map(entry=>[entry.work_date,entry]));
  pending.forEach(item=>records.set(item.payload.work_date,item.payload));
  data={attendance:[...records.values()],holidays:[],deductions:{}};
  setOfflineMode(true);
  renderProfile();
  $('date').value=manilaDate();
  $('month').value=manilaDate().slice(0,7);
  $('from').value=manilaDate().slice(0,8)+'01';
  $('to').value=manilaDate();
  $('rest').value=APP.user.rest_day;
  $('shiftSchedule').textContent=formatTime12h(APP.user.duty_start)+' – '+formatTime12h(APP.user.duty_end);
  $('slipSchedule').textContent=$('shiftSchedule').textContent;
  syncManualEntry();
  render();
}
function upsertAttendance(entry){
  const index=data.attendance.findIndex(record=>record.work_date===entry.work_date);
  if(index<0)data.attendance.push(entry);
  else data.attendance[index]=entry;
}
function upsertOfflineSnapshot(entry){
  const index=offlineSnapshotAttendance.findIndex(record=>record.work_date===entry.work_date);
  if(index<0)offlineSnapshotAttendance.push(entry);
  else offlineSnapshotAttendance[index]=entry;
}
async function saveAttendanceRecord(payload){
  if(!navigator.onLine){
    await queueOfflineAttendance(payload);
    upsertAttendance(payload);
    setOfflineMode(true);
    return false;
  }
  try{
    await api('attendance',payload);
    upsertAttendance(payload);
    if(offlineStorageReady){
      try{
        upsertOfflineSnapshot(payload);
        await saveOfflineSnapshot(offlineSnapshotAttendance);
        await removePendingAttendance(payload.work_date);
      }catch(error){offlineStorageReady=false;notify('Attendance was sent, but its offline copy could not be updated: '+error.message)}
    }
    return true;
  }catch(error){
    if(!isNetworkUnavailable(error))throw error;
    await queueOfflineAttendance(payload);
    upsertAttendance(payload);
    setOfflineMode(true);
    return false;
  }
}
async function syncPendingAttendance(){
  if(!navigator.onLine||offlineSyncing||!offlineStorageReady)return 0;
  const pending=await readPendingAttendance();
  if(!pending.length)return 0;
  offlineSyncing=true;
  $('connectionLabel').textContent='Syncing attendance…';
  let synced=0;
  try{
    for(const item of pending){
      try{
        await api('attendance',item.payload);
        upsertOfflineSnapshot(item.payload);
        await saveOfflineSnapshot(offlineSnapshotAttendance);
        await removePendingAttendance(item.payload.work_date);
        synced++;
      }catch(error){
        if(isNetworkUnavailable(error)){setOfflineMode(true);break}
        throw error;
      }
    }
  }finally{
    offlineSyncing=false;
    await updatePendingIndicator();
  }
  return synced;
}
async function reconnectAndRefresh(){
  try{
    const synced=await syncPendingAttendance();
    const loaded=await load();
    if(synced&&loaded)notify(`${synced} offline attendance record${synced===1?'':'s'} synced.`);
  }catch(error){notify('Could not reconnect attendance: '+error.message)}
}
function render(){
  if(offlineMode){syncPunchCard();return}
  const records=data.attendance.filter(entry=>entry.work_date.startsWith($('month').value||'')).sort((a,b)=>b.work_date.localeCompare(a.work_date));
  renderSummary(records);
  $('count').textContent=records.length;
  $('rows').innerHTML=records.map(entry=>`<tr><td>${escapeHtml(entry.work_date)}</td><td>${escapeHtml(entry.time_in?formatTime12h(entry.time_in):'—')}</td><td>${escapeHtml(formatTimeRange(entry.lunch_out,entry.lunch_in))}</td><td>${escapeHtml(formatTimeRange(entry.coffee_out,entry.coffee_in))}</td><td>${escapeHtml(entry.time_out?formatTime12h(entry.time_out):'—')}</td><td>${paidHours(entry).toFixed(2)}</td><td>${overtimeHours(entry).toFixed(2)}</td><td>${escapeHtml(kindName(entryKind(entry)))}</td><td>${escapeHtml(formatLateDetails(entry))}</td><td>${peso(entryPay(entry))}</td><td><button class="secondary table-action" onclick="deleteRecord('${escapeHtml(entry.work_date)}')">Delete</button></td></tr>`).join('')||'<tr class="empty-row"><td colspan="11">No timecards for this month yet.</td></tr>';
  renderHolidayRows();
  renderHolidayCalendar();
  syncPunchCard();
}
function renderSummary(records){
  const hours=records.reduce((total,entry)=>total+paidHours(entry),0);
  const overtime=records.reduce((total,entry)=>total+overtimeHours(entry),0);
  const earnings=records.reduce((total,entry)=>total+entryPay(entry),0);
  const month=$('month').value;
  const period=month?new Intl.DateTimeFormat('en-PH',{month:'long',year:'numeric'}).format(new Date(month+'-01T12:00:00')):'all recorded months';
  $('summaryDays').textContent=String(records.length);
  $('summaryPeriod').textContent=period;
  document.querySelector('.dashboard-summary').setAttribute('aria-label','Attendance summary for '+period);
  $('summaryHours').textContent=hours.toFixed(2);
  $('summaryOvertime').textContent=overtime.toFixed(2);
  $('summaryPay').textContent=peso(earnings);
}
function renderProfile(){
  const user=APP.user;
  $('profileDisplayName').textContent=user.full_name;
  $('profileEmail').textContent=user.email;
  $('profileRate').textContent=peso(user.daily_rate)+' / day';
  $('profileSchedule').textContent=formatTime12h(user.duty_start)+' – '+formatTime12h(user.duty_end);
  $('profilePaidHours').textContent=Number(user.paid_hours)+' hrs';
  $('profileRestDay').textContent=user.rest_day;
  $('profileBreak').textContent=Number(user.break_hours)+' hr';
  $('headerInitial').textContent=user.full_name.trim().charAt(0).toUpperCase()||'?';
  $('profileInitial').textContent=$('headerInitial').textContent;
  const photo=user.profile_photo||'';
  const safePhoto=/^uploads\/avatars\/user_\d+_[a-f0-9]{32}\.(?:jpg|png|webp)$/.test(photo)?photo:'';
  ['headerPhoto','profilePhoto'].forEach(id=>{
    const image=$(id);
    image.hidden=!safePhoto;
    if(safePhoto)image.src=safePhoto;
  });
  $('headerInitial').hidden=Boolean(safePhoto);
  $('profileInitial').hidden=Boolean(safePhoto);
}
function renderHolidayRows(){
  const year=Number(calendarMonth.slice(0,4));
  const officialHolidays=nationalHolidaysForYear(year);
  const officialDates=new Set(officialHolidays.map(holiday=>holiday.holiday_date));
  const savedDates=new Set(data.holidays.map(holiday=>holiday.holiday_date));
  const listedHolidays=[...officialHolidays,...data.holidays.filter(holiday=>!officialDates.has(holiday.holiday_date))].sort((a,b)=>a.holiday_date.localeCompare(b.holiday_date));
  $('holidayRows').innerHTML=listedHolidays.map(holiday=>{
    const display=holidayForDate(holiday.holiday_date)||holiday;
    const removable=savedDates.has(holiday.holiday_date)&&(!officialDates.has(holiday.holiday_date)||year!==2026)&&!holiday.holiday_date.endsWith('-12-08');
    const remove=removable?` <button class="secondary table-action" onclick="deleteHoliday('${escapeHtml(holiday.holiday_date)}')">Remove override</button>`:'';
    const rate=Math.round(multiplier(display.holiday_type)*100);
    return `<p>${escapeHtml(display.holiday_date)} — ${escapeHtml(display.holiday_name)} (${escapeHtml(kindName(display.holiday_type))} · ${rate}%)${remove}</p>`;
  }).join('');
}
async function deleteRecord(date){
  if(!confirm('Delete this attendance record?'))return;
  await api('delete',{work_date:date});
  await load();
}
async function deleteHoliday(date){
  if(!confirm('Remove this holiday date?'))return;
  await api('holiday_delete',{holiday_date:date});
  await load();
}
async function savePunch(kind){
  const today=manilaDate(),entry=findTodayEntry(),currentTime=manilaTime();
  if(!canPunch(entry,kind))return;
  const fields={in:'time_in',lunchOut:'lunch_out',lunchIn:'lunch_in',coffeeOut:'coffee_out',coffeeIn:'coffee_in',out:'time_out'};
  const field=fields[kind];
  const buttonIds={in:'punchIn',lunchOut:'lunchOut',lunchIn:'lunchIn',coffeeOut:'coffeeOut',coffeeIn:'coffeeIn',out:'punchOut'};
  const button=$(buttonIds[kind]);
  button.disabled=true;
  try{
    const payload={
      work_date:today,
      time_in:entry?.time_in||null,
      time_out:entry?.time_out||null,
      lunch_out:entry?.lunch_out||null,
      lunch_in:entry?.lunch_in||null,
      coffee_out:entry?.coffee_out||null,
      coffee_in:entry?.coffee_in||null,
      break_hours:entry?.break_hours??APP.user.break_hours,
      overtime_hours:entry?.overtime_hours??0,
      day_type:entry?.day_type||'auto',
      notes:entry?.notes||''
    };
    payload[field]=currentTime;
    const savedOnline=await saveAttendanceRecord(payload);
    if(savedOnline)await load();
    else render();
    const messages={in:'You are clocked in.',lunchOut:'Lunch break started.',lunchIn:'You are back from lunch.',coffeeOut:'Coffee break started.',coffeeIn:'You are back from your coffee break.',out:'You are clocked out.'};
    notify(messages[kind]+(savedOnline?' Your timecard has been updated.':' Saved on this device; it will sync when you reconnect.'));
  }catch(error){
    syncPunchCard();
    notify(error.message);
  }
}

function activateTab(button){
  document.querySelectorAll('.tab').forEach(tab=>{
    const active=tab===button;
    tab.classList.toggle('active',active);
    tab.setAttribute('aria-selected',String(active));
    tab.tabIndex=active?0:-1;
  });
  document.querySelectorAll('.page').forEach(page=>{
    const active=page.id===button.dataset.tab;
    page.classList.toggle('active',active);
    page.setAttribute('aria-hidden',String(!active));
  });
}
document.querySelectorAll('.tab').forEach(button=>button.onclick=()=>activateTab(button));
document.querySelector('.tabs').addEventListener('keydown',event=>{
  if(!['ArrowRight','ArrowLeft','Home','End'].includes(event.key))return;
  event.preventDefault();
  const tabs=[...document.querySelectorAll('.tab')].filter(tab=>!tab.disabled);
  const current=tabs.indexOf(document.activeElement);
  const next=event.key==='Home'?tabs[0]:event.key==='End'?tabs[tabs.length-1]:tabs[(current+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length];
  activateTab(next);
  next.focus();
});
document.querySelectorAll('[data-open-tab]').forEach(link=>link.onclick=event=>{
  event.preventDefault();
  const tab=document.querySelector(`[data-tab="${link.dataset.openTab}"]`);
  if(tab.disabled){notify('Reconnect to use this section.');return}
  tab.click();
});
document.querySelector('[data-open-manual]').onclick=()=>{
  const manualEntry=document.querySelector('.manual-entry');
  manualEntry.open=true;
  manualEntry.querySelector('summary').focus();
  manualEntry.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});
};
$('month').onchange=render;
$('date').onchange=syncManualEntry;
$('profilePhotoInput').onchange=async event=>{
  const input=event.currentTarget,file=input.files[0];
  if(!file)return;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)){
    notify('Choose a JPG, PNG, or WebP image.');
    input.value='';
    return;
  }
  if(file.size>2*1024*1024){
    notify('The profile picture must be 2 MB or smaller.');
    input.value='';
    return;
  }
  input.disabled=true;
  try{
    const result=await uploadProfilePhoto(file);
    APP.user.profile_photo=result.profile_photo;
    renderProfile();
    notify('Profile picture updated.');
  }catch(error){notify(error.message)}
  finally{input.disabled=false;input.value=''}
};
[['punchIn','in'],['lunchOut','lunchOut'],['lunchIn','lunchIn'],['coffeeOut','coffeeOut'],['coffeeIn','coffeeIn'],['punchOut','out']].forEach(([id,kind])=>$(id).onclick=()=>savePunch(kind));
$('saveAtt').onclick=async()=>{
  const date=$('date').value,kind=$('kind').value;
  if(!date)return notify('Choose a work date first.');
  const payload={work_date:date,time_in:$('tin').value,time_out:$('tout').value,lunch_out:$('manualLunchOut').value,lunch_in:$('manualLunchIn').value,coffee_out:$('manualCoffeeOut').value,coffee_in:$('manualCoffeeIn').value,overtime_hours:$('overtime').value,break_hours:$('brk').value,day_type:kind,notes:$('notes').value};
  try{
    const savedOnline=await saveAttendanceRecord(payload);
    if(savedOnline)await load();
    else render();
    notify(savedOnline?'Attendance saved to your account.':'Attendance saved on this device; it will sync when you reconnect.');
  }
  catch(error){notify(error.message)}
};
$('retryOfflineSync').onclick=reconnectAndRefresh;
$('saveSettings').onclick=async()=>{
  try{
    await api('settings',{full_name:$('name').value,daily_rate:$('rate').value,paid_hours:$('paid').value,break_hours:$('defaultBreak').value,duty_start:$('start').value,duty_end:$('end').value,rest_day:$('rest').value});
    await load();
    notify('Settings saved.');
  }catch(error){notify(error.message)}
};
$('addHoliday').onclick=async()=>{
  try{await api('holiday',{holiday_date:$('hdate').value,holiday_name:$('hname').value,holiday_type:$('htype').value});await load();notify('Holiday added.')}
  catch(error){notify(error.message)}
};
let calendarMonth=manilaDate().slice(0,7)+'-01';
function renderHolidayCalendar(){
  const title=$('calendarTitle'),grid=$('holidayCalendar');
  if(!title||!grid)return;
  const first=new Date(calendarMonth+'T12:00:00');
  title.textContent=new Intl.DateTimeFormat('en-PH',{month:'long',year:'numeric'}).format(first);
  const year=first.getFullYear(),month=first.getMonth();
  const startOffset=new Date(year,month,1).getDay();
  const daysInMonth=new Date(year,month+1,0).getDate();
  const cells=[];
  for(let i=0;i<startOffset;i++)cells.push('<div class="calendar-empty"></div>');
  for(let day=1;day<=daysInMonth;day++){
    const date=`${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    const holiday=holidayForDate(date);
    const weekday=new Date(date+'T12:00:00').toLocaleDateString('en-US',{weekday:'long'});
    const isRestDay=weekday===APP.user.rest_day;
    const isToday=date===manilaDate();
    const holidayClass=holiday?' has-holiday '+({regularHoliday:'regular',specialHoliday:'special',specialWorking:'working'}[holiday.holiday_type]||'special'):'';
    const holidayKind=holiday?.holiday_type==='specialWorking'?'specialWorking':holiday?.holiday_type;
    const holidayRate=holiday?Math.round(multiplier(autoKind(date))*100):0;
    const holidayType=holiday?`${kindName(holidayKind)} · ${holidayRate}%`:'';
    const label=holiday?`${holiday.holiday_name} · ${holidayType}${isRestDay?' + Rest day':''}`:isRestDay?'Rest day':'Regular day';
    const safeLabel=escapeHtml(label);
    cells.push(`<button type="button" class="calendar-day${holidayClass}${isRestDay&&!holiday?' rest-day':''}${isToday?' today':''}" data-date="${date}" title="${safeLabel}" aria-label="${escapeHtml(date+' · '+label)}"><span>${day}</span><small>${safeLabel}</small></button>`);
  }
  grid.innerHTML=cells.join('');
  grid.querySelectorAll('.calendar-day').forEach(button=>button.onclick=()=>{
    $('hdate').value=button.dataset.date;
    if(button.classList.contains('regular'))$('htype').value='regularHoliday';
    if(button.classList.contains('special'))$('htype').value='specialHoliday';
  });
}
$('calendarPrev').onclick=()=>{const date=new Date(calendarMonth+'T12:00:00');date.setMonth(date.getMonth()-1);calendarMonth=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-01`;renderHolidayRows();renderHolidayCalendar()};
$('calendarNext').onclick=()=>{const date=new Date(calendarMonth+'T12:00:00');date.setMonth(date.getMonth()+1);calendarMonth=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-01`;renderHolidayRows();renderHolidayCalendar()};
$('from').onchange=()=>calculatePayroll(false);
$('to').onchange=()=>calculatePayroll(false);
['sss','philhealth','pagibig','hic','tax','other'].forEach(id=>$(id).oninput=()=>calculatePayroll(false,false));
$('saveDed').onclick=async()=>{
  try{await api('deductions',{sss:$('sss').value,philhealth:$('philhealth').value,pagibig:$('pagibig').value,hic:$('hic').value,tax:$('tax').value,other_deductions:$('other').value});notify('Deductions saved.')}
  catch(error){notify(error.message)}
};
function calculatePayroll(navigate=false,showError=true){
  const from=$('from').value,to=$('to').value;
  if(!from||!to||from>to){if(showError)notify('Check the payroll dates.');return false}
  const records=data.attendance.filter(entry=>entry.work_date>=from&&entry.work_date<=to);
  const sums={},kindHours={};let hours=0,lateDeduct=0,overtimeHoursTotal=0,overtimeEarnings=0;
  records.forEach(entry=>{
    const kind=entryKind(entry);
    sums[kind]=(sums[kind]||0)+entryGrossPay(entry);
    kindHours[kind]=(kindHours[kind]||0)+paidHours(entry);
    hours+=paidHours(entry);
    lateDeduct+=lateDeduction(entry);
    overtimeHoursTotal+=overtimeHours(entry);
    overtimeEarnings+=overtimePay(entry);
  });
  const gross=Object.values(sums).reduce((total,amount)=>total+amount,0);
  const deduct=['sss','philhealth','pagibig','hic','tax','other'].reduce((total,id)=>total+Number($(id).value||0),0);
  const totalDeduct=deduct+lateDeduct;
  pay={from,to,sums,kindHours,records,gross:gross+overtimeEarnings,deduct,lateDeduct,totalDeduct,net:gross+overtimeEarnings-totalDeduct,hours,overtimeHoursTotal,overtimeEarnings};
  $('gross').textContent=peso(pay.gross);
  $('lateDeductTotal').textContent=peso(lateDeduct);
  $('deductTotal').textContent=peso(deduct);
  $('net').textContent=peso(pay.net);
  $('hours').textContent=hours.toFixed(2);
  const lateIn=records.reduce((total,entry)=>total+timeInLateMinutes(entry),0);
  const lateLunch=records.reduce((total,entry)=>total+lunchReturnLateMinutes(entry),0);
  $('breakdown').innerHTML=(Object.entries(sums).map(([kind,amount])=>`<p>${escapeHtml(kindName(kind))}: <b>${peso(amount)}</b></p>`).join('')||'<p>No attendance records in this period.</p>')+`<p>Hourly rate (daily rate ÷ paid hours): <b>${peso(hourlyRate())} / hr</b></p><p>Regular paid hours: ${hours.toFixed(2)} hr</p><p>Overtime: ${overtimeHoursTotal.toFixed(2)} hr · 130% ordinary-day base (plus applicable day multiplier) <b>${peso(overtimeEarnings)}</b></p><p>Late Time In: ${lateIn?formatDuration(lateIn):'0 min'} · Late lunch return: ${lateLunch?formatDuration(lateLunch):'0 min'} <b>−${peso(lateDeduct)}</b></p>`;
  renderSlip();
  if(navigate)document.querySelector('[data-tab="payslip"]').click();
  return true;
}
$('calc').onclick=()=>calculatePayroll(true);
function renderSlip(){
  if(!pay)return;
  $('pname').textContent=APP.user.full_name;
  $('pperiod').textContent=pay.from+' to '+pay.to;
  $('ppayrollStatus').textContent=pay.records.length?'Prepared payroll':'No attendance in period';
  $('ppayrollStatusBadge').textContent=pay.records.length?'Verified payroll':'Awaiting attendance';
  $('pissued').textContent=new Intl.DateTimeFormat('en-PH',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date());
  $('pquickGross').textContent=peso(pay.gross);
  $('pquickDeduct').textContent=peso(pay.totalDeduct);
  $('pquickNet').textContent=peso(pay.net);
  const earningHeader='<div class="payslip-table payslip-table-header"><span>Earning</span><span>Hour</span><span>Amount</span></div>';
  const earningRows=Object.entries(pay.sums).map(([kind,amount])=>`<div class="payslip-table payslip-table-row"><span>${escapeHtml(kindName(kind))} (${Math.round(multiplier(kind)*100)}%)</span><b>${(pay.kindHours[kind]||0).toFixed(2)}</b><b>${peso(amount)}</b></div>`).join('');
  const overtimeRow=`<div class="payslip-table payslip-table-row"><span>Overtime (${Math.round(130)}% base)</span><b>${pay.overtimeHoursTotal.toFixed(2)}</b><b>${peso(pay.overtimeEarnings)}</b></div>`;
  $('pearn').innerHTML=earningHeader+earningRows+overtimeRow+`<div class="sliprow"><span>Hourly rate (${peso(APP.user.daily_rate)} ÷ ${Number(APP.user.paid_hours)} hrs)</span><b>${peso(hourlyRate())} / hr</b></div><div class="sliprow"><span>Total regular paid hours</span><b>${pay.hours.toFixed(2)} hr</b></div>`;
  const sortedRecords=pay.records.slice().sort((a,b)=>a.work_date.localeCompare(b.work_date));
  const workDateHeader='<div class="payslip-table payslip-table-header"><span>Work date</span><span>Hour</span><span>Amount</span></div>';
  $('pdays').innerHTML=workDateHeader+sortedRecords.map(entry=>{
    const kind=entryKind(entry),holiday=holidayForDate(entry.work_date);
    const label=holiday?`${holiday.holiday_name} · ${kindName(kind)}`:kindName(kind);
    const totalHours=paidHours(entry)+overtimeHours(entry);
    return `<div class="payslip-table payslip-table-row"><span>${escapeHtml(entry.work_date)} · ${escapeHtml(label)} (${Math.round(multiplier(kind)*100)}%)</span><b>${totalHours.toFixed(2)}</b><b>${peso(entryGrossPay(entry)+overtimePay(entry))}</b></div>`;
  }).join('')||'<p class="hint">No saved attendance for this payroll period.</p>';
  const hasSpecialHoliday=sortedRecords.some(entry=>['specialHoliday','specialHolidayRest'].includes(entryKind(entry)));
  $('specialHolidayNote').textContent=hasSpecialHoliday?'Special non-working holiday pay is 130% of the daily rate (100% base + 30% premium) for up to 8 hours worked. If it falls on a rest day, the applicable rate is 150%. Holiday pay eligibility and company policy may vary.':'';
  $('pgross').textContent=peso(pay.gross);
  const deductions=[['SSS','sss'],['PhilHealth','philhealth'],['Pag-IBIG','pagibig'],['HIC','hic'],['Tax','tax'],['Other','other']];
  $('pdeduct').innerHTML=deductions.map(([name,id])=>`<div class="sliprow"><span>${name}</span><b>${peso($(id).value)}</b></div>`).join('')+`<div class="sliprow"><span>Late deduction (Time In + lunch return)</span><b>${peso(pay.lateDeduct)}</b></div>`;
  $('ptotal').textContent=peso(pay.totalDeduct);
  $('pnet').textContent=peso(pay.net);
}
updateClock();
setInterval(updateClock,1000);
registerOfflineWorker();
window.addEventListener('offline',()=>setOfflineMode(true));
window.addEventListener('online',reconnectAndRefresh);
document.querySelector('.logout').addEventListener('click',async event=>{
  event.preventDefault();
  if(!navigator.onLine){notify('Reconnect to the internet before logging out.');return}
  try{
    await api('load');
    await syncPendingAttendance();
    const pending=offlineStorageReady?await readPendingAttendance():[];
    if(pending.length&&!confirm(`${pending.length} attendance record${pending.length===1?' is':'s are'} still waiting to sync. They will remain on this device for your next sign-in. Log out anyway?`))return;
    await caches.delete('my-timecard-private-page-v1');
    location.assign('logout.php');
  }catch(error){notify('Could not safely finish logout: '+error.message)}
});
(async()=>{
  try{
    const loaded=await load();
    if(loaded&&navigator.onLine){
      const synced=await syncPendingAttendance();
      if(synced)await load();
    }
  }catch(error){notify('Could not load your account data: '+error.message)}
})();
