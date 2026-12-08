$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    if (Get-Command node -ErrorAction SilentlyContinue) {
        node ./tests/ui-smoke.cjs
        if ($LASTEXITCODE -ne 0) { throw 'Frontend tests failed.' }
    } else { Write-Warning 'Node.js not found; frontend tests skipped.' }
    docker compose exec -T homeassistant python -m homeassistant --script check_config --config /config
    if ($LASTEXITCODE -ne 0) { throw 'HA configuration check failed.' }
    @'
import sys
from pathlib import Path
for source in ('__init__.py', 'config_flow.py'):
    path = Path('/config/custom_components/hki_lab') / source
    compile(path.read_text(encoding='utf-8'), str(path), 'exec')
sys.path.insert(0, "/config")
from custom_components.hki_lab import validate_sections, clean_header, clean_schedule, clean_quick_action, area_sections, layout_entities, initial_home
assert validate_sections([{"type":"light","title":"Luci","renderer":"bubble","popup":True,"items":[{"entity":"light.demo","span":"wide"}]}])[0]["popup"]
assert validate_sections([{"type":"energy","title":"Energia","renderer":"apex","items":[{"entity":"sensor.power"}]}])[0]["renderer"] == "apex"
assert clean_header({"Luci":{"entities":["light.demo","light.demo"]}})["Luci"]["entities"] == ["light.demo"]
base = dict(name="Test",entity="light.demo",action="brightness",trigger="time",time="12:30",days=[0,1],value=50,enabled=True)
assert clean_schedule(base,"test-user","test-id")["value"] == 50
for invalid in (dict(value=101),dict(days=[]),dict(action="unlock"),dict(time="25:00")):
    try:
        clean_schedule({**base, **invalid},"test-user","test-id")
    except (ValueError,TypeError):
        pass
    else:
        raise AssertionError(invalid)
quick = {"name":"Sera","icon":"mdi:moon","steps":[{"entity":"light.demo","action":"brightness","value":35},{"entity":"scene.demo","action":"turn_on"}]}
assert len(clean_quick_action(quick,"test")["steps"]) == 2
for invalid in ({"steps":[]},{"steps":[{"entity":"lock.demo","action":"unlock"}]},{"steps":[{"entity":"cover.demo","action":"position","value":101}]}):
    try:
        clean_quick_action({**quick, **invalid},"test")
    except (ValueError,TypeError):
        pass
    else:
        raise AssertionError(invalid)
assert {s["type"] for s in area_sections({"entities":["light.demo","sensor.temp","switch.demo","lock.demo"]})} == {"light","info","entities"}
mixed = validate_sections([{"type":"light","renderer":"auto","items":[{"entity":"light.demo","renderer":"button"},{"entity":"light.demo","renderer":"bubble"}]}])
assert [card["renderer"] for card in mixed[0]["items"]] == ["button","bubble"]
assert validate_sections([{"type":"camera","renderer":"advanced_camera","items":[{"entity":"camera.demo"}]}])[0]["renderer"] == "advanced_camera"
for invalid in ({"type":"light","renderer":"advanced_camera","items":[]},{"type":"camera","items":[{"entity":"camera.demo","renderer":"button"}]}):
    try:
        validate_sections([invalid])
    except ValueError:
        pass
    else:
        raise AssertionError(invalid)
assert validate_sections([{"type":"light","items":[{"entity":"light.demo","popup":True}]}])[0]["items"][0]["popup"]
assert layout_entities([{"type":"light","items":[{"entity":"light.demo"}]},{"type":"info","hidden":True,"items":[{"entity":"sensor.hidden"}]}]) == ["light.demo"]
home = initial_home([{"entities":["light.demo","camera.demo","light.demo"]}])
assert home[0]["type"] == "quick"
assert next(s for s in home if s["type"] == "camera")["items"][0]["popup"]
from custom_components.hki_lab import clean_favorites
assert clean_favorites(["light.one","light.one","sensor.two"]) == ["light.one","sensor.two"]
try:
    clean_favorites(["invalid"])
except ValueError:
    pass
else:
    raise AssertionError("Invalid favorite accepted")
from custom_components.hki_lab import clean_floor
assert clean_floor(" Piano terra ") == "Piano terra"
print("HKI backend validation tests passed.")
'@ | docker compose exec -T homeassistant python -
    if ($LASTEXITCODE -ne 0) { throw 'Backend tests failed.' }
    Write-Host 'Smoke checks complete. Test actual UI and scheduler separately.'
} finally { Pop-Location }
