// Independent returned-solution checker: no imports from the model builder.
export function validateSolution(data,scenario,values,reportedObjectiveScaled){
  const ids=data.teams.map(t=>t.id),n=ids.length,N=data.rounds.length,errors=[];
  const bad=m=>errors.push(m),tol=1e-5,fixtures=[],roles=ids.map(()=>Array(N).fill(null));
  const pairCounts=new Map(),homeCounts=Array(n).fill(0),opponents=ids.map(()=>Array(N).fill(null));
  const expectedVariableCount=n*(n-1)*N+2*n*(N-1);
  if(Object.keys(values).filter(k=>!k.startsWith('v_')).length!==expectedVariableCount)bad('Variable count mismatch.');
  for(const [key,v] of Object.entries(values))if(!Number.isFinite(v)||Math.abs(v-Math.round(v))>tol||v < -tol||v>1+tol)bad(`Non-binary ${key}=${v}`);
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(i!==j)for(let k=1;k<=N;k++){
    const key=`x_${i}_${j}_${k}`;if(!(key in values)){bad(`Missing ${key}`);continue;}
    if(values[key]>.5){
      fixtures.push({round:k,home:ids[i],away:ids[j]});homeCounts[i]++;
      const pair=[ids[i],ids[j]].sort().join('|');pairCounts.set(pair,(pairCounts.get(pair)||0)+1);
      for(const [t,role,opp] of [[i,'H',j],[j,'A',i]]){
        if(roles[t][k-1]!==null)bad(`Double booking ${ids[t]}, round ${k}`);
        roles[t][k-1]=role;opponents[t][k-1]=opp;
      }
    }
  }
  if(fixtures.length!==n*(n-1)/2)bad('Wrong number of games.');
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(pairCounts.get([ids[i],ids[j]].sort().join('|'))!==1)bad(`Pair coverage ${ids[i]}, ${ids[j]}`);
  for(let k=1;k<=N;k++)if(fixtures.filter(f=>f.round===k).length!==n/2)bad(`Round ${k} game count`);
  const teamMetrics=[];let breaks=0;
  for(let i=0;i<n;i++){
    if(roles[i].some(r=>r===null))bad(`Missing participation ${ids[i]}`);
    if(homeCounts[i]<Math.floor(N/2)||homeCounts[i]>Math.ceil(N/2))bad(`Unbalanced home total ${ids[i]}`);
    let hh=0,aa=0;
    for(let k=0;k<N-1;k++){
      const expectedHH=+(roles[i][k]==='H'&&roles[i][k+1]==='H'),expectedAA=+(roles[i][k]==='A'&&roles[i][k+1]==='A');
      hh+=expectedHH;aa+=expectedAA;
      for(const [prefix,e] of [['y',expectedHH],['z',expectedAA]])if(!Number.isFinite(values[`${prefix}_${i}_${k+1}`])||Math.abs(values[`${prefix}_${i}_${k+1}`]-e)>tol)bad(`Incorrect ${prefix} indicator ${ids[i]}, ${k+1}`);
    }
    if(scenario.noThree)for(let k=0;k<N-2;k++)if(roles[i][k]===roles[i][k+1]&&roles[i][k+1]===roles[i][k+2])bad(`Three-in-row ${ids[i]}, ${k+1}`);
    if(scenario.endpoints&&(roles[i][0]===roles[i][1]||roles[i][N-2]===roles[i][N-1]))bad(`Endpoint break ${ids[i]}`);
    if(scenario.caps&&(hh>scenario.homeCap||aa>scenario.awayCap))bad(`Break cap ${ids[i]}`);
    breaks+=hh+aa;teamMetrics.push({id:ids[i],pattern:roles[i].join(''),homeGames:homeCounts[i],homeBreaks:hh,awayBreaks:aa});
  }
  if(scenario.patternExtension){
    for(let i=0;i<n;i++){
      const chosen=Object.entries(values).filter(([name,v])=>name.startsWith(`v_${i}_`)&&v>.5);
      if(chosen.length!==1)bad(`Expected one chosen pattern for ${ids[i]}`);
      for(const [name] of chosen){
        const code=Number(name.split('_')[2]);
        for(let k=0;k<N;k++)if(((code>>k)&1)!==+(roles[i][k]==='H'))bad(`Pattern link ${ids[i]}, ${k+1}`);
      }
    }
  }
  for(const c of scenario.closures)if(roles[ids.indexOf(c.team_id)]?.[c.round-1]!=='A')bad(`Closure violated ${c.team_id}, ${c.round}`);
  for(const p of scenario.pins)if(!fixtures.some(f=>f.round===p.round&&p.team_ids.includes(f.home)&&p.team_ids.includes(f.away)))bad(`Pin violated ${p.team_ids}, ${p.round}`);
  let attractivenessScaled=0;
  for(const f of fixtures){
    const p=data.pairs.find(p=>p.team_ids.includes(f.home)&&p.team_ids.includes(f.away));
    const row=p&&data.match_weights.find(w=>w.pair_id===p.pair_id&&w.round===f.round);
    if(!row)bad(`Missing objective weight for ${f.home},${f.away}`);else attractivenessScaled+=row.coefficient_integer;
  }
  const objectiveScaled=attractivenessScaled-data.config.score_scale*scenario.lambda*breaks;
  if(!Number.isFinite(reportedObjectiveScaled)||Math.abs(objectiveScaled-reportedObjectiveScaled)>tol)bad(`Objective mismatch: ${objectiveScaled} vs ${reportedObjectiveScaled}`);
  let travel=null;
  if(data.distances&&errors.length===0){
    const d=data.distances.km,policy=data.config.travel_policy;let separate=0,savings=0;const goodTrips=[];
    for(let i=0;i<n;i++)for(let k=0;k<N;k++)if(roles[i][k]==='A')separate+=2*d[i][opponents[i][k]];
    for(let i=0;i<n;i++)for(const start of policy.eligible_start_rounds){
      const k=start-1;if(roles[i][k]!=='A'||roles[i][k+1]!=='A')continue;
      const j=opponents[i][k],l=opponents[i][k+1];
      if(Math.min(d[i][j],d[i][l])>=policy.minimum_one_way_distance_to_each_host_km&&d[j][l]<=policy.maximum_distance_between_hosts_km){
        const saved=d[i][j]+d[i][l]-d[j][l];savings+=saved;goodTrips.push({traveler:ids[i],rounds:[start,start+1],hosts:[ids[j],ids[l]],savingsProxyKm:saved});
      }
    }
    travel={separateTripsProxyKm:separate,combinedPolicyProxyKm:separate-savings,savingsProxyKm:savings,goodTrips};
  }
  fixtures.sort((a,b)=>a.round-b.round||a.home.localeCompare(b.home));
  return {valid:errors.length===0,errors,fixtures,teamMetrics,breaks,
    attractiveness:attractivenessScaled/data.config.score_scale,
    objective:objectiveScaled/data.config.score_scale,objectiveScaled,travel};
}
