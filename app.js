const $ = selector => document.querySelector(selector);
const chapters = [
  {title:'唤醒声波',en:'AWAKEN THE WAVE',verb:'长按唤醒',help:'按住圆环，感受低音逐渐浮现',icon:'◎'},
  {title:'拨动时流',en:'BEND THE TEMPO',verb:'左右拖动',help:'拖动圆环改变速度 · 方向键微调',icon:'↔'},
  {title:'捕捉重拍',en:'CATCH THE BEAT',verb:'跟拍四次',help:'启动后，跟随圆环的闪动点按四次',icon:'✦'},
  {title:'回声盲听',en:'THE BLIND ECHO',verb:'交换回声',help:'聆听两段匿名调配，选择喜欢的一段',icon:'⇄'}
];
const fieldNames={instrument:'音色',bpm:'速度',meter:'拍号',accent:'重拍力度',bass:'低音比例'};
const prefix='echo-atlas:play:v1:';
const player=new SamplePlayer();
const canvas=$('#terrain');
const context=canvas.getContext('2d');
const gesture=$('#gesture');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let unit=0, version='A', track='moonlight', request=0, playing=null;
let mix, completed, blind, lastComparison, hold, drag, rhythm, beat=0;
let session, memory=new Map(), storageError=false;
const values=()=>mix[version];

function newTake(){
  mix={
    A:{instrument:'piano',bpm:60,meter:4,accent:20,bass:35},
    B:{instrument:'harp',bpm:60,meter:4,accent:20,bass:35}
  };
  unit=0;
  track='moonlight';
  version='A';
  completed=new Set();
  blind=null;
  lastComparison=null;
  session=null;
}

function snapshot(){
  return structuredClone({track,title:tracks[track].title,unit:unit+1,version,mix,completed:[...completed].map(n=>n+1),
    comparison:lastComparison,muted:player.muted});
}

function save(){
  session.updatedAt=new Date().toISOString();
  session.final=snapshot();
  memory.set(session.id,session);
  try{localStorage.setItem(prefix+session.id,JSON.stringify(session));}
  catch{storageError=true;$('#scene-status').textContent='存储空间不可用，请导出记录';}
  updateCount();
}

function log(type, detail={}){
  const timestamp=new Date().toISOString();
  session??={id:crypto.randomUUID?.()??`${Date.now()}-${Math.random()}`,startedAt:timestamp,events:[]};
  session.events.push({type,timestamp,...detail,state:snapshot()});
  save();
}

function records(){
  const found=new Map(memory);
  try{
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i);
      if(!key?.startsWith(prefix))continue;
      try{
        const row=JSON.parse(localStorage.getItem(key));
        if(row?.id && Array.isArray(row.events))found.set(row.id,row);
      }catch{}
    }
  }catch{storageError=true;}
  return [...found.values()].sort((a,b)=>b.startedAt.localeCompare(a.startedAt));
}

function updateCount(){
  $('#log-count').textContent=records().length;
}

function finishUnit(detail){
  completed.add(unit);
  log('unit_completed',detail);
  renderChapters();
}

function renderChapters(){
  const old=document.activeElement?.dataset.unit;
  $('#chapters').replaceChildren(...chapters.map((chapter,i)=>{
    const button=document.createElement('button');
    button.className='unit';
    button.dataset.unit=i;
    button.style.setProperty('--unit',terrains[i].color);
    button.setAttribute('aria-current',String(i===unit));
    const thumb=document.createElement('canvas');
    thumb.width=88;
    thumb.height=84;
    thumb.setAttribute('aria-hidden','true');
    drawTerrain(thumb.getContext('2d'),88,84,i,0,.36);
    const label=document.createElement('span');
    label.innerHTML=`<strong>${chapter.title}</strong><small>0${i+1} · ${chapter.en.split(' ').at(-1)}</small>`;
    const indicator=document.createElement('b');
    indicator.textContent=completed.has(i)?'✓':i===unit?'●':'↗';
    button.append(thumb,label,indicator);
    return button;
  }));
  if(old!==undefined)document.querySelector(`[data-unit="${old}"]`)?.focus();
  $('#progress').textContent=`已完成 ${completed.size} / 4`;
}

