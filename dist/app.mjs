import {canonicalBaseline,evaluateFixtures} from './core/baseline.mjs';
import {normalizeScenario} from './core/model.mjs';
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(v,d=2)=>v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const data={};let baseline,worker,busy=false,request=0,timer,started=0,pending=null,last=null,history=[],source='template',view='grid',checkOutcome=null;
const fingerprint=s=>JSON.stringify(s);
function draft(){
 const [a,b]=$('rivalry').value.split('|'),round=Number($('rivalry-round').value),cap=$('caps').value;
 const closures=[];if($('closure-coqu').checked)closures.push({team_id:'COQU',round:7});if($('closure-huac').checked)closures.push({team_id:'HUAC',round:4});
 return normalizeScenario(data,{lambda:Number($('lambda').value),noThree:$('no-three').checked,endpoints:$('endpoints').checked,caps:cap!=='off',homeCap:cap==='off'?1:Number(cap),awayCap:cap==='off'?1:Number(cap),pins:round?[{team_ids:[a,b],round}]:[],closures});
}
function scenario(){return last?.scenario??draft();}
const team=id=>data.teams.find(t=>t.id===id),name=id=>team(id)?.name??id;
const pairMatch=(f,pair)=>pair.includes(f.home)&&pair.includes(f.away);
function metrics(){
 const s=scenario(),b=evaluateFixtures(data,baseline.fixtures,s),o=last?.result?.validation??null;
 return {s,b,o};
}
function showStatus(title,detail,kind='',symbol='○'){
 const box=$('run-status');box.className='run-status '+kind;
 box.innerHTML=`<span class="status-symbol" aria-hidden="true">${symbol}</span><div><strong>${esc(title)}</strong><p>${esc(detail)}</p></div>`;
}
function render(){
 const {s,b,o}=metrics();
 $('rivalry-name').textContent=$('rivalry').value.split('|').map(name).join(' vs ');
 $('stale').hidden=!last||fingerprint(draft())===fingerprint(last.scenario);
 const status=last?.result;
 if(!busy){
  if(!last)showStatus('Start with the template. Then optimize.','Your baseline is ready. No optimization has run yet.');
  else if(status?.hasPrimal){
   const optimal=status.status==='optimal',gap=status.relativeGap;
   showStatus(optimal?'Optimal schedule · independently checked':'Valid schedule · not yet proven best',`${fmt(status.wallSeconds,1)} s solve · ${gap===null?'bound unavailable':fmt(gap*100,2)+'% optimality gap'} · λ = ${s.lambda}${status.warmStartUsed?(status.startingSchedule?.source==='constructed'?' · computed feasible start used':' · checked prior schedule used as a warm start'):''}`,optimal?'':'warning',optimal?'✓':'◷');
  }else if(status?.status==='infeasible')showStatus('No schedule satisfies these rules.','The solver proved this scenario infeasible. Relax a request or venue rule and try again.','error','!');
  else if(status)showStatus('No feasible schedule found within the budget.','This is not a proof of infeasibility. Increase the budget or relax the selected rules.','warning','◷');
 }
 const specs=[['Attractiveness',o?.attractiveness,b.attractiveness,2,'points','Higher favors desirable late matches'],['Team breaks',o?.breaks,b.breaks,0,'','HH and AA transitions, summed by team'],['Travel proxy',o?.travel?.combinedPolicyProxyKm,b.travel.combinedPolicyProxyKm,0,'km','Under the stated combined-trip policy'],['Weighted score',o?.objective,b.objective,2,'','Attractiveness − '+s.lambda+' × breaks']];
 $('metrics').innerHTML=specs.map(([label,value,base,d,unit,caption])=>`<article class="metric${label==='Weighted score'?' emphasis':''}"><p class="metric-label">${label}</p><div class="metric-number">${value==null?'—':fmt(value,d)}${value!=null&&unit?`<small>${unit}</small>`:''}</div><p class="metric-baseline">Template ${fmt(base,d)}${unit?' '+unit:''}</p><p class="metric-caption">${caption}</p></article>`).join('');
 const violations=b.policyViolations.map(message=>{for(const t of data.teams)message=message.replace(t.id,t.name);return message;});
 $('baseline-policy').className='policy-notice'+(b.policyValid?' good':'');
 $('baseline-policy').innerHTML=b.policyValid?'<strong>Template satisfies the selected rules.</strong> Both schedules can be compared under the same requirements.':`<strong>Template has ${violations.length} rule violation${violations.length===1?'':'s'}.</strong> ${esc(violations.join('; '))}. It is a descriptive reference, not a feasible alternative.`;
 $('show-optimized').disabled=!o;$('export').disabled=!last;
 if(source==='optimized'&&!o)source='template';
 for(const v of ['template','optimized'])$('show-'+v).setAttribute('aria-pressed',String(v===source));
 $('schedule-title').textContent=source==='optimized'?'Optimized schedule':'Seeded template schedule';
 const current=source==='optimized'?o:b,pair=$('rivalry').value.split('|'),rivalry=current.fixtures.find(f=>pairMatch(f,pair));
 $('rivalry-summary').textContent=`${pair[0]} / ${pair[1]} · round ${rivalry?.round??'—'}`;
 const format=`${current.fixtures.length}/45 matches · every pair once · one game per club each round`;
 $('schedule-validation').textContent=format+(source==='optimized'?' · independently checked':'');
 $('schedule').innerHTML=view==='grid'?grid(current):rounds(current,pair);
 $('view-grid').setAttribute('aria-pressed',String(view==='grid'));$('view-rounds').setAttribute('aria-pressed',String(view==='rounds'));
 const hh=current.teamMetrics.reduce((v,t)=>v+t.homeBreaks,0),aa=current.teamMetrics.reduce((v,t)=>v+t.awayBreaks,0);
 $('rule-summary').innerHTML=`<span class="rule-chip">${hh} HH breaks</span><span class="rule-chip">${aa} AA breaks</span><span class="rule-chip">4 or 5 home games each</span><span class="rule-chip">${s.noThree?'No HHH / AAA required':'HHH / AAA allowed'}</span><span class="rule-chip">${s.endpoints?'Endpoint alternation required':'Endpoint alternation optional'}</span><p style="margin-top:12px">Viewing ${source==='optimized'?'the optimized schedule':'the template schedule'} under ${last?'the last completed':'the current'} settings.</p>`;
 const tr=current.travel;
 $('travel-summary').textContent=`${fmt(tr.combinedPolicyProxyKm,1)} proxy km with ${tr.goodTrips.length} qualifying combined trip${tr.goodTrips.length===1?'':'s'}. That is ${fmt(tr.savingsProxyKm,1)} proxy km less than separate return trips. This measure is outside the objective.`;
}
function grid(v){
 return `<div class="table-scroll" tabindex="0" role="region" aria-label="Scrollable home and away schedule"><table class="venue-table"><thead><tr><th scope="col">Club</th>${data.rounds.map(r=>`<th scope="col">R${r.round}</th>`).join('')}<th scope="col">H total</th><th scope="col">Breaks</th></tr></thead><tbody>${v.teamMetrics.map(t=>`<tr><td>${esc(name(t.id))}<span class="club-id">${t.id}</span></td>${[...t.pattern].map((role,k)=>{
  const f=v.fixtures.find(f=>f.round===k+1&&(f.home===t.id||f.away===t.id)),opp=f.home===t.id?f.away:f.home,broken=k>0&&t.pattern[k-1]===role;
  const label=`Round ${k+1}: ${role==='H'?'home to':'away at'} ${name(opp)}${broken?', '+role+role+' break ends here':''}`;
  return `<td><span class="venue ${role==='H'?'home':'away'}${broken?' break':''}" title="${esc(label)}" aria-label="${esc(label)}">${role}</span></td>`;
 }).join('')}<td class="break-count">${t.homeGames}</td><td class="break-count">${t.homeBreaks+t.awayBreaks}</td></tr>`).join('')}</tbody></table></div>`;
}
function rounds(v,pair){return `<div class="round-list">${data.rounds.map(r=>`<section class="round-card"><h3>Round ${r.round}</h3>${v.fixtures.filter(f=>f.round===r.round).map(f=>`<div class="fixture${pairMatch(f,pair)?' spotlight':''}"><span class="host">${esc(name(f.home))}</span><span class="vs">vs</span><span>${esc(name(f.away))}</span>${pairMatch(f,pair)?'<span class="rivalry-tag">Spotlight rivalry · home team first</span>':''}</div>`).join('')}</section>`).join('')}</div>`;}
function makeWorker(){if(worker)return;worker=new Worker('./worker.mjs',{type:'module'});worker.onmessage=onMessage;worker.onerror=e=>fail('The browser worker stopped. '+e.message);}
function setBusy(value){busy=value;$('solve').disabled=value;$('run-check').disabled=value;$('cancel').hidden=!value;}
function run(kind){
 if(busy)return;$('error').hidden=true;const s=kind==='check'?null:draft();
 makeWorker();setBusy(true);started=performance.now();const id=++request;pending={id,kind,scenario:s,budget:Number($('budget').value)};
 if(kind==='check')$('check-result').textContent='Loading the solver and calculating the known-answer case…';
 else showStatus('Preparing the solver…','Your previous comparison stays visible until this calculation finishes.','loading','◌');
 timer=setInterval(()=>{if(kind==='check')return;const elapsed=(performance.now()-started)/1000;showStatus(`Calculating your schedule · ${fmt(elapsed,0)} s elapsed`,`${pending.budget}-second solve budget, plus initialization. You can cancel; the page stays responsive.`,'loading','◌');},1000);
 worker.postMessage({id,kind,data,scenario:s,budget:pending.budget,seeds:[...history,{fixtures:baseline.fixtures}]});
}
async function qaRecord(record){if(['localhost','127.0.0.1'].includes(location.hostname))try{await fetch('/__qa__/record',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(record)});}catch{} }
function onMessage({data:m}){
 if(!pending||m.id!==pending.id)return;
 if(m.phase){if(m.phase==='solving'&&pending.kind==='check')$('check-result').textContent='Solving the six-team input…';return;}
 clearInterval(timer);const p=pending;pending=null;setBusy(false);
 if(!m.ok){fail(m.error);return;}
 const elapsed=(performance.now()-started)/1000;
 if(p.kind==='check'){
  const r=m.result,v=r.validation,passed=r.status==='optimal'&&v?.valid&&Math.abs(v.objective-49)<1e-7&&v.breaks===4&&v.attractiveness===50;
  checkOutcome={passed,result:r,endToEndSeconds:elapsed};
  $('check-result').innerHTML=`<div class="proof-result"><strong>${passed?'Check passed · independently verified':'Check did not match the known optimum'}</strong><p>${v?`Attractiveness ${fmt(v.attractiveness,0)} · breaks ${v.breaks} · objective ${fmt(v.objective,0)}`:'No feasible answer returned.'}</p><p>Solver status: ${esc(r.status)} · ${fmt(r.wallSeconds,3)} s solve · ${fmt(elapsed,2)} s including setup.</p>${v?`<div class="proof-fixtures">${[1,2,3,4,5].map(k=>`Round ${k}: `+v.fixtures.filter(f=>f.round===k).map(f=>`${f.home}–${f.away}`).join(', ')).join('<br>')}</div>`:''}</div>`;
  qaRecord({kind:'check',...checkOutcome});render();
 }else{
  last={scenario:p.scenario,result:m.result,endToEndSeconds:elapsed};
  if(m.result.hasPrimal){history.push(m.result);history=history.slice(-6);source='optimized';}else source='template';
  render();qaRecord({kind:'scenario',...last,baseline:{...baseline,evaluation:evaluateFixtures(data,baseline.fixtures,p.scenario)}});
 }
}
function fail(message){clearInterval(timer);pending=null;setBusy(false);worker?.terminate();worker=null;$('error').textContent=message;$('error').hidden=false;render();$('check-result').textContent='Calculation interrupted: '+message;}
function reset(){ HTMLFormElement.prototype.reset.call($('scenario-form'));render(); }
function exportResult(){
 if(!last)return;const exportData={schema:'fixture-lab-result-v1',exportedAt:new Date().toISOString(),tournament:data.config.tournament_label,seeds:{strength:6460,requests:6461,baseline:baseline.seed},dataManifest:data.manifest,scenario:last.scenario,result:last.result,endToEndSeconds:last.endToEndSeconds,baseline:{...baseline,evaluation:evaluateFixtures(data,baseline.fixtures,last.scenario)},knownAnswerCheck:checkOutcome,sources:{dataRegister:'DATA-SOURCES.txt',solverRegister:'solver-sources.txt',teams:data.teams,pairs:data.pairs},limits:['Illustrative league; synthetic strengths and requests','Time-limited incumbent is not a proven optimum','Geographic travel proxy outside the objective']};
 const url=URL.createObjectURL(new Blob([JSON.stringify(exportData,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='chilean-soccer-schedule.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
try{
 for(const n of ['teams','rounds','pairs','match_weights','config','distances','manifest']){const response=await fetch(`./data/${n}.json`);if(!response.ok)throw new Error('Could not load '+n);data[n]=await response.json();}
 baseline=canonicalBaseline(data);render();
 $('data-table').innerHTML=`<table class="data-table"><thead><tr><th>Club · real</th><th>Reference locality · real</th><th>Strength · synthetic</th></tr></thead><tbody>${data.teams.map(t=>`<tr><td><a href="${esc(t.club_source_url)}" target="_blank" rel="noopener">${esc(t.name)}</a></td><td><a href="${esc(t.coordinate_record_url)}" target="_blank" rel="noopener">${esc(t.reference_locality)}</a></td><td>${t.strength_synthetic_0_100}</td></tr>`).join('')}</tbody></table>`;
 $('scenario-form').addEventListener('submit',e=>{e.preventDefault();run('scenario');});
 $('scenario-form').addEventListener('change',()=>render());$('reset').onclick=reset;
 $('cancel').onclick=()=>{clearInterval(timer);worker?.terminate();worker=null;request++;pending=null;setBusy(false);render();showStatus('Calculation cancelled.','The previous completed comparison is still shown. You can change inputs and run again.','warning','◷');$('check-result').textContent='Calculation cancelled.';};
 for(const id of ['template','optimized'])$('show-'+id).onclick=()=>{source=id;render();};
 for(const id of ['grid','rounds'])$('view-'+id).onclick=()=>{view=id;render();};
 for(const id of ['open-model','footer-sources'])$(id).onclick=()=>$('model-dialog').showModal();
 $('open-check').onclick=()=>$('check-dialog').showModal();$('run-check').onclick=()=>run('check');
 for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>$(b.dataset.close).close();
 $('export').onclick=exportResult;
}catch(e){$('error').hidden=false;$('error').textContent='Unable to load the workbench: '+e.message;$('solve').disabled=true;}
