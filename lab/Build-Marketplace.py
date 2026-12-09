"""Build an isolated Marketplace/HACS integration repository tree, never the legacy HKI sources."""
from pathlib import Path
import json
import shutil
import zipfile
import hashlib
import re

root = Path(__file__).resolve().parent
seed = root / "seed"
out = root / "dist" / "hki-lab-marketplace"
out.mkdir(parents=True, exist_ok=True)
component = out / "custom_components" / "hki_lab"
component.mkdir(parents=True, exist_ok=True)
mapping = json.loads((root / "package-files.json").read_text(encoding="utf-8-sig"))
files = []
hashes = {}
for name, source in mapping.items():
    if Path(name).is_absolute() or Path(source).is_absolute() or ".." in Path(name).parts or ".." in Path(source).parts:
        raise ValueError("Package paths must stay inside the source and output trees")
    dest = out / name
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(seed / source, dest)
    hashes[name] = hashlib.sha256(dest.read_bytes()).hexdigest()
    files.append(dest)
static = component / "static"
revision = int(re.search(r"static resourceRevision\s*=\s*(\d+)", (static / "hki-lab-card.js").read_text(encoding="utf-8")).group(1))
for name in ("__init__.py", "config_flow.py"):
    compile((component / name).read_text(encoding="utf-8"), name, "exec")
(out / "hacs.json").write_text(json.dumps({"name":"HKI Lab","homeassistant":"2026.12.0"},indent=2)+"\n",encoding="utf-8")
(out / "README.md").write_text("""# HKI Lab – preview

Independent HKI-style dashboard framework. This preview is not a production release.

Install the integration files into custom_components/hki_lab and restart HA. Add HKI Lab through Settings > Devices & services > Add integration. In storage resource mode, the integration registers its own versioned JavaScript module /hki_lab/static/hki-lab-card.js?VERSION automatically, and updates the same resource when upgrading. Reload Home Assistant. Create a new dashboard using HKI Lab in Community dashboards. Open it and choose M > Impostazioni HKI > Casa > Configura la casa. Existing dashboards are not changed. For YAML-resource installations, merge the versioned URL into the existing YAML configuration.

Use the profile menu to create layouts. The lab-only quick actions and legacy scheduler require helpers and are not configured here. Optional extensions are installed separately via HACS. HKI detects known installed files/resources, offers registration for known installed HACS modules in storage mode, and never modifies YAML or downloads third-party modules automatically. No demo integration or real-device credentials are included.

The source is generated from independently authored lab files; no legacy project files or third-party bundles are copied. The isolated Docker installation and authenticated non-admin account were tested; see the repository TEST_REPORT.md for scope and limits. Marketplace/HACS submission and distribution rights remain separate checks.
""".replace("?VERSION", f"?v={revision}"), encoding="utf-8")
manifest = out / "package-manifest.json"
manifest.write_text(json.dumps({"schema": 1, "resourceRevision": revision, "files": hashes}, indent=2)+"\n", encoding="utf-8")
archive = root / "dist" / "hki-lab-marketplace-preview.zip"
files.extend([out / "README.md", out / "hacs.json", manifest])
with zipfile.ZipFile(archive,"w",zipfile.ZIP_DEFLATED) as z:
    for f in files:
        z.write(f,f.relative_to(out))
print("Repository tree:",out)
print("ZIP:",archive)
