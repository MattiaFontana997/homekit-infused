"""Build an isolated Marketplace/HACS integration repository tree, never the legacy HKI sources."""
from pathlib import Path
import json
import shutil
import zipfile

root = Path(__file__).resolve().parent
seed = root / "seed"
out = root / "dist" / "hki-lab-marketplace"
out.mkdir(parents=True, exist_ok=True)
component = out / "custom_components" / "hki_lab"
component.mkdir(parents=True, exist_ok=True)
for name in ("__init__.py", "manifest.json"):
    shutil.copyfile(seed / "custom_components" / "hki_lab" / name, component / name)
static = component / "static"
static.mkdir(exist_ok=True)
shutil.copyfile(seed / "www" / "hki-lab-card.js", static / "hki-lab-card.js")
compile((component / "__init__.py").read_text(encoding="utf-8"), "__init__.py", "exec")
(out / "hacs.json").write_text(json.dumps({"name":"HKI Lab","homeassistant":"2026.12.0"},indent=2)+"\n",encoding="utf-8")
(out / "README.md").write_text("""# HKI Lab – preview

Independent HKI-style dashboard framework. This preview is not a production release.

After installing the integration, add `hki_lab:` to configuration.yaml and restart Home Assistant. Add the module resource `/hki_lab/static/hki-lab-card.js` in the dashboard resource settings (or merge it into existing YAML resources). Create a separate YAML dashboard with URL path `hki-lab`, using the example below. Do not overwrite an existing Home Assistant configuration.

    title: HKI
    views:
      - title: Home
        path: home
        type: panel
        cards:
          - type: custom:hki-lab-card
            title: greeting
            layout_key: home
            entities: []
            sections: []
      - title: Menu
        path: menu
        type: panel
        cards:
          - type: custom:hki-lab-card
            title: Menu
            layout_key: menu
            entities: []
            sections: []

Use the profile menu to create layouts. The lab-only quick actions and legacy scheduler require helpers and are not configured here. Community card resources must be installed separately in Home Assistant. No demo integration or real-device credentials are included.

The source is generated from independently authored lab files; no legacy project files or third-party bundles are copied. Confirm distribution rights and the chosen license before publishing this separate repository. Marketplace/HACS catalog submission and actual installation have not yet been validated.
""", encoding="utf-8")
archive = root / "dist" / "hki-lab-marketplace-preview.zip"
files = [out / "README.md",out / "hacs.json",component / "__init__.py",component / "manifest.json",static / "hki-lab-card.js"]
with zipfile.ZipFile(archive,"w",zipfile.ZIP_DEFLATED) as z:
    for f in files:
        z.write(f,f.relative_to(out))
print("Repository tree:",out)
print("ZIP:",archive)
