const {defineConfig}=require('@playwright/test');
const results=process.env.HKI_INSTALL_RESULTS_DIR||(process.env.HKI_FRESH_INSTALL==='1'?'test-results/fresh-install':'test-results/beta-install-final');
module.exports=defineConfig({
 testDir:'./tests/install-browser',timeout:120000,expect:{timeout:15000},workers:1,retries:0,
 reporter:[['list'],['./tests/failure-reporter.cjs'],['html',{open:'never',outputFolder:results+'/html'}],['json',{outputFile:results+'/results.json'}]],
 outputDir:results+'/artifacts',
 use:{trace:'off',video:'off',actionTimeout:15000},
 projects:[{name:'isolated-install'}],
});
