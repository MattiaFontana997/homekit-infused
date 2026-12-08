const fs=require('node:fs'),path=require('node:path');
const report=JSON.parse(fs.readFileSync(path.join(__dirname,'../test-results/results.json'),'utf8'));
function walk(suites){for(const suite of suites){for(const spec of suite.specs||[])for(const test of spec.tests||[])for(const result of test.results||[]){
 console.log(test.projectName,result.status,spec.title);
 if(process.argv.includes('--details'))for(const attachment of result.attachments||[]){
  if(!attachment.body)continue;
  const raw=Buffer.from(attachment.body,'base64').toString('utf8');
  if(attachment.name==='theme-metrics'||attachment.name==='browser-diagnostics')console.log(attachment.name,raw);
  if(attachment.name==='HKI-Air-light-axe'||attachment.name==='HKI Air-light-axe'){
   const data=JSON.parse(raw);for(const v of data.violations)console.log(v.id,JSON.stringify(v.nodes.map(n=>({html:n.html,target:n.target,summary:n.failureSummary})),null,2));
  }
 }
 for(const error of result.errors||[])console.log(error.message?.slice(0,2000));
}walk(suite.suites||[]);}}
walk(report.suites);console.log('STATS',report.stats);
