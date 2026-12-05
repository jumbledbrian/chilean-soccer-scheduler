import {canonicalBaseline,evaluateFixtures} from './baseline.mjs';
// A reproducible constructive start, separate from the displayed fixed baseline.
// Explore seeded club-to-slot draws and cyclic round rotations; this never fixes
// patterns or fixtures in the IP. The full model still runs with all its choices.
export function startingSchedule(data,scenario,{draws=400,seed=6463}={}){
 const begin=performance.now(),ids=data.teams.map(t=>t.id),n=ids.length,N=data.rounds.length;
 if(scenario.caps&&scenario.homeCap===0&&scenario.awayCap===0)return null;
 const index=new Map(ids.map((t,i)=>[t,i])),weights=new Map();
 for(const p of data.pairs)for(const w of data.match_weights.filter(w=>w.pair_id===p.pair_id)){
  const [i,j]=p.team_ids.map(t=>index.get(t));weights.set(`${Math.min(i,j)}_${Math.max(i,j)}_${w.round}`,w.coefficient_integer);
 }
 let best=null,validCandidates=0;
 for(let draw=0;draw<draws;draw++){
  const template=canonicalBaseline(data,seed+draw).fixtures.map(f=>({i:index.get(f.home),j:index.get(f.away),k:f.round-1}));
  for(let offset=0;offset<N;offset++){
   const home=ids.map(()=>Array(N).fill(false)),pairRounds=new Map();let F=0;
   for(const {i,j,k} of template){const round=(k-offset+N)%N;home[i][round]=true;pairRounds.set(`${Math.min(i,j)}_${Math.max(i,j)}`,round+1);F+=weights.get(`${Math.min(i,j)}_${Math.max(i,j)}_${round+1}`);}
   let B=0,valid=true;
   for(let i=0;i<n&&valid;i++){
    let hh=0,aa=0;const h=home[i];
    for(let k=0;k<N-1;k++){hh+=+(h[k]&&h[k+1]);aa+=+(!h[k]&&!h[k+1]);}
    B+=hh+aa;
    if(scenario.endpoints&&(h[0]===h[1]||h[N-2]===h[N-1]))valid=false;
    if(scenario.noThree&&h.some((v,k)=>k<N-2&&v===h[k+1]&&v===h[k+2]))valid=false;
    if(scenario.caps&&(hh>scenario.homeCap||aa>scenario.awayCap))valid=false;
   }
   if(!valid)continue;
   if(scenario.closures.some(c=>home[index.get(c.team_id)][c.round-1]))continue;
   if(scenario.pins.some(p=>{const [i,j]=p.team_ids.map(t=>index.get(t));return pairRounds.get(`${Math.min(i,j)}_${Math.max(i,j)}`)!==p.round;}))continue;
   validCandidates++;
   const objective=F-data.config.score_scale*scenario.lambda*B;
   if(!best||objective>best.objectiveScaled)best={objectiveScaled:objective,fixtures:template.map(f=>({round:(f.k-offset+N)%N+1,home:ids[f.i],away:ids[f.j]}))};
  }
 }
 if(!best)return null;
 // One independent full check of the best constructed candidate.
 const checked=evaluateFixtures(data,best.fixtures,scenario);
 if(!checked.policyValid||Math.abs(checked.objectiveScaled-best.objectiveScaled)>1e-5)throw new Error('Constructed schedule failed independent validation.');
 return {objective:checked.objective,values:checked.values,fixtures:checked.fixtures,breaks:checked.breaks,attractiveness:checked.attractiveness,seconds:(performance.now()-begin)/1000,draws,seed,validCandidates};
}
