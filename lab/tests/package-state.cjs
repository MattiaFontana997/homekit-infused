const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const mapping=require('../package-files.json');
const source=fs.readFileSync(path.join(root,'seed/www/hki-lab-card.js'),'utf8');
const C=new Function('HTMLElement','customElements',source+'\nreturn HkiLabCard;')(class {},{get:()=>undefined,define:()=>{}});
const revision=C.resourceRevision;
const moduleURL='/hki_lab/static/hki-lab-card.js?v='+revision;
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function expectedManifest(){return{schema:1,resourceRevision:revision,files:Object.fromEntries(Object.entries(mapping).map(([dest,src])=>[dest,hash(fs.readFileSync(path.join(root,'seed',src)))]))};}
function assertInstalledPackage(runtime=path.join(root,process.env.HKI_FRESH_INSTALL==='1'?'isolated-fresh':'isolated-r36')){
 const expected=expectedManifest();
 const actual=JSON.parse(fs.readFileSync(path.join(runtime,'hki-lab-package.json'),'utf8').replace(/^\uFEFF/,''));
 assert.deepEqual(actual,expected,'Pacchetto registrato obsoleto: eseguire Start-Install-Lab.ps1');
 for(const [file,sha]of Object.entries(expected.files))assert.equal(hash(fs.readFileSync(path.join(runtime,file))),sha,'File installato diverso dal sorgente: '+file);
 return expected;
}
async function assertRenderedCard(page){
 const actual=await page.locator('hki-lab-card').evaluate(c=>({revision:c.constructor.resourceRevision,hashSource:c.constructor.toString()}));
 assert.equal(actual.revision,revision,'Revisione del modulo realmente caricato');
 assert.equal(hash(actual.hashSource),hash(C.toString()),'Classe realmente caricata diversa dal sorgente');
}
module.exports={revision,moduleURL,hash,source,expectedManifest,assertInstalledPackage,assertRenderedCard};