function updateControls(){
  const settings=values();
  $('#track').value=track;
  for(const [field,value] of Object.entries(settings)){
    $(`#${field}`).value=value;
    const out=$(`#${field}-out`);
    if(out)out.textContent=`${value}${field==='bpm'?' BPM':'%'}`;
  }
  for(const button of document.querySelectorAll('[data-version]')){
    button.setAttribute('aria-pressed',String(button.dataset.version===version));
  }
  if(unit===0)$('#scene-metric').textContent=`低音 ${settings.bass}%`;
  if(unit===1)$('#scene-metric').textContent=`${settings.bpm} BPM`;
  if(unit===2)$('#scene-metric').textContent=`${rhythm?.taps.length??0} / 4 次`;
  if(unit===3)$('#scene-metric').textContent=blind?.result?'已记录偏好':'匿名对比';
}

function renderBlind(){
  const panel=$('#blind');
  if(unit!==3)return;
  if(!blind){
    panel.innerHTML='<p>先在任一场景调配 A / B。开始盲听时，两版会随机编号。</p><button class="outline" id="blind-start">开始盲听</button>';
  }else if(!blind.result){
    panel.innerHTML=`<div class="versions"><button data-sample="0" aria-pressed="${blind.selected===0}">片段 1</button><button data-sample="1" aria-pressed="${blind.selected===1}">片段 2</button></div>
      <p>${blind.heard.size===2?'两段均已试听。选择偏好以揭晓版本。':'按播放试听两段片段。'}</p>
      <div class="versions"><button data-prefer="0" ${blind.heard.size<2?'disabled':''}>偏好 1</button><button data-prefer="1" ${blind.heard.size<2?'disabled':''}>偏好 2</button><button data-prefer="tie" ${blind.heard.size<2?'disabled':''}>无偏好</button></div>`;
  }else{
    const {choice,order}=blind.result;
    panel.innerHTML=`<p>片段 1 对应版本 ${order[0]}<br>片段 2 对应版本 ${order[1]}</p><p>${choice==='tie'?'已记录：无偏好':`已记录偏好：版本 ${choice}`}</p><button class="outline" id="blind-start">再比一次</button>`;
  }
}

function render(){
  const chapter=chapters[unit];
  $('#chapter').textContent=`0${unit+1} / 04`;
  $('#scene-title').textContent=chapter.title;
  $('#scene-en').textContent=chapter.en;
  $('#gesture-icon').textContent=chapter.icon;
  $('#gesture').setAttribute('aria-label',chapter.verb);
  $('#gesture-label').textContent=chapter.verb;
  $('#gesture-help').textContent=chapter.help;
  $('.scene').style.setProperty('--scene',terrains[unit].color);
  $('#scene-status').textContent='准备就绪';
  $('#mix-options').hidden=unit===3;
  $('#blind').hidden=unit!==3;
  renderBlind();
  renderChapters();
  updateControls();
}

function setPlayback(status){
  $('.scene').classList.toggle('playing',status==='playing');
  $('#live-label').textContent={playing:'播放中',loading:'加载音色',idle:'等待播放'}[status];
  $('#play').textContent={playing:'■　停止试听',loading:'×　取消加载',idle:'▶　播放试听'}[status];
}

function stop(reason='user'){
  request++;
  player.stop();
  clearTimeout(playing?.heardTimer);
  if(playing?.started)log('playback_stopped',{reason,durationMs:Math.round(performance.now()-playing.started),sample:playing.sample});
  playing=null;
  setPlayback('idle');
}

async function listen(){
  if(playing?.started)return true;
  if(unit===3 && (!blind||blind.result))startBlind();
  const token=++request;
  const sample=unit===3?blind.selected:null;
  const id=sample===null?version:blind.order[sample];
  const current={sample,id};
  playing=current;
  setPlayback('loading');
  log('playback_requested',{sample,version:id});
  try{
    const started=await player.start(tracks[track],mix[id],strong=>{beat=strong?1:.52;});
    if(token!==request||!started)return false;
    current.started=performance.now();
    setPlayback('playing');
    log('playback_started',{sample,version:id});
    if(sample!==null){
      const markHeard=()=>{
        if(playing!==current)return;
        if(player.muted){current.heardTimer=setTimeout(markHeard,1800);return;}
        blind.heard.add(sample);
        log('blind_sample_heard',{sample});
        renderBlind();
      };
      current.heardTimer=setTimeout(markHeard,1800);
    }
    return true;
  }catch{
    if(token!==request)return false;
    playing=null;
    setPlayback('idle');
    log('playback_error',{sample,version:id});
    $('#scene-status').textContent='音频加载失败，请重试';
    return false;
  }
}

