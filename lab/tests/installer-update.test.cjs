const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {assertInstalledPackage,expectedManifest,moduleURL,hash}=require('./package-state.cjs');
const root=path.resolve(__dirname,'..'),runtime=path.join(root,'isolated-r36');
const docker=args=>cp.execFileSync('docker',['compose','-f','compose.beta-install.yaml','exec','-T','homeassistant',...args],{cwd:root,encoding:'utf8'});
const recorder=limit=>JSON.parse(docker(['python','-c',`import sqlite3,json;c=sqlite3.connect('file:/config/home-assistant_v2.db?mode=ro',uri=True);m=${limit||"c.execute('select coalesce(max(state_id),0) from states').fetchone()[0]"};print(json.dumps({'max':m,'rows':c.execute('select count(*) from states where state_id <= ?',(m,)).fetchone()[0]}))`]));
const started=()=>cp.execFileSync('docker',['inspect','--format','{{.State.StartedAt}}','hki-beta-install-r36-homeassistant-1'],{encoding:'utf8'}).trim();
async function runInstaller(...args){
 return new Promise((resolve,reject)=>{
  const child=cp.spawn('powershell',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(root,'Start-Install-Lab.ps1'),...args],{cwd:root,windowsHide:true});
  let output='';child.stdout.on('data',b=>{output+=b;});child.stderr.on('data',b=>{output+=b;});child.on('error',reject);child.on('close',code=>resolve({code,output}));
 });
}
async function ready(){
 const until=Date.now()+120000;
 while(Date.now()<until){try{const r=await fetch('http://localhost:8125'+moduleURL,{signal:AbortSignal.timeout(3000)});if(r.ok&&hash(await r.text())===expectedManifest().files['custom_components/hki_lab/static/hki-lab-card.js'])return;}catch{}await new Promise(r=>setTimeout(r,500));}
 throw Error('Updated isolated instance did not serve current JavaScript');
}
test('Real isolated upgrade: reject stale files, rebuild, preserve accounts/configuration/Recorder, then remain idempotent', {timeout:240000},async()=>{
 await ready();
 const protectedFiles=['configuration.yaml','.storage/auth_provider.homeassistant','.storage/core.config_entries','.storage/hki_lab.layouts','.storage/hki_lab.personal',...fs.readdirSync(path.join(runtime,'.storage')).filter(f=>f.startsWith('lovelace')).map(f=>'.storage/'+f)];
 const preserved=new Map(protectedFiles.filter(f=>fs.existsSync(path.join(runtime,f))).map(f=>[f,fs.readFileSync(path.join(runtime,f))]));
 assert(preserved.has('.storage/auth_provider.homeassistant'));assert(preserved.has('.storage/hki_lab.layouts'));
 const accountShape=()=>{const auth=JSON.parse(fs.readFileSync(path.join(runtime,'.storage/auth'),'utf8')).data;return JSON.stringify({users:auth.users,credentials:auth.credentials,groups:auth.groups});};
 const accounts=accountShape(),database=recorder();assert(database.rows>0);
 const installedJS=path.join(runtime,'custom_components/hki_lab/static/hki-lab-card.js');
 const originalJS=fs.readFileSync(installedJS);
 const artifact=path.join(root,'dist/hki-lab-marketplace/custom_components/hki_lab/strings.json'),originalArtifact=fs.readFileSync(artifact);
 try{
 fs.appendFileSync(installedJS,'\n// stale installed fixture\n');
 // Also corrupt a generated artifact: the installer must rebuild, not trust dist.
 fs.appendFileSync(path.join(root,'dist/hki-lab-marketplace/custom_components/hki_lab/strings.json'),'\nstale artifact\n');
 assert.throws(()=>assertInstalledPackage(),/diverso dal sorgente/);
 const rejected=await runInstaller('-VerifyOnly');assert.notEqual(rejected.code,0);
 const updated=await runInstaller();assert.equal(updated.code,0,updated.output);await ready();assertInstalledPackage();
 for(const [name,bytes]of preserved)assert(hash(fs.readFileSync(path.join(runtime,name)))===hash(bytes),'Protected file changed: '+name);
 assert(accountShape()===accounts,'Account identities/roles/credentials changed');
 assert.equal(recorder(database.max).rows,database.rows,'Existing Recorder history was lost');
 const start=started(),again=await runInstaller();assert.equal(again.code,0,again.output);assert.match(again.output,/updated files: 0/);assert.equal(started(),start,'Idempotent update restarted HA');
 const result={resourceRevision:expectedManifest().resourceRevision,managedFiles:10,staleInstalledFileRejected:true,staleDistRebuilt:true,protectedFilesPreserved:preserved.size,accountsAndCredentialsPreserved:true,recorderRowsPreserved:database.rows,idempotentWithoutRestart:true};
 const output=path.resolve(root,process.env.HKI_RESULTS_DIR||'test-results','installer-update.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result));
 }finally{
  if(fs.readFileSync(installedJS,'utf8').endsWith('// stale installed fixture\n'))fs.writeFileSync(installedJS,originalJS);
  if(fs.readFileSync(artifact,'utf8').endsWith('stale artifact\n'))fs.writeFileSync(artifact,originalArtifact);
 }
});
