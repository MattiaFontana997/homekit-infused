// Show failures immediately, without traces, headers or authentication payloads.
module.exports=class {
 onTestEnd(test,result){if(result.status==='failed'||result.status==='timedOut'){
  const message=(result.errors||[]).map(e=>e.message||'').join('\n').replace(/([?&](?:token|access_token|authSig)=)[^&\s"<>]+/gi,'$1[REDACTED]');
  console.log('\n[Dettaglio fallimento] '+test.title+'\n'+message.slice(0,2200));
 }}
};
