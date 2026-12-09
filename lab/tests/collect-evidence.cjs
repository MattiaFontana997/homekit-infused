const fs=require('node:fs'),path=require('node:path');
const report=JSON.parse(fs.readFileSync(process.argv[3]||path.join(__dirname,'../test-results/results.json'),'utf8'));
const evidence={generatedAt:new Date().toISOString(),stats:report.stats,projects:{},tests:[]};
function walk(suites){for(const suite of suites){for(const spec of suite.specs||[])for(const test of spec.tests||[])for(const result of test.results||[]){
 const name=test.projectName,project=evidence.projects[name]||=( {passed:0,failed:0,skipped:0,errors:[],httpErrors:[],themes:[],performance:null,integratedAccessibility:[],panelAccessibility:[],mushroomCompatibility:[]} );
 project[result.status==='passed'?'passed':result.status==='skipped'?'skipped':'failed']++;
 evidence.tests.push({project:name,title:spec.title,status:result.status,durationMs:result.duration});
 for(const a of result.attachments||[]){if(!a.body)continue;let value;try{value=JSON.parse(Buffer.from(a.body,'base64').toString('utf8'));}catch{continue;}
  if(a.name==='browser-diagnostics'){project.errors.push(...value.errors);project.httpErrors.push(...(value.httpErrors||[]));(project.failedRequests||=[]).push(...(value.failedRequests||[]));(project.expectedCancellations||=[]).push(...(value.expectedCancellations||[]));}
  if(a.name==='theme-metrics')project.themes=value;
  if(a.name==='performance-metrics')project.performance=value;
  if(a.name==='integrated-a11y'){project.integratedAccessibility=value;project.defaultAccessibilityAudited=true;}
  if(a.name==='panel-a11y')project.panelAccessibility=value;
  if(a.name==='mushroom-compatibility')project.mushroomCompatibility=value;
  if(a.name==='live-room-generation')project.liveRoomGeneration=value;
  if(['isolated-installation','real-account-isolation','native-theme-a11y'].includes(a.name))(project.installationEvidence||={})[a.name]=value;
 }
}walk(suite.suites||[]);}}
walk(report.suites);
for(const project of Object.values(evidence.projects)){
 project.errors=[...new Set(project.errors)];
 project.httpErrors=[...new Map(project.httpErrors.map(e=>[JSON.stringify(e),e])).values()];
 project.defaultAccessibilityConformant=project.defaultAccessibilityAudited?!project.integratedAccessibility.some(v=>['serious','critical'].includes(v.impact)):null;
 project.mushroomConformant=project.mushroomCompatibility.length?project.mushroomCompatibility.every(a=>a.conformant):null;
}
const destination=process.argv[2]||path.join(__dirname,'../test-results/evidence.json');
fs.writeFileSync(destination,JSON.stringify(evidence,null,2)+'\n');
console.log('Evidenze salvate:',destination);
console.log(JSON.stringify({stats:evidence.stats,projects:Object.fromEntries(Object.entries(evidence.projects).map(([k,p])=>[k,{passed:p.passed,failed:p.failed,skipped:p.skipped,errors:p.errors,httpErrors:p.httpErrors,performance:p.performance}]))},null,2));
