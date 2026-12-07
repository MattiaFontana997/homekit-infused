// Run with Node.js 20+: node lab/tests/ui-smoke.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const js=fs.readFileSync(path.join(__dirname,'../seed/www/hki-lab-card.js'),'utf8');
const C=new Function('HTMLElement','customElements',js+'\nreturn HkiLabCard;')(class {},{get:()=>undefined,define:()=>{}});
const o=Object.create(C.prototype);
o.config={entities:[],sections:[],layout_key:'home'};
o._hass={states:{'light.one':{state:'on',attributes:{supported_color_modes:['rgb']}},'light.two':{state:'off',attributes:{}}}};
o._areas=[{id:'room',entities:['light.one']}];
assert.equal(o.catalog().length,17);
assert.equal(o.suggestSections('room')[0].items.length,1);
assert.equal(o.managedConfig('light',{entity:'light.one'},'bubble',o._hass.states['light.one']).type,'custom:bubble-card');
assert.equal(o.managedConfig('energy',{entity:'sensor.power'},'apex',{}).series[0].entity,'sensor.power');
assert.equal(o.managedConfig('energy',{entity:'sensor.power'},'native',{}).type,'history-graph');
assert.equal(o.activeDetails({details:['light.one','light.two']}).active.length,1);
assert.ok(o.scheduleActions('light.one').some(([a])=>a==='brightness'));
assert.equal(o.nativeType('custom:hki-lab-card'),false);
assert.equal(o.historyPoints([{state:'unknown'},{state:'2',last_changed:'2026-12-07T12:00:00Z'}]).length,1);
console.log('HKI frontend smoke tests passed.');
