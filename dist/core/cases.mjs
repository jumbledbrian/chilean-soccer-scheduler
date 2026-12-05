export function sixTeamCase(){
  const ids=['A','B','C','D','E','F'],pairs=[],match_weights=[];
  for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){
    const pair_id=`${ids[i]}__${ids[j]}`;pairs.push({pair_id,team_ids:[ids[i],ids[j]]});
    for(let k=1;k<=5;k++)match_weights.push({pair_id,round:k,coefficient_integer:i===0&&j===1?10*k:0});
  }
  return {teams:ids.map(id=>({id})),rounds:Array.from({length:5},(_,i)=>({round:i+1})),pairs,match_weights,
    config:{score_scale:1,default_lambda_attractiveness_points_per_team_break:.25,policy_defaults:{forbid_three_equal_venue_statuses:true,forbid_endpoint_breaks:true,per_team_break_caps_enabled:true,optional_home_break_cap:1,optional_away_break_cap:1}}};
}

export function tenTeamScenarios(data){
  const closures=data.synthetic_requests.filter(r=>r.kind==='no_home');
  const pair=['COLO','UCHI'];
  return [
    {name:'default',changes:{}},
    {name:'attractiveness_only',changes:{lambda:0}},
    {name:'higher_break_penalty',changes:{lambda:1}},
    {name:'rivalry_early_round_2',changes:{pins:[{team_ids:pair,round:2}]}},
    {name:'synthetic_closures',changes:{closures}},
    {name:'strict_break_caps',changes:{caps:true,homeCap:1,awayCap:1}},
    {name:'known_infeasible_three_away',changes:{closures:[1,2,3].map(round=>({team_id:'IQUI',round}))},expectedStatus:'infeasible'}
  ];
}
