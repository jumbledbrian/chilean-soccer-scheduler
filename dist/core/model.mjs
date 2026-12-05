// Pure JavaScript; suitable for Node and a browser Worker. No solver imports.
export function normalizeScenario(data,changes={}) {
  const p=data.config.policy_defaults;
  const scenario={lambda:data.config.default_lambda_attractiveness_points_per_team_break,
    noThree:p.forbid_three_equal_venue_statuses,endpoints:p.forbid_endpoint_breaks,
    caps:p.per_team_break_caps_enabled,homeCap:p.optional_home_break_cap,
    awayCap:p.optional_away_break_cap,closures:[],pins:[],breakLowerBound:true,patternExtension:true,...changes};
  const ids=data.teams.map(t=>t.id),N=data.rounds.length;
  if(ids.length<4||ids.length%2||N!==ids.length-1||new Set(ids).size!==ids.length) throw new Error('Expected an even-team single round robin with N=n-1.');
  if(!Number.isFinite(scenario.lambda)||scenario.lambda<0) throw new Error('lambda must be finite and nonnegative.');
  for(const key of ['homeCap','awayCap']) if(!Number.isInteger(scenario[key])||scenario[key]<0) throw new Error('Break caps must be nonnegative integers.');
  for(const c of scenario.closures) if(!ids.includes(c.team_id)||!Number.isInteger(c.round)||c.round<1||c.round>N) throw new Error('Invalid closure.');
  for(const pin of scenario.pins) if(pin.team_ids.length!==2||pin.team_ids[0]===pin.team_ids[1]||!pin.team_ids.every(t=>ids.includes(t))||!Number.isInteger(pin.round)||pin.round<1||pin.round>N) throw new Error('Invalid pinned fixture.');
  return scenario;
}

