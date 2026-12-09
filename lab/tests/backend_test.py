"""Regression tests with real HA validators and isolated in-memory stores.

Run inside the existing HA container via Test-Beta.ps1. No runtime store is written.
"""
import asyncio
import copy
import inspect
import sys
import unittest
from datetime import datetime
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock, patch
from zoneinfo import ZoneInfo

sys.path.insert(0, '/config')
from custom_components import hki_lab as hki
from homeassistant.exceptions import Unauthorized


class MemoryStore:
    def __init__(self):
        self.saved = None
        self.fail = False

    async def async_save(self, value):
        if self.fail:
            raise OSError('simulated disk failure')
        self.saved = copy.deepcopy(value)


class Connection:
    def __init__(self, owner='alice', admin=True):
        self.user = NS(id=owner, is_admin=admin, is_active=True)
        self.result = None
        self.error = None

    def send_result(self, ident, result):
        self.result = result

    def send_error(self, ident, code, message):
        self.error = code


class BackendTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.state = {'views':{}, 'personal':{}, 'store':MemoryStore(),
                      'personal_store':MemoryStore(), 'lock':asyncio.Lock()}
        self.hass = NS(data={hki.DOMAIN:self.state},
                       auth=NS(async_get_user=AsyncMock(return_value=NS(id='alice',is_admin=True,is_active=True))),
                       states=NS(get=lambda ident:NS(state='on',attributes={'min_temp':10,'max_temp':30})),
                       services=NS(async_call=AsyncMock()))
        self.conn = Connection()

    async def call(self, handler, connection=None, **data):
        conn = connection or self.conn
        conn.error = None
        conn.result = None
        await inspect.unwrap(getattr(hki,handler))(self.hass,conn,{'id':1,**data})
        return conn

    def test_all_card_types_and_limits(self):
        domains = {'entities':'switch','info':'sensor','slider':'input_number','presence':'person',
                   'energy':'sensor','room':'group','appliance':'sensor','native':'sensor'}
        for kind in sorted(hki.TYPES):
            section = {'type':kind}
            if kind != 'quick':
                section['entities' if kind=='entities' else 'items'] = [domains.get(kind,kind)+'.demo']
            with self.subTest(kind=kind):
                self.assertEqual(hki.validate_sections([section])[0]['type'],kind)
        for value in ([{'type':'quick'}]*2,[{'type':'info','items':['sensor.x']*41}],
                      [{'type':'info','items':['sensor.x']*40}]*5,[{'type':'quick'}]*31,
                      [{'type':'camera','items':['light.wrong']}],
                      [{'type':'native','items':[{'entity':'sensor.x','native_type':'custom:hki-lab-card'}]}]):
            with self.subTest(value=str(value)[:80]), self.assertRaises((ValueError,TypeError)):
                hki.validate_sections(value)

    def test_invalid_favorites_and_paths(self):
        self.assertEqual(hki.clean_favorites(['light.a','light.a']),['light.a'])
        for value in (None,['invalid'],['sensor.x']*41,[123]):
            with self.assertRaises((ValueError,TypeError)):
                hki.clean_favorites(value)
        with self.assertRaises(ValueError):
            hki.clean_card({'entity':'group.demo','picture':'/local/../secret'},'room')

    def test_explicit_accessible_and_mushroom_renderers(self):
        for renderer in ('accessible','mushroom'):
            section={'type':'climate','renderer':renderer,'items':[{'entity':'climate.demo'}]}
            self.assertEqual(hki.validate_sections([section])[0]['renderer'],renderer)
            for kind in ('camera','energy'):
                with self.assertRaises(ValueError):
                    hki.validate_renderer(kind,renderer)

    async def test_admin_gates(self):
        for name in ('save_layout','manage_pages','header_save','backup_get','backup_restore',
                     'schedules_get','schedules_manage','quick_manage','pages_from_areas','setup_create','install_register','setup_inventory','setup_assign','setup_preview','header_suggest'):
            with self.subTest(handler=name), self.assertRaises(Unauthorized):
                getattr(hki,name)(self.hass,Connection('bob',False),{'id':1})

    async def test_shared_conflict_and_atomic_failure(self):
        await self.call('save_layout',view='home',revision=0,sections=[{'type':'quick'}])
        self.assertIsNone(self.conn.error)
        self.assertEqual(self.state['views']['home']['revision'],1)
        await self.call('save_layout',view='home',revision=0,sections=[])
        self.assertEqual(self.conn.error,'conflict')
        self.state['store'].fail=True
        await self.call('save_layout',view='home',revision=1,sections=[])
        self.assertEqual(self.conn.error,'save_failed')
        self.assertEqual(self.state['views']['home']['sections'][0]['type'],'quick')

    async def test_personal_isolation_reset_conflict(self):
        await self.call('personal_manage',operation='save',view='home',revision=0,sections=[{'type':'quick'}])
        self.assertIsNone(self.conn.error)
        await self.call('personal_manage',operation='favorites',favorites=['light.demo'])
        other=Connection('bob',False)
        await self.call('personal_manage',other,operation='favorites',favorites=['sensor.other'])
        self.assertEqual(self.state['personal']['alice']['favorites'],['light.demo'])
        self.assertEqual(self.state['personal']['bob']['favorites'],['sensor.other'])
        await self.call('personal_manage',operation='reset',view='home',revision=0)
        self.assertEqual(self.conn.error,'invalid_personal')
        await self.call('personal_manage',operation='reset',view='home',revision=1)
        self.assertIsNone(self.conn.error)
        self.assertIsNone(self.conn.result['personal']['sections'])
        self.assertEqual(self.conn.result['personal']['revision'],2)
        self.assertEqual(self.state['views'],{})

    async def test_nonadmin_native_layout_denied(self):
        await self.call('personal_manage',Connection('bob',False),operation='save',view='home',revision=0,
                        sections=[{'type':'native','items':['sensor.demo']}])
        self.assertNotIn('bob',self.state['personal'])

    async def test_layout_metadata_and_personal_read_isolation(self):
        self.state['personal']={'alice':{'favorites':['light.alice']},'bob':{'favorites':['light.bob']}}
        with patch.object(hki,'demo_entity_ids',return_value=['camera.demo','light.demo']), patch.object(hki,'list_areas',return_value=[]):
            conn=await self.call('get_layout',Connection('bob',False),view='home')
        self.assertEqual(conn.result['favorites'],['light.bob'])
        self.assertEqual(conn.result['still_cameras'],['camera.demo'])
        self.assertNotIn('areas',conn.result)
        self.assertNotIn('demo_entities',conn.result)

    async def test_personal_atomic_failure(self):
        self.state['personal_store'].fail=True
        await self.call('personal_manage',operation='favorites',favorites=['light.demo'])
        self.assertEqual(self.conn.error,'save_failed')
        self.assertEqual(self.state['personal'],{})

    async def test_backup_restore_disabled_schedules_and_private_exclusion(self):
        self.state['views']={'home':{'revision':4,'sections':[]}}
        self.state['personal']={'alice':{'favorites':['light.demo']}}
        schedule=dict(name='Test',entity='input_boolean.lab_living_room',action='turn_on',
                      trigger='time',time='12:00',days=[0],enabled=True)
        backup={'version':1,'views':{'_schedules':[schedule],
                '_pages':[{'id':'page_123456abcdef','name':'Stanza','floor':'Piano 2'}],
                'home':{'revision':1,'sections':[{'type':'quick'}]}}}
        await self.call('backup_restore',backup=backup)
        self.assertIsNone(self.conn.error)
        self.assertFalse(self.state['views']['_schedules'][0]['enabled'])
        self.assertEqual(self.state['views']['home']['revision'],5)
        self.assertEqual(self.state['views']['_pages'][0]['floor'],'Piano 2')
        self.assertEqual(self.state['personal']['alice']['favorites'],['light.demo'])
        await self.call('backup_get')
        self.assertNotIn('personal',self.conn.result)
        self.assertNotIn('favorites',str(self.conn.result))
        old=copy.deepcopy(self.state['views'])
        await self.call('backup_restore',backup={'version':1,'views':{'home':{'sections':[{'type':'invalid'}]}}})
        self.assertEqual(self.conn.error,'invalid_backup')
        self.assertEqual(self.state['views'],old)

    async def test_pages_crud(self):
        await self.call('manage_pages',operation='create',name='Collaudo',icon='mdi:home',floor='Piano 1')
        ident=self.conn.result['pages'][0]['id']
        await self.call('manage_pages',operation='update',page_id=ident,name='Stanza',icon='mdi:home',floor='Piano 2')
        self.assertEqual(self.conn.result['pages'][0]['floor'],'Piano 2')
        await self.call('manage_pages',operation='delete',page_id=ident)
        self.assertEqual(self.conn.result['pages'],[])

    async def test_room_setup_idempotent_preserves_home(self):
        self.state['views']['home']={'revision':9,'sections':[]}
        areas=[{'id':'room','name':'Stanza demo','entities':['light.demo','camera.demo']}]
        with patch.object(hki,'list_areas',return_value=areas):
            await self.call('setup_create',areas=['room'],create_home=True)
            self.assertEqual(self.conn.result['created'],1)
            self.assertFalse(self.conn.result['home_created'])
            await self.call('setup_create',areas=['room'],create_home=True)
            self.assertEqual(self.conn.result['created'],0)
        self.assertEqual(self.state['views']['home']['revision'],9)
        self.assertEqual(len(self.state['views']['_pages']),1)

    async def test_setup_preview_home_without_areas_and_signature(self):
        with patch.object(hki,'list_areas',return_value=[]):
            before=copy.deepcopy(self.state['views'])
            await self.call('setup_preview',areas=[],create_home=True,home_entities=['light.demo','camera.demo'])
            plan=self.conn.result
            self.assertEqual(self.state['views'],before)
            self.assertEqual(plan['rooms'],[])
            self.assertGreater(len(plan['home']),1)
            await self.call('setup_create',areas=[],create_home=True,home_entities=['light.demo'],signature=plan['signature'])
            self.assertEqual(self.conn.error,'invalid_setup')
            self.assertEqual(self.state['views'],before)
            await self.call('setup_create',areas=[],create_home=True,home_entities=['light.demo','camera.demo'],signature=plan['signature'])
            self.assertTrue(self.conn.result['home_created'])
            self.assertEqual(self.state['views']['home']['sections'],plan['home'])
            await self.call('setup_preview',areas=[],create_home=True,home_entities=['light.demo'])
            self.assertIsNone(self.conn.result['home'])
            self.assertTrue(self.conn.result['home_exists'])

    async def test_header_editor_conflict_guard(self):
        existing={"Luci":{"entities":["light.demo"],"hidden":False}}
        self.state["views"]["_header"]=copy.deepcopy(existing)
        await self.call("header_save",header={},expected={})
        self.assertEqual(self.conn.error,"invalid_header")
        self.assertEqual(self.state["views"]["_header"],existing)
        await self.call("header_save",header={},expected=existing)
        self.assertIsNone(self.conn.error)

    def test_header_suggestions_conservative_and_limited(self):
        def state(ident, cls=None):
            return NS(entity_id=ident, attributes={"device_class": cls})
        states=[state("binary_sensor.door","door"),state("binary_sensor.window","window"),
                state("binary_sensor.generic","opening"),state("binary_sensor.motion","motion"),
                state("binary_sensor.battery","battery"),state("input_boolean.light"),state("switch.config"),
                state("light.real"),state("camera.front"),state("alarm_control_panel.one")]
        plan=hki.header_candidates(states,{"switch.config"})
        self.assertEqual(plan["Porte"]["entities"],["binary_sensor.door"])
        self.assertEqual(plan["Finestre"]["entities"],["binary_sensor.window"])
        self.assertEqual(plan["Movimento"]["entities"],["binary_sensor.motion"])
        self.assertEqual(plan["Dispositivi"]["entities"],[])
        self.assertEqual(plan["Luci"]["entities"],["light.real"])
        self.assertEqual(plan["Telecamere"]["entities"],["camera.front"])
        self.assertEqual(plan["Sicurezza"]["alarm"],"alarm_control_panel.one")
        self.assertIn("binary_sensor.generic",plan["Sicurezza"]["entities"])
        self.assertNotIn("binary_sensor.motion",plan["Sicurezza"]["entities"])
        multiple=hki.header_candidates(states+[state("alarm_control_panel.two")])
        self.assertNotIn("alarm",multiple["Sicurezza"])
        self.assertEqual(multiple["Sicurezza"]["alarm_count"],2)
        many=hki.header_candidates([state(f"light.item_{i:03}") for i in range(205)])
        self.assertEqual(len(many["Luci"]["entities"]),200)
        self.assertEqual(many["Luci"]["total"],205)

    async def test_wizard_header_preview_atomic_and_preserves_saved(self):
        existing={"Luci":{"entities":[],"hidden":True}}
        self.state["views"]["_header"]=copy.deepcopy(existing)
        states=[NS(entity_id="light.demo",attributes={}),NS(entity_id="camera.demo",attributes={})]
        suggestions=hki.header_candidates(states)
        with patch.object(hki,'list_areas',return_value=[]), patch.object(hki,'detect_header_candidates',return_value=suggestions):
            params=dict(areas=[],create_home=False,auto_header=["Luci","Telecamere"])
            await self.call("setup_preview",**params)
            plan=self.conn.result
            self.assertEqual(list(plan["header"]),["Telecamere"])
            self.assertEqual(self.state["views"]["_header"],existing)
            self.state["store"].fail=True
            await self.call("setup_create",**params,signature=plan["signature"])
            self.assertEqual(self.conn.error,"invalid_setup")
            self.assertEqual(self.state["views"]["_header"],existing)
            self.state["store"].fail=False
            await self.call("setup_create",**params,signature=plan["signature"])
            self.assertEqual(self.conn.result["header_created"],1)
            self.assertEqual(self.state["views"]["_header"]["Luci"],existing["Luci"])
            self.assertEqual(self.state["views"]["_header"]["Telecamere"]["entities"],["camera.demo"])
            await self.call("setup_preview",**params)
            self.assertEqual(self.conn.result["header"],{})
            await self.call("setup_create",**params,signature=plan["signature"])
            self.assertEqual(self.conn.error,"invalid_setup")

    def test_setup_plan_floor_and_limits(self):
        area={'id':'room','name':'Cucina','floor':'Piano terra','entities':['light.demo']}
        plan=hki.build_setup_plan({},[area],True)
        self.assertEqual(plan['rooms'][0]['floor'],'Piano terra')
        self.assertTrue(hki.setup_compatible('light.demo'))
        self.assertFalse(hki.setup_compatible('script.demo'))
        self.assertFalse(hki.setup_compatible('light.demo/invalid'))
        with self.assertRaises(ValueError):
            hki.build_setup_plan({'_pages':[{'id':str(i)} for i in range(20)]},[area],True)

    async def test_setup_assignment_preserves_existing_area(self):
        registry=NS(async_get=lambda i:NS(device_id='device' if i=='light.assigned' else None,area_id=None,disabled_by=None),
                    async_update_entity=unittest.mock.Mock())
        devices=NS(async_get=lambda i:NS(area_id='old'))
        areas=NS(async_get_area=lambda i:NS(id=i))
        with patch.object(hki.er,'async_get',return_value=registry), patch.object(hki.dr,'async_get',return_value=devices), patch.object(hki.ar,'async_get',return_value=areas):
            await self.call('setup_assign',area_id='new',entities=['light.free','light.assigned'])
            self.assertEqual(self.conn.error,'invalid_assignment')
            registry.async_update_entity.assert_not_called()
            await self.call('setup_assign',area_id='new',entities=['light.free'])
            self.assertEqual(self.conn.result['assigned'],['light.free'])
            registry.async_update_entity.assert_called_once_with('light.free',area_id='new')

    async def test_quick_crud_and_invalid_numeric_values(self):
        action={'name':'Test','steps':[{'entity':'light.demo','action':'brightness','value':30}]}
        await self.call('quick_manage',operation='save',action=action)
        ident=self.conn.result['actions'][0]['id']
        await self.call('quick_manage',operation='delete',action_id=ident)
        self.assertEqual(self.conn.result['actions'],[])
        for number in (-1,101,0.5,float('nan'),float('inf'),True):
            with self.assertRaises(ValueError):
                hki.clean_quick_action({**action,'steps':[{'entity':'light.demo','action':'brightness','value':number}]},'test')

    def schedule(self, **overrides):
        now=datetime(2026,12,8,12,0,tzinfo=ZoneInfo('Europe/Rome'))
        value=dict(name='Test',entity='input_boolean.lab_living_room',action='turn_on',trigger='time',
                   time='12:00',days=[now.weekday()],enabled=True)
        value.update(overrides)
        return now,hki.clean_schedule(value,'alice','test')

    async def test_scheduler_execution_dedup_and_context(self):
        now,s=self.schedule()
        self.state['views']['_schedules']=[s]
        await hki.run_schedules(self.hass,'time',now)
        await hki.run_schedules(self.hass,'time',now)
        self.hass.services.async_call.assert_awaited_once()
        self.assertEqual(self.hass.services.async_call.call_args.kwargs['context'].user_id,'alice')

    async def test_scheduler_skips_inactive_owner_conditions_and_offline(self):
        for case in ('disabled','weekday','time','owner','condition','offline'):
            await self.asyncSetUp()
            now,s=self.schedule()
            if case=='disabled':s['enabled']=False
            if case=='weekday':s['days']=[(now.weekday()+1)%7]
            if case=='time':s['time']='12:01'
            if case=='owner':self.hass.auth.async_get_user.return_value=NS(is_admin=False,is_active=True)
            if case=='condition':s.update(condition_entity='sensor.condition',condition_state='off')
            if case=='offline':self.hass.states.get=lambda _:NS(state='unavailable',attributes={})
            self.state['views']['_schedules']=[s]
            await hki.run_schedules(self.hass,'time',now)
            with self.subTest(case=case):self.hass.services.async_call.assert_not_awaited()

    async def test_scheduler_sun_and_special_actions(self):
        for trigger,entity,action,value,service,field in (
            ('sunrise','light.demo','brightness',40,'turn_on','brightness_pct'),
            ('sunset','cover.demo','position',40,'set_cover_position','position'),
            ('time','climate.demo','temperature',22,'set_temperature','temperature')):
            await self.asyncSetUp()
            now,s=self.schedule(trigger=trigger,entity=entity,action=action,value=value)
            self.state['views']['_schedules']=[s]
            await hki.run_schedules(self.hass,trigger,now)
            args=self.hass.services.async_call.call_args.args
            self.assertEqual(args[1],service);self.assertEqual(args[2][field],value)

    def test_schedule_rejects_fractional_percentage(self):
        for action,entity in [('brightness','light.demo'),('position','cover.demo')]:
            with self.assertRaises(ValueError):
                self.schedule(action=action,entity=entity,value=12.5)

    async def test_scheduler_activates_scene_before_first_activation(self):
        now,s=self.schedule(entity='scene.demo',action='turn_on')
        self.hass.states.get=lambda _:NS(state='unknown',attributes={})
        self.state['views']['_schedules']=[s]
        await hki.run_schedules(self.hass,'time',now)
        self.hass.services.async_call.assert_awaited_once()


    def test_optional_extension_file_inventory(self):
        import tempfile
        from pathlib import Path
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            path=root/'www/community/kiosk-mode/kiosk-mode.js'
            path.parent.mkdir(parents=True)
            path.write_text('// test module',encoding='utf-8')
            info=hki.optional_file_status(folder)
            self.assertEqual(info['kiosk']['hacs_path'],'kiosk-mode/kiosk-mode.js')
            self.assertFalse(info['kiosk']['local'])
            self.assertIsNone(info['mushroom']['hacs_path'])

    def test_resource_registration_plan(self):
        path=hki.MODULE_PATH
        url=path+"?v=41"
        self.assertEqual(hki.own_resource_plan([],url)[0],"create")
        item={"id":"own","url":path+"?v=40","type":"module"}
        other={"id":"other","url":"/hacsfiles/example/card.js","type":"module"}
        self.assertEqual(hki.own_resource_plan([other,item],url),("update",item))
        self.assertEqual(hki.own_resource_plan([{**item,"url":url}],url)[0],"ready")
        self.assertEqual(hki.own_resource_plan([item,item],url)[0],"conflict")
        self.assertEqual(hki.own_resource_plan([{"url":hki.LAB_MODULE_PATH,"type":"module"}],url)[0],"conflict")
        self.assertEqual(hki.own_resource_plan([{**item,"type":"css"}],url)[0],"conflict")
        self.assertEqual(hki.resource_path("https://example.com"+path),"")

    async def test_resource_registration_storage_idempotence_and_yaml(self):
        from homeassistant.components.lovelace.const import LOVELACE_DATA
        items=[]
        async def create(data):
            items.append({"id":"own","url":data["url"],"type":data["res_type"]})
        async def update(ident,data):
            items[0].update(url=data["url"])
        resources=NS(async_get_info=AsyncMock(),async_items=lambda:items,
                     async_create_item=AsyncMock(side_effect=create),async_update_item=AsyncMock(side_effect=update))
        self.state["resource_lock"]=asyncio.Lock()
        self.hass.data[LOVELACE_DATA]=NS(resource_mode="storage",resources=resources)
        self.hass.async_add_executor_job=AsyncMock(return_value=41)
        self.assertEqual((await hki.ensure_hki_resource(self.hass))["status"],"create")
        self.assertEqual((await hki.ensure_hki_resource(self.hass))["status"],"ready")
        self.hass.async_add_executor_job.return_value=42
        self.assertEqual((await hki.ensure_hki_resource(self.hass))["status"],"update")
        resources.async_create_item.assert_awaited_once()
        resources.async_update_item.assert_awaited_once()
        self.hass.data[LOVELACE_DATA].resource_mode="yaml"
        self.assertEqual((await hki.ensure_hki_resource(self.hass))["status"],"yaml")
        self.assertEqual(len(items),1)


if __name__ == '__main__':
    unittest.main(testRunner=unittest.TextTestRunner(stream=sys.stdout, verbosity=2))