function changeField(field,value,commit=true){
  const settings=values();
  settings[field]=value;
  updateControls();
  if(playing?.id===version){
    if(field==='bass')player.updateBass(value);
    if(field==='instrument'){
      player.updateInstrument(value).catch(()=>{
        if(playing?.id===version){
          stop('instrument_error');
          log('playback_error',{field,value});
          $('#scene-status').textContent='音色加载失败，请重新试听';
        }
      });
    }
  }
  if(commit)log('parameter_changed',{field,value});
}

function startBlind(){
  stop('blind_start');
  blind={order:Math.random()<.5?['A','B']:['B','A'],selected:0,heard:new Set(),result:null};
  log('blind_started');
  renderBlind();
  updateControls();
}

function switchSample(index){
  if(!blind||blind.result)return;
  stop('sample_switch');
  blind.selected=index;
  log('blind_sample_selected',{sample:index});
  renderBlind();
  listen();
}

function prefer(index){
  if(!blind||blind.result||blind.heard.size!==2)return;
  stop('blind_result');
  blind.result={choice:index==='tie'?'tie':blind.order[Number(index)],order:[...blind.order]};
  lastComparison={...blind.result,track,versions:structuredClone(mix)};
  finishUnit({result:lastComparison});
  $('#scene-status').textContent='偏好已记录';
  renderBlind();
  updateControls();
}

function endHold(){
  if(!hold)return;
  const action=hold;
  hold=null;
  gesture.style.setProperty('--charge','0%');
  const elapsed=Math.min(2200,Math.round(performance.now()-action.start));
  if(values().bass!==action.initial)log('parameter_changed',{field:'bass',value:values().bass,source:'hold'});
  if(elapsed>=2100){
    finishUnit({durationMs:elapsed,bass:values().bass});
    $('#scene-status').textContent='声波已唤醒';
  }else{
    log('hold_released',{durationMs:elapsed});
    $('#scene-status').textContent='继续长按可完成场景';
  }
}

function endDrag(){
  if(!drag)return;
  const action=drag;
  drag=null;
  if(values().bpm!==action.initial){
    log('parameter_changed',{field:'bpm',value:values().bpm,source:'drag'});
    finishUnit({fromBpm:action.initial,toBpm:values().bpm});
    $('#scene-status').textContent='速度变化已记录';
  }
}

async function tapRhythm(){
  if(!rhythm){
    const action={start:null,taps:[],interval:60000/values().bpm};
    rhythm=action;
    const ready=playing?.started||await listen();
    if(rhythm!==action)return;
    if(!ready){rhythm=null;return;}
    action.start=performance.now()+action.interval;
    $('#scene-status').textContent='等待圆环闪动';
    log('rhythm_started',{bpm:values().bpm});
    return;
  }
  if(rhythm.start===null)return;
  const now=performance.now();
  if(now<rhythm.start-rhythm.interval*.35)return;
  const nearest=Math.max(0,Math.round((now-rhythm.start)/rhythm.interval));
  if(rhythm.taps.at(-1)?.beat===nearest)return;
  const offset=Math.round(now-rhythm.start-nearest*rhythm.interval);
  rhythm.taps.push({beat:nearest,offsetMs:offset});
  log('rhythm_tap',{beat:nearest,offsetMs:offset});
  updateControls();
  if(rhythm.taps.length<4){
    $('#scene-status').textContent=`已捕捉 ${rhythm.taps.length} 次节拍`;
    return;
  }
  const taps=rhythm.taps;
  const score=Math.max(0,Math.round(100-200*taps.reduce((sum,tap)=>sum+Math.abs(tap.offsetMs),0)/taps.length/rhythm.interval));
  rhythm=null;
  gesture.style.setProperty('--charge','0%');
  changeField('accent',Math.round(score*.6));
  finishUnit({taps,score});
  $('#scene-status').textContent=`跟拍得分 ${score} / 100 · 已写入重拍力度`;
  $('#scene-metric').textContent='4 / 4 次';
}

function closeGesture(){
  endHold();
  endDrag();
  if(rhythm){
    log('rhythm_interrupted',{taps:rhythm.taps});
    rhythm=null;
    gesture.style.setProperty('--charge','0%');
  }
}

