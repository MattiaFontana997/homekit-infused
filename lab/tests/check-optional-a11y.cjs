// Explicit strict gate for optional providers: never turn known violations green.
const fs=require('node:fs');
const evidence=JSON.parse(fs.readFileSync(process.argv[2]||'test-results/evidence.json','utf8'));
let failures=0,checked=0;
for(const [name,project]of Object.entries(evidence.projects))for(const audit of project.mushroomCompatibility||[]){
 checked++;const serious=audit.violations.filter(v=>['serious','critical'].includes(v.impact));
 if(serious.length){failures++;console.error(name,audit.theme,audit.dark?'dark':'light',JSON.stringify(serious.map(v=>({id:v.id,count:v.nodes.length}))));}
}
if(!checked)throw Error('Nessun audit Mushroom presente: controllo non eseguito.');
console.log('Audit opzionali controllati:',checked,'non conformi:',failures);
process.exitCode=failures?1:0;