export function buildModel(data,changes={}) {
  const scenario=normalizeScenario(data,changes),n=data.teams.length,N=data.rounds.length;
  const ids=data.teams.map(t=>t.id),idx=new Map(ids.map((t,i)=>[t,i]));
  const variables=[],constraints=[],objective=[];
  const x=(i,j,k)=>`x_${i}_${j}_${k}`, y=(i,k)=>`y_${i}_${k}`, z=(i,k)=>`z_${i}_${k}`;
  const H=(i,k)=>ids.flatMap((_,j)=>j===i?[]:[[1,x(i,j,k)]]);
  const A=(i,k)=>ids.flatMap((_,j)=>j===i?[]:[[1,x(j,i,k)]]);
  const expression=terms=>{
    const compact=new Map(); for(const [coef,v] of terms)compact.set(v,(compact.get(v)||0)+coef);
    const nonzero=[...compact].filter(([v,c])=>Math.abs(c)>1e-12);
    if(!nonzero.length)return '0';
    return nonzero.map(([v,c],i)=>`${c<0?' - ':i?' + ':''}${Math.abs(c)} ${v}`).join('');
  };
  const row=(label,terms,sign,rhs)=>constraints.push(`${label}: ${expression(terms)} ${sign} ${rhs}`);
  const weights=new Map(data.match_weights.map(w=>[`${w.pair_id}|${w.round}`,w.coefficient_integer]));
  const pairIds=new Map(data.pairs.map(p=>[p.team_ids.slice().sort().join('|'),p.pair_id]));
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(i!==j)for(let k=1;k<=N;k++) {
    const v=x(i,j,k),pair=pairIds.get([ids[i],ids[j]].sort().join('|'));
    const c=weights.get(`${pair}|${k}`); if(c===undefined)throw new Error(`Missing weight for ${pair}, round ${k}`);
    variables.push(v); if(c)objective.push([c,v]);
  }
  for(let i=0;i<n;i++)for(let k=1;k<N;k++)for(const f of [y,z]){
    variables.push(f(i,k)); if(scenario.lambda)objective.push([-data.config.score_scale*scenario.lambda,f(i,k)]);
  }
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)row(`pair_${i}_${j}`,Array.from({length:N},(_,q)=>[[1,x(i,j,q+1)],[1,x(j,i,q+1)]]).flat(),'=',1);
  for(let i=0;i<n;i++) {
    for(let k=1;k<=N;k++)row(`participate_${i}_${k}`,[...H(i,k),...A(i,k)],'=',1);
    const season=Array.from({length:N},(_,k)=>H(i,k+1)).flat();
    row(`home_min_${i}`,season,'>=',Math.floor(N/2));row(`home_max_${i}`,season,'<=',Math.ceil(N/2));
    for(let k=1;k<N;k++){
      const hh=[...H(i,k),...H(i,k+1)],aa=[...A(i,k),...A(i,k+1)];
      row(`hh_lb_${i}_${k}`,[...hh,[-1,y(i,k)]],'<=',1);
      row(`hh_ub_${i}_${k}`,[...hh,[-2,y(i,k)]],'>=',0);
      row(`aa_lb_${i}_${k}`,[...aa,[-1,z(i,k)]],'<=',1);
      row(`aa_ub_${i}_${k}`,[...aa,[-2,z(i,k)]],'>=',0);
    }
    if(scenario.noThree)for(let k=1;k<=N-2;k++){
      const three=[...H(i,k),...H(i,k+1),...H(i,k+2)];
      row(`run_min_${i}_${k}`,three,'>=',1);row(`run_max_${i}_${k}`,three,'<=',2);
    }
    if(scenario.endpoints)row(`endpoint_${i}`,[[1,y(i,1)],[1,z(i,1)],[1,y(i,N-1)],[1,z(i,N-1)]],'=',0);
    if(scenario.caps){
      row(`hh_cap_${i}`,Array.from({length:N-1},(_,k)=>[1,y(i,k+1)]),'<=',scenario.homeCap);
      row(`aa_cap_${i}`,Array.from({length:N-1},(_,k)=>[1,z(i,k+1)]),'<=',scenario.awayCap);
    }
  }
  for(const [q,c] of scenario.closures.entries())row(`closure_${q}`,H(idx.get(c.team_id),c.round),'=',0);
  for(const [q,pin] of scenario.pins.entries()){
    const [i,j]=pin.team_ids.map(t=>idx.get(t));row(`pin_${q}`,[[1,x(i,j,pin.round)],[1,x(j,i,pin.round)]],'=',1);
  }
  // Valid redundant inequality. At most two distinct patterns can alternate
  // without a break, and all teams must have distinct patterns to meet.
  if(scenario.breakLowerBound)row('valid_minimum_breaks',ids.flatMap((_,i)=>Array.from({length:N-1},(_,k)=>[[1,y(i,k+1)],[1,z(i,k+1)]]).flat()),'>=',n-2);
  // Complete pattern extension: all admissible patterns, never a fixed subset.
  const patterns=[];
  if(scenario.patternExtension){
    for(let code=0;code<2**N;code++){
      const bits=Array.from({length:N},(_,k)=>(code>>k)&1),h=bits.reduce((a,b)=>a+b,0);
      const hh=bits.slice(1).map((b,k)=>+(b===1&&bits[k]===1)),aa=bits.slice(1).map((b,k)=>+(b===0&&bits[k]===0));
      if(h<Math.floor(N/2)||h>Math.ceil(N/2))continue;
      if(scenario.noThree&&bits.some((b,k)=>k<N-2&&b===bits[k+1]&&b===bits[k+2]))continue;
      if(scenario.endpoints&&(hh[0]+aa[0]+hh.at(-1)+aa.at(-1)>0))continue;
      if(scenario.caps&&(hh.reduce((a,b)=>a+b,0)>scenario.homeCap||aa.reduce((a,b)=>a+b,0)>scenario.awayCap))continue;
      patterns.push({code,bits,hh,aa});
    }
    if(!patterns.length)throw new Error('No individually admissible home/away pattern.');
    const v=(i,p)=>`v_${i}_${p.code}`;
    for(let i=0;i<n;i++){
      for(const p of patterns)variables.push(v(i,p));
      row(`choose_pattern_${i}`,patterns.map(p=>[1,v(i,p)]),'=',1);
      for(let k=1;k<=N;k++)row(`link_home_${i}_${k}`,[...H(i,k),...patterns.filter(p=>p.bits[k-1]).map(p=>[-1,v(i,p)])],'=',0);
      for(let k=1;k<N;k++)for(const [f,kind] of [[y,'hh'],[z,'aa']])row(`link_${kind}_${i}_${k}`,[[1,f(i,k)],...patterns.filter(p=>p[kind][k-1]).map(p=>[-1,v(i,p)])],'=',0);
    }
    for(const p of patterns)row(`unique_pattern_${p.code}`,ids.map((_,i)=>[1,v(i,p)]),'<=',1);
  }
  const obj=expression(objective);
  // CPLEX LP allows long lines; preserve every sign exactly.
  const lp=`Maximize\n obj: ${obj}\nSubject To\n ${constraints.join('\n ')}\nBinary\n ${variables.join('\n ')}\nEnd\n`;
  return {lp,scenario,variables,stats:{variables:variables.length,constraints:constraints.length,matchVariables:n*(n-1)*N,breakVariables:2*n*(N-1),admissiblePatterns:patterns.length,patternVariables:patterns.length*n}};
}