function animate(now){
  requestAnimationFrame(animate);
  if(hold){
    const progress=Math.min(1,(now-hold.start)/2200);
    gesture.style.setProperty('--charge',`${progress*100}%`);
    changeField('bass',Math.round(hold.initial+(65-hold.initial)*progress),false);
    if(progress===1)endHold();
  }
  if(rhythm?.start!==null && rhythm?.start!==undefined && now>=rhythm.start){
    const phase=(now-rhythm.start)%rhythm.interval/rhythm.interval;
    gesture.style.setProperty('--charge',`${phase<.19?100:Math.round(phase*66)}%`);
    beat=Math.max(beat,phase<.19?.7:0);
  }
  if(now-(animate.last??0)<32)return;
  animate.last=now;
  const bounds=canvas.getBoundingClientRect();
  const scale=Math.min(devicePixelRatio,1.7);
  const w=Math.round(bounds.width*scale),h=Math.round(bounds.height*scale);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  context.setTransform(scale,0,0,scale,0,0);
  const energy=unit===1?values().bpm/108:unit===2?values().accent/60:unit===3?.42:values().bass/65;
  drawTerrain(context,bounds.width,bounds.height,unit,reduced.matches?0:now/1800,energy,reduced.matches?0:beat);
  beat*=.8;
}

function startHold(){
  if(hold)return;
  hold={start:performance.now(),initial:values().bass};
  log('hold_started');
  if(!playing)listen();
}

gesture.addEventListener('pointerdown',event=>{
  if(event.button!==0||!event.isPrimary||unit>1)return;
  gesture.setPointerCapture(event.pointerId);
  if(unit===0)startHold();
  if(unit===1){
    drag={x:event.clientX,initial:values().bpm};
    log('drag_started');
    if(!playing)listen();
  }
});
gesture.addEventListener('pointermove',event=>{
  if(!drag||!gesture.hasPointerCapture(event.pointerId))return;
  changeField('bpm',Math.min(108,Math.max(40,drag.initial+Math.round((event.clientX-drag.x)/2))),false);
});
for(const name of ['pointerup','pointercancel','lostpointercapture']){
  gesture.addEventListener(name,()=>{endHold();endDrag();});
}
gesture.addEventListener('keydown',event=>{
  if(unit===0&&[' ','Enter'].includes(event.key)){
    event.preventDefault();
    if(!event.repeat)startHold();
  }
  if(unit===1&&['ArrowLeft','ArrowRight'].includes(event.key)){
    event.preventDefault();
    const bpm=Math.min(108,Math.max(40,values().bpm+(event.key==='ArrowRight'?2:-2)));
    if(bpm===values().bpm)return;
    changeField('bpm',bpm);
    if(!playing)listen();
    finishUnit({toBpm:bpm,source:'keyboard'});
    $('#scene-status').textContent='速度变化已记录';
  }
});
gesture.addEventListener('keyup',event=>{
  if(unit===0&&[' ','Enter'].includes(event.key)){event.preventDefault();endHold();}
});
gesture.addEventListener('blur',endHold);
gesture.addEventListener('click',()=>{
  if(unit===2)tapRhythm();
  if(unit===3){
    if(!blind||blind.result){startBlind();listen();}
    else switchSample(1-blind.selected);
  }
});

$('#chapters').addEventListener('click',event=>{
  const button=event.target.closest('[data-unit]');
  if(!button||Number(button.dataset.unit)===unit)return;
  closeGesture();
  stop('chapter_switch');
  if(unit===3)blind=null;
  unit=Number(button.dataset.unit);
  log('unit_entered');
  render();
});
$('#blind').addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button)return;
  if(button.id==='blind-start')startBlind();
  if(button.dataset.sample!==undefined)switchSample(Number(button.dataset.sample));
  if(button.dataset.prefer!==undefined)prefer(button.dataset.prefer);
});
$('.versions').addEventListener('click',event=>{
  const target=event.target.closest('[data-version]')?.dataset.version;
  if(!target||target===version)return;
  closeGesture();
  const resume=Boolean(playing);
  stop('version_switch');
  version=target;
  log('version_selected');
  updateControls();
  if(resume)listen();
});
$('#track').addEventListener('change',event=>{
  closeGesture();
  const resume=unit!==3&&Boolean(playing);
  stop('track_switch');
  track=event.target.value;
  blind=null;
  log('track_selected');
  renderBlind();
  updateControls();
  if(resume)listen();
});
for(const field of Object.keys(fieldNames)){
  const input=$(`#${field}`);
  const read=()=>field==='instrument'?input.value:Number(input.value);
  if(input.type==='range'){
    input.addEventListener('input',()=>changeField(field,read(),false));
    input.addEventListener('change',()=>log('parameter_changed',{field,value:read()}));
  }else input.addEventListener('change',()=>changeField(field,read()));
}
$('#play').addEventListener('click',()=>{
  if(playing){closeGesture();stop();}
  else listen();
});
$('#mute').addEventListener('click',()=>{
  player.setMuted(!player.muted);
  $('#mute').textContent=player.muted?'◖ 音频静音':'◖ 音频开启';
  $('#mute').setAttribute('aria-pressed',String(player.muted));
  log('mute_changed',{muted:player.muted});
});

