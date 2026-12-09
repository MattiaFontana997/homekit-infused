// Run with Node.js 20+: node lab/tests/ui-smoke.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const js=fs.readFileSync(path.join(__dirname,'../seed/www/hki-lab-card.js'),'utf8');
const C=new Function('HTMLElement','customElements',js+'\nreturn HkiLabCard;')(class {},{get:()=>undefined,define:()=>{}});
const o=Object.create(C.prototype);
assert.match(fs.readFileSync(path.join(__dirname,'../seed/configuration.yaml'),'utf8'),new RegExp('hki-lab-card\\.js\\?v='+C.resourceRevision+'\\s'));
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
assert.ok(o.quickServices('script.demo').some(([a])=>a==='turn_on'));
assert.equal(o.quickServices('lock.demo').length,0);
o._hass.states['sensor.temp']={state:'unavailable',attributes:{friendly_name:'Temperatura cucina'}};
assert.equal(o.searchDevices('cucina','sensor','offline').length,1);
assert.equal(o.searchDevices('','light').length,2);
assert.equal(o.searchDevices('missing').length,0);
assert.equal(o.managedConfig('camera',{entity:'camera.test'},'advanced_camera',{attributes:{supported_features:2}}).cameras[0].camera_entity,'camera.test');
assert.equal(o.managedConfig('light',{entity:'light.one'},'button',{}).type,'custom:button-card');
assert.ok(o.managedRenderers('camera').some(([k])=>k==='advanced_camera'));
assert.ok(!o.managedRenderers('camera').some(([k])=>k==='button'));
assert.ok(o.managedRenderers('climate').some(([k])=>k==='mushroom'));
assert.ok(o.managedRenderers('climate').some(([k])=>k==='accessible'));
assert.ok(!o.managedRenderers('camera').some(([k])=>k==='mushroom'));
o._demoIds=['light.one','camera.demo'];
for(const [id,state] of Object.entries(o._hass.states))state.entity_id=id;
o._hass.states['camera.demo']={entity_id:'camera.demo',state:'idle',attributes:{}};
const demo=o.demoDefaults([]);
assert.equal(demo.find(s=>s.title==='Confronto stili illuminazione').items.length,4);
assert.ok(demo.some(s=>s.renderer==='advanced_camera'));
assert.equal(o.previewConfig({type:'camera'},{entity:'camera.demo',renderer:'advanced_camera'}).type,'tile');
assert.equal(o.previewConfig({type:'native'},{entity:'light.one',native_type:'custom:untrusted'}).type,'tile');
const alerts=o.healthAlerts({
 'alarm_control_panel.home':{state:'triggered',attributes:{}},
 'sensor.battery':{state:'15',attributes:{device_class:'battery',unit_of_measurement:'%'}},
 'sensor.voltage':{state:'3',attributes:{device_class:'battery',unit_of_measurement:'V'}},
 'sensor.unknown':{state:'unknown',attributes:{}},
 'sensor.offline':{state:'unavailable',attributes:{}},
 'binary_sensor.battery':{state:'on',attributes:{device_class:'battery'}},
 'vacuum.demo':{state:'docked',attributes:{battery_level:10}},
 'sensor.empty':{state:'on',attributes:{battery_level:''}}
},20);
assert.equal(alerts.length,5);
assert.equal(alerts[0].kind,'alarm');
assert.equal(alerts.filter(a=>a.kind==='battery').length,3);
assert.equal(o.healthAlerts({'sensor.battery':{state:'15',attributes:{device_class:'battery',unit_of_measurement:'%'}}},10).length,0);
const history=o.layoutHistory([{title:'A'}]);history.record([{title:'B'}]);history.record([{title:'C'}]);
assert.equal(history.undo()[0].title,'B');assert.equal(history.redo()[0].title,'C');
history.undo();history.record([{title:'D'}]);assert.equal(history.canRedo(),false);
assert.equal(history.undo()[0].title,'B');
assert.equal(o.canDuplicate([{type:'quick'}],{type:'quick'}),false);
assert.equal(o.canDuplicate([{type:'light',items:[{entity:'light.one'}]}],{type:'light',items:[{entity:'light.one'}]},true),true);
const prefs=o.normalizePreferences({palette:'graphite',style:'soft',density:'compact',nav:'bottom',batteryThreshold:15});
assert.equal(prefs.density,'compact');
assert.equal(prefs.nav,'bottom');
assert.equal(prefs.batteryThreshold,15);
assert.equal('palette' in prefs,false);
assert.equal('style' in prefs,false);
assert.equal(o.normalizePreferences(null).batteryThreshold,20);
assert.equal(js.includes(':host([data-palette='),false);
assert.equal(js.slice(js.indexOf(':host {'),js.indexOf('*{box-sizing')).includes('--ha-card-border-radius:'),false);
const room=o.roomStatus(['light.one','light.one','cover.blind','binary_sensor.door','sensor.offline','sensor.hidden'],{'light.one':{state:'on'},'cover.blind':{state:'open'},'binary_sensor.door':{state:'on',attributes:{device_class:'door'}},'sensor.offline':{state:'unavailable'}});
assert.equal(room.total,4);assert.equal(room.lights,1);assert.equal(room.open,2);assert.equal(room.offline,1);
assert.equal(o.previewConfig({type:'light'},{entity:'light.one',popup:true}).type,'tile');
assert.equal(o.normalizePreferences({deviceProfile:'wall'}).deviceProfile,'wall');
assert.equal(o.normalizePreferences({deviceProfile:'invalid'}).deviceProfile,'auto');
assert.equal(o.normalizePreferences({}).deviceProfile,'auto');
const energy=o.normalizeEnergy({power:'sensor.p',daily:'sensor.d',monthly:'sensor.m',rate:0.28});
const measured=o.energySummary(energy,{'sensor.p':{state:'0.428',attributes:{unit_of_measurement:'kW'}},'sensor.d':{state:'8400',attributes:{unit_of_measurement:'Wh'}},'sensor.m':{state:'186',attributes:{unit_of_measurement:'kWh'}}});
assert.equal(measured.power,428);assert.equal(measured.daily,8.4);assert.equal(measured.monthly,186);assert.ok(Math.abs(measured.monthlyCost-52.08)<0.0001);
assert.equal(o.energyNumber({state:'100',attributes:{unit_of_measurement:'W'}},'energy'),null);
assert.equal(o.energyNumber({state:'unknown',attributes:{unit_of_measurement:'kWh'}},'energy'),null);
assert.equal(o.normalizeEnergy({rate:'0.28',power:'switch.demo'}).rate,null);
assert.equal(o.normalizeEnergy({rate:'0.28',power:'switch.demo'}).power,'');
assert.equal(o.energySummary(o.normalizeEnergy({}),{}).monthlyCost,null);
assert.ok(js.includes("hki_lab/personal/manage"));
assert.ok(js.includes("this._personal.sections"));
const floors=o.groupPages([{name:'Camera',floor:'Piano 2'},{name:'Garage'},{name:'Cucina',floor:'Piano 1'},{name:'Bagno',floor:'Piano 1'}]);
assert.equal(floors[0][0],'Piano 1');assert.equal(floors[0][1].length,2);assert.equal(floors[2][0],'');
const dashboard=C.dashboardConfig();
assert.equal(dashboard.views.length,2);
assert.equal(dashboard.views[0].cards[0].type,'custom:hki-lab-card');
assert.equal(dashboard.views[1].cards[0].layout_key,'menu');
assert.equal(dashboard.views[0].cards[0].portable_dashboard,true);
const stillCamera={attributes:{supported_features:0}};
assert.equal(o.cameraSupportsStream(stillCamera),false);
assert.equal(o.cameraSupportsStream({attributes:{supported_features:3}}),true);
assert.equal(o.cameraSupportsStream(undefined),false);
const still=o.managedConfig('camera',{entity:'camera.demo'},'advanced_camera',stillCamera);
assert.equal(still.type,'picture-entity');assert.equal(still.camera_view,'auto');assert.equal(still.tap_action.action,'none');assert.equal(still.hold_action.action,'none');
assert.equal(o.managedConfig('camera',{entity:'camera.demo'},'advanced_camera',{attributes:{supported_features:2}}).type,'custom:advanced-camera-card');
o._stillCameras=new Set(['camera.demo']);
assert.equal(o.cameraSupportsStream({entity_id:'camera.demo',attributes:{supported_features:3}}),false);
assert.equal(o.cameraSupportsStream({entity_id:'camera.other',attributes:{supported_features:3}}),true);
const pickerRows=[{id:'light.one',name:'Lùce grande',domain:'light',area:{id:'room',name:'Cucina'}},{id:'cover.two',name:'Tenda',domain:'cover',area:{id:'',name:'Senza stanza'}}];
assert.equal(o.filterPickerRows(pickerRows,{query:'luce cucina'}).length,1);
assert.equal(o.filterPickerRows(pickerRows,{area:''}).length,1);
assert.equal(o.filterPickerRows(pickerRows,{domain:'light',selectedOnly:true,selected:new Set()}).length,0);
assert.equal(o.headerSuggested('Luci','light.one'),true);
assert.equal(o.headerSuggested('Luci','cover.one'),false);
assert.ok(o.iconChoices().includes('mdi:home'));
const presentation=o.normalizeHeaderPresentation({order:['action:energy','profile','action:energy'],hidden:['profile','action:search'],icons:{'action:search':'mdi:magnify','action:energy':'bad'},size:'large'},['action:search','action:energy','profile']);
assert.equal(presentation.order.join(','),'action:energy,action:search');
assert.equal(presentation.hidden.join(','),'action:search');
assert.equal(presentation.icons['action:energy'],undefined);
assert.equal(presentation.size,'large');
// URL APIs available in Node.js; tested separately from isolated pure-logic evaluation.
assert.equal(o.chromeMode('?hide_header&hide_sidebar'),'both');
assert.equal(o.chromeMode('?kiosk&disable_km'),'restore');
assert.equal(o.chromePath('/hki-lab/menu?hki_page=page_abc&hide_sidebar','header'),'/hki-lab/menu?hki_page=page_abc&hide_header=');
console.log('HKI frontend smoke tests passed.');
