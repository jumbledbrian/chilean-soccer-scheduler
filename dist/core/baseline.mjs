import {normalizeScenario} from './model.mjs';
import {validateSolution} from './validate.mjs';
// Independent of scores and requests. Fixed seeded team-to-slot draw, then
// circle one-factorization. First pair alternates venue each round; the other
// pairs alternate host side by pair index. Our declared venue convention.
export function canonicalBaseline(data,seed=6462){
 let state=seed>>>0;
 const next=()=>state=(Math.imul(1664525,state)+1013904223)>>>0;
 const below=n=>{const limit=Math.floor(2**32/n)*n;let v;do{v=next();}while(v>=limit);return v%n;};
 const slots=data.teams.map(t=>t.id);
 for(let i=slots.length-1;i>0;i--){const j=below(i+1);[slots[i],slots[j]]=[slots[j],slots[i]];}
 let ring=slots.slice();const fixtures=[];
 for(let r=0;r<slots.length-1;r++){
  for(let j=0;j<slots.length/2;j++){
   let home=ring[j],away=ring.at(-1-j);
   if(j===0?r%2===1:j%2===0)[home,away]=[away,home];
   fixtures.push({round:r+1,home,away});
  }
  ring=[ring[0],ring.at(-1),...ring.slice(1,-1)];
 }
 return {fixtures,seed,slots,method:'Circle template; seeded team-to-slot draw; fixed alternating venue convention'};
}
export function valuesFromFixtures(data,fixtures){
 const n=data.teams.length,N=data.rounds.length,ids=data.teams.map(t=>t.id),values={},roles=ids.map(()=>Array(N).fill(''));
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(i!==j)for(let k=1;k<=N;k++)values[`x_${i}_${j}_${k}`]=0;
 for(const f of fixtures){const i=ids.indexOf(f.home),j=ids.indexOf(f.away);if(i<0||j<0||f.round<1||f.round>N)throw new Error('Unknown team or round.');values[`x_${i}_${j}_${f.round}`]=1;roles[i][f.round-1]='H';roles[j][f.round-1]='A';}
 for(let i=0;i<n;i++){
  for(let k=1;k<N;k++){
   values[`y_${i}_${k}`]=+(roles[i][k-1]==='H'&&roles[i][k]==='H');
   values[`z_${i}_${k}`]=+(roles[i][k-1]==='A'&&roles[i][k]==='A');
  }
  const code=roles[i].reduce((s,r,k)=>s+(r==='H'?2**k:0),0);values[`v_${i}_${code}`]=1;
 }
 return values;
}
export function evaluateFixtures(data,fixtures,changes={}){
 const scenario=normalizeScenario(data,changes),values=valuesFromFixtures(data,fixtures);
 const loose={...scenario,noThree:false,endpoints:false,caps:false,closures:[],pins:[],patternExtension:false};
 const preliminary=validateSolution(data,loose,values,0);
 const metrics=validateSolution(data,loose,values,preliminary.objectiveScaled);
 if(!metrics.valid)throw new Error('Format-invalid schedule: '+metrics.errors.join('; '));
 const policy=validateSolution(data,{...scenario,patternExtension:false},values,metrics.objectiveScaled);
 return {...metrics,policyValid:policy.valid,policyViolations:policy.errors,scenario,values};
}
export function compatibleSeed(data,scenario,records){
 let best=null;
 for(const source of records){
  const fixtures=source?.validation?.fixtures??source?.fixtures;if(!fixtures)continue;
  const e=evaluateFixtures(data,fixtures,scenario);
  if(e.policyValid&&(!best||e.objective>best.objective))best={objective:e.objective,values:e.values};
 }
 return best;
}
