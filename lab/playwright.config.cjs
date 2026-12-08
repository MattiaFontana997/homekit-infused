const {defineConfig} = require('@playwright/test');
const resultsDir=process.env.HKI_RESULTS_DIR||'./test-results';
module.exports = defineConfig({
  testDir: './tests/browser', timeout: 60000, expect: {timeout: 10000},
  fullyParallel: false, workers: 1, retries: 0,
  reporter: [['list'], ['./tests/failure-reporter.cjs'], ['html', {open:'never',outputFolder:process.env.HKI_RESULTS_DIR?resultsDir+'/html':'./playwright-report'}], ['json', {outputFile:resultsDir+'/results.json'}]],
  outputDir: resultsDir+'/artifacts',
  // Traces/HAR/storageState can contain HA bearer tokens: deliberately disabled.
  use: {trace:'off', video:'off', actionTimeout:10000},
  projects: [
    {name:'desktop', use:{viewport:{width:1440,height:1000}}},
    {name:'tablet', use:{viewport:{width:820,height:1180},isMobile:true,hasTouch:true}},
    {name:'phone', use:{viewport:{width:390,height:844},isMobile:true,hasTouch:true}},
  ],
});
