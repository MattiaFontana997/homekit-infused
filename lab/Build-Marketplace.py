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
component_files = ("__init__.py", "manifest.json", "config_flow.py", "strings.json", "translations/en.json", "translations/it.json")
for name in component_files:
    dest = component / name
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(seed / "custom_components" / "hki_lab" / name, dest)
static = component / "static"
static.mkdir(exist_ok=True)
shutil.copyfile(seed / "www" / "hki-lab-card.js", static / "hki-lab-card.js")
for name in ("__init__.py", "config_flow.py"):
    compile((component / name).read_text(encoding="utf-8"), name, "exec")
(out / "hacs.json").write_text(json.dumps({"name":"HKI Lab","homeassistant":"2026.12.0"},indent=2)+"\n",encoding="utf-8")
(out / "README.md").write_text("""# HKI Lab – preview

Independent HKI-style dashboard framework. This preview is not a production release.

Install the integration files into custom_components/hki_lab and restart HA. Add HKI Lab through Settings > Devices & services > Add integration. Register /hki_lab/static/hki-lab-card.js as a JavaScript module in dashboard resources (storage resource mode), then reload. Create a new dashboard using HKI Lab in Community dashboards. Open it and choose M > Impostazioni HKI > Casa > Configura la casa. No manual YAML for the storage-mode path. Existing dashboards are not changed. For YAML-resource installations, resource registration still requires merging the module URL into the existing YAML configuration.

Use the profile menu to create layouts. The lab-only quick actions and legacy scheduler require helpers and are not configured here. Community card resources must be installed separately in Home Assistant. No demo integration or real-device credentials are included.

The source is generated from independently authored lab files; no legacy project files or third-party bundles are copied. Confirm distribution rights and the chosen license before publishing this separate repository. Marketplace/HACS catalog submission and actual installation have not yet been validated.
""", encoding="utf-8")
archive = root / "dist" / "hki-lab-marketplace-preview.zip"
files = [out / "README.md",out / "hacs.json",static / "hki-lab-card.js", *[component / name for name in component_files]]
for src in sorted((seed / "themes").glob("hki-*.yaml")):
    dest = out / "themes" / src.name
    dest.parent.mkdir(exist_ok=True)
    shutil.copyfile(src, dest)
    files.append(dest)
with zipfile.ZipFile(archive,"w",zipfile.ZIP_DEFLATED) as z:
    for f in files:
        z.write(f,f.relative_to(out))
print("Repository tree:",out)
print("ZIP:",archive)
