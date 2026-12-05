import loadHighs from './vendor/highs.mjs';
import {solveScenario} from './core/solve.mjs';
import {sixTeamCase} from './core/cases.mjs';
import {normalizeScenario} from './core/model.mjs';
import {compatibleSeed} from './core/baseline.mjs';
let runtime;
self.onmessage=async({data:m})=>{
 try{
  self.postMessage({id:m.id,phase:'loading'});
  runtime??=loadHighs();const highs=await runtime;
  self.postMessage({id:m.id,phase:'solving'});
  const data=m.kind==='check'?sixTeamCase():m.data;
  const scenario=normalizeScenario(data,m.kind==='check'?{}:m.scenario);
  const seed=m.kind==='check'?null:compatibleSeed(data,scenario,m.seeds??[]);
  const result=solveScenario(highs,data,scenario,{timeLimit:m.kind==='check'?5:m.budget,warmStartValues:seed?.values});
  self.postMessage({id:m.id,ok:true,result});
 }catch(e){self.postMessage({id:m.id,ok:false,error:e.message});}
};