const eventNames={
  playback_requested:'请求试听',playback_started:'开始播放',playback_stopped:'结束播放',playback_error:'播放失败',
  parameter_changed:'调整参数',track_selected:'切换曲目',version_selected:'切换版本',unit_entered:'进入场景',
  unit_completed:'完成场景',hold_started:'开始长按',hold_released:'松开圆环',drag_started:'开始拖动',
  rhythm_started:'开始跟拍',rhythm_tap:'点按节拍',rhythm_interrupted:'中断跟拍',blind_started:'开始盲听',
  blind_sample_selected:'切换盲听片段',blind_sample_heard:'已试听片段',mute_changed:'切换静音',session_ended:'结束本局'
};
const formatValue=(field,value)=>field==='instrument'?instruments[value]?.[0]??value:field==='bpm'?`${value} BPM`:field==='meter'?`${value}/4`:`${value}%`;
function showRecords(){
  const stored=records();
  $('#export').disabled=!stored.length;
  $('#storage-status').textContent=storageError?'本地存储不可用。请导出本次记录。':'';
  const list=$('#records');
  list.replaceChildren();
  if(!stored.length){
    list.textContent='还没有游玩记录。试听、调参或探索场景后会自动保存。';
    return;
  }
  for(const row of stored){
    const details=document.createElement('details');
    const summary=document.createElement('summary');
    summary.textContent=`${new Date(row.startedAt).toLocaleString('zh-CN')} · ${row.final.title} · ${row.events.length} 项操作`;
    const result=document.createElement('p');
    result.className='record-result';
    const versions=['A','B'].map(id=>`${id}：${Object.entries(row.final.mix[id]).map(([field,value])=>formatValue(field,value)).join(' / ')}`);
    const comparison=row.final.comparison;
    result.textContent=`已完成 ${row.final.completed.length}/4 · ${versions.join('　')} ${comparison?`· 盲听偏好 ${comparison.choice==='tie'?'无偏好':comparison.choice}`:''}`;
    const events=document.createElement('ol');
    for(const event of row.events){
      const item=document.createElement('li');
      const value=event.field?` · ${fieldNames[event.field]} ${formatValue(event.field,event.value)}`:'';
      const score=event.score===undefined?'':` · ${event.score} 分`;
      const choice=event.result?.choice?` · ${event.result.choice==='tie'?'无偏好':`选择版本 ${event.result.choice}`}`:'';
      item.textContent=`${new Date(event.timestamp).toLocaleTimeString('zh-CN')} · ${chapters[event.state.unit-1].title} · ${eventNames[event.type]??event.type}${value}${score}${choice}`;
      events.append(item);
    }
    details.append(summary,result,events);
    list.append(details);
  }
}

$('#open-log').addEventListener('click',()=>{
  closeGesture();
  showRecords();
  $('#archive').showModal();
});
$('#close-log').addEventListener('click',()=>$('#archive').close());
$('#restart').addEventListener('click',()=>{
  closeGesture();
  stop('new_session');
  if(session)log('session_ended');
  newTake();
  render();
  $('#archive').close();
});
$('#export').addEventListener('click',()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify({schemaVersion:1,exportedAt:new Date().toISOString(),sessions:records()},null,2)],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;
  link.download='echo-atlas-play-history.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
});
window.addEventListener('pagehide',()=>{
  closeGesture();
  stop('page_hidden');
  if(session)log('session_ended');
});
window.addEventListener('storage',updateCount);

$('#track').replaceChildren(...Object.entries(tracks).map(([key,data])=>new Option(data.title,key)));
$('#instrument').replaceChildren(...Object.entries(instruments).map(([key,[label]])=>new Option(label,key)));
newTake();
render();
updateCount();
requestAnimationFrame(animate);
