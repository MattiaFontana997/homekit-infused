const {session,ws,installBaseURL}=require('./ha-session.cjs');
(async()=>{
 const {context,page}=await session({headed:true});
 try{
 const ready=u=>u.name==='HKI Collaudo'&&u.is_active&&u.group_ids?.includes('system-users')&&!u.group_ids.includes('system-admin');
 const users=await ws(page,{type:'config/auth/list'});
 if(users.some(ready)){console.log('ACCOUNT_READY');return;}
 if(users.some(u=>u.name==='HKI Collaudo'))throw Error('HKI Collaudo esiste già con ruolo diverso: verificare manualmente, nessuna modifica automatica.');
 await page.goto(installBaseURL+'/config/users');
 await page.getByRole('button',{name:'Aggiungi utente',exact:true}).click();
 await page.getByRole('textbox',{name:'Nome da visualizzare*',exact:true}).fill('HKI Collaudo');
 await page.getByRole('textbox',{name:'Nome utente*',exact:true}).fill('hki_collaudo');
 await page.getByRole('switch',{name:'Amministratore',exact:true}).uncheck();
 console.log('MANUAL_PASSWORD_REQUIRED');
 await new Promise((resolve,reject)=>{
  const timer=setInterval(async()=>{try{const list=await ws(page,{type:'config/auth/list'});if(list.some(ready)){clearInterval(timer);resolve();}}catch{}},1500);
  context.once('close',()=>{clearInterval(timer);reject(Error('Creazione manuale interrotta: ripetere prepare-member.cjs.'));});
 });
 console.log('ACCOUNT_READY');
 }finally{await context.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
