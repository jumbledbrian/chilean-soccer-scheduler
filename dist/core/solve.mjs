import {buildModel} from './model.mjs';
import {validateSolution} from './validate.mjs';

export function solveScenario(highs,data,changes={},options={}){
  const built=buildModel(data,changes),start=performance.now();
  const model=highs.createModel({format:'lp',data:built.lp});
  try{
    model.options.set({output_flag:false,presolve:'on',time_limit:options.timeLimit??15,mip_rel_gap:0,random_seed:6460});
    let warmStartUsed=false;
    if(options.warmStartValues){
      const candidate=Object.fromEntries(built.variables.map(v=>[v,options.warmStartValues[v]??(v.startsWith('v_')?0:NaN)]));
      const first=validateSolution(data,built.scenario,candidate,0);
      const check=validateSolution(data,built.scenario,candidate,first.objectiveScaled);
      if(check.valid){
        // Column order is read from HiGHS; LP parsers may reorder columns.
        const byName=Array.from({length:built.variables.length},(_,i)=>candidate[model.getColName(i)]);
        model.setSolution({colValue:byName});warmStartUsed=true;
      }
    }
    model.run();
    const code=model.getModelStatus(),status=Object.entries(highs.constants.modelStatus).find(([k,v])=>v===code)?.[0]??`code-${code}`;
    const primalStatus=model.info.get('primal_solution_status');
    const hasPrimal=primalStatus===2;
    const record={scenario:built.scenario,status,statusCode:code,primalStatus,hasPrimal,
      stats:built.stats,warmStartUsed,wallSeconds:(performance.now()-start)/1000,solverSeconds:model.getRunTime(),
      objectiveScaled:hasPrimal?model.getObjectiveValue():null,
      dualBoundScaled:Number.isFinite(model.info.get('mip_dual_bound'))?model.info.get('mip_dual_bound'):null,
      relativeGap:Number.isFinite(model.info.get('mip_gap'))?model.info.get('mip_gap'):null,
      nodeCount:String(model.info.get('mip_node_count')),timeLimitSeconds:options.timeLimit??15};
    if(hasPrimal){
      const col=model.getSolution().colValue,values={};for(let i=0;i<col.length;i++)values[model.getColName(i)]=col[i];
      record.validation=validateSolution(data,built.scenario,values,record.objectiveScaled);
      record.values=values;
      if(!record.validation.valid)throw new Error(`Independent validation failed: ${record.validation.errors.join('; ')}`);
    }else record.validation=null;
    return record;
  }finally{model.dispose();}
}
