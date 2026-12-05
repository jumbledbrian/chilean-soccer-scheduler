import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import loadHighs from '../dist/vendor/highs.mjs';
import {startingSchedule} from '../dist/core/starting-schedule.mjs';
import {canonicalBaseline,evaluateFixtures} from '../dist/core/baseline.mjs';
import {normalizeScenario} from '../dist/core/model.mjs';
import {solveScenario} from '../dist/core/solve.mjs';
import {sixTeamCase} from '../dist/core/cases.mjs';
const root=new URL('../',import.meta.url),data={};for(const n of ['teams','rounds','pairs','match_weights','config','distances'])data[n]=JSON.parse(await fs.readFile(new URL(`dist/data/${n}.json`,root)));
const before=canonicalBaseline(data),checks=[];
for(const changes of [{},{pins:[{team_ids:['COLO','UCHI'],round:2}]},{caps:true,homeCap:1,awayCap:1},{closures:[{team_id:'COQU',round:7},{team_id:'HUAC',round:4}]}]){
 const scenario=normalizeScenario(data,changes),seed=startingSchedule(data,scenario);
 assert.ok(seed);const independently=evaluateFixtures(data,seed.fixtures,scenario);assert.equal(independently.policyValid,true);assert.equal(independently.objective,seed.objective);
 checks.push({scenario:changes,F:seed.attractiveness,B:seed.breaks,objective:seed.objective,seconds:seed.seconds});
}
assert.equal(startingSchedule(data,normalizeScenario(data,{caps:true,homeCap:0,awayCap:0})),null);
assert.deepEqual(canonicalBaseline(data),before);
const solver=await loadHighs();const six=solveScenario(solver,sixTeamCase(),{},{timeLimit:5});assert.equal(six.status,'optimal');assert.equal(six.validation.objective,49);
const seed=startingSchedule(data,normalizeScenario(data));const solved=solveScenario(solver,data,{},{timeLimit:5,warmStartValues:seed.values});assert.ok(solved.hasPrimal&&solved.validation.valid&&solved.warmStartUsed);assert.ok(solved.validation.objective>=seed.objective-1e-7);
const report={constructive_cases:checks,baseline_unchanged:true,zero_caps_returns_no_candidate:true,actual_solver_used_checked_start:true,known_answer:49};
await fs.writeFile(new URL('evidence/constructive-start-checks.json',root),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
