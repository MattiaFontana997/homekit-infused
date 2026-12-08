// Recovery journal contains only test-created IDs and names, never authentication.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const journalPath=path.join(os.tmpdir(),'hki-playwright-owned-r36.json');
const read=()=>fs.existsSync(journalPath)?JSON.parse(fs.readFileSync(journalPath,'utf8')):[];
function remember(kind,id,name,extra={}){fs.writeFileSync(journalPath,JSON.stringify([...read().filter(x=>x.id!==id),{kind,id,name,...extra}],null,2));}
function forget(id){fs.writeFileSync(journalPath,JSON.stringify(read().filter(x=>x.id!==id),null,2));}
module.exports={read,remember,forget,journalPath};
