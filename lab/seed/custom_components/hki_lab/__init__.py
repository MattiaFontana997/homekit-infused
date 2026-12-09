"""Persistent and validated HKI Lab layouts."""
import asyncio
import hashlib
import json
import re
import uuid
import logging
from pathlib import Path
from urllib.parse import urlsplit
from homeassistant.components.lovelace.const import LOVELACE_DATA, MODE_STORAGE
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import Context
from homeassistant.helpers.event import async_track_time_change, async_track_sunrise, async_track_sunset
from homeassistant.util import dt as dt_util
from homeassistant.helpers import area_registry as ar, device_registry as dr, floor_registry as fr
import voluptuous as vol
import yaml
from homeassistant.components import websocket_api
from homeassistant.helpers.storage import Store
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.entity_platform import async_get_platforms

DOMAIN = "hki_lab"
_LOGGER = logging.getLogger(__name__)
MODULE_PATH = '/hki_lab/static/hki-lab-card.js'
LAB_MODULE_PATH = '/local/hki-lab-card.js'
OPTIONAL_RESOURCES = {
    'kiosk': ('kiosk-mode/kiosk-mode.js', 'kiosk-mode.js'),
    'mushroom': ('lovelace-mushroom/mushroom.js', 'hki-vendor/mushroom-5.4.0.js'),
    'bubble': ('Bubble-Card/bubble-card.js', 'hki-vendor/bubble-card.js'),
    'apex': ('apexcharts-card/apexcharts-card.js', 'hki-vendor/apexcharts-card.js'),
    'button': ('button-card/button-card.js', 'hki-vendor/button-card.js'),
    'advanced_camera': ('advanced-camera-card/advanced-camera-card.js', 'hki-vendor/advanced-camera-card/advanced-camera-card.js'),
}
CONFIG_SCHEMA = vol.Schema({vol.Optional(DOMAIN): vol.Any(None, {})}, extra=vol.ALLOW_EXTRA)
ENTITY = re.compile(r"^[a-z0-9_]+\.[a-z0-9_]+$")
TYPES = {"entities", "info", "quick", "slider", "presence", "climate", "cover", "light", "camera", "media_player", "vacuum", "alarm_control_panel", "energy", "calendar", "room", "appliance", "native"}
WIDTHS = {"full", "half", "third", "two-thirds"}


def clean_text(value, limit=80):
    if not isinstance(value, str) or len(value) > limit:
        raise ValueError("Invalid text field")
    return value


def clean_card(value, kind):
    card = {"entity": value} if isinstance(value, str) else value
    if not isinstance(card, dict):
        raise ValueError("Invalid card")
    entity = card.get("entity")
    if not isinstance(entity, str) or len(entity) > 160 or not ENTITY.fullmatch(entity):
        raise ValueError("Invalid entity ID")
    domain = entity.split(".")[0]
    if kind == "entities" and not (domain in {"light", "switch"} or entity.startswith("input_boolean.lab_")):
        raise ValueError("Unsupported control entity")
    if kind in {"climate", "cover", "light", "camera", "media_player", "vacuum", "alarm_control_panel", "calendar"} and domain != kind:
        raise ValueError("Card requires matching entity domain")
    if kind == "energy" and domain != "sensor":
        raise ValueError("Energy card requires sensor")
    if kind == "room" and domain != "group":
        raise ValueError("Room card requires group")
    if kind == "appliance" and domain not in {"sensor", "binary_sensor", "switch", "select", "number", "input_boolean"}:
        raise ValueError("Unsupported appliance entity")
    if kind == "slider" and domain != "input_number":
        raise ValueError("Slider requires input_number")
    if kind == "presence" and domain != "person":
        raise ValueError("Presence requires person")
    if kind == "info" and domain not in {"sensor", "binary_sensor", "weather", "input_number", "person", "input_boolean"}:
        raise ValueError("Unsupported information entity")
    if isinstance(value, str) and kind == "entities":
        return entity
    result = {"entity": entity}
    for key in ("name", "icon", "on_label", "off_label", "unit", "description"):
        if key in card:
            result[key] = clean_text(card[key], 160 if key == "description" else 80)
    if "renderer" in card:
        renderer = card["renderer"]
        validate_renderer(kind, renderer)
        result["renderer"] = renderer
    if card.get("popup") is True and kind in {"climate", "cover", "light", "media_player", "vacuum", "alarm_control_panel", "camera", "presence", "slider", "energy"}:
        result["popup"] = True
    if card.get("span") in ("normal", "wide"):
        result["span"] = card["span"]
    if kind == "native":
        options = card.get("native_options", {})
        if not isinstance(options, dict) or len(json.dumps(options)) > 12000:
            raise ValueError("Invalid native options")
        result["native_options"] = options
        native_type = clean_text(card.get("native_type", "tile"))
        native_types = {"tile", "entity", "gauge", "sensor", "thermostat", "light", "media-control", "weather-forecast"}
        if native_type not in native_types and (
            not re.fullmatch(r"custom:[a-z0-9][a-z0-9-]{0,62}", native_type) or native_type == "custom:hki-lab-card"
        ):
            raise ValueError("Invalid native card type")
        result["native_type"] = native_type
    if kind == "room" and "picture" in card:
        picture = clean_text(card["picture"], 160)
        if not re.fullmatch(r"/local/[a-zA-Z0-9_./ -]+", picture) or ".." in picture:
            raise ValueError("Invalid local room picture")
        result["picture"] = picture
    if card.get("tone") in ("light", "comfort", "security", "opening"):
        result["tone"] = card["tone"]
    return result


def validate_renderer(kind, renderer):
    managed = {"climate", "cover", "light", "media_player", "vacuum", "alarm_control_panel", "camera", "presence", "slider", "energy"}
    if kind not in managed or renderer not in ("auto", "accessible", "mushroom", "native", "hki", "thermostat", "bubble", "apex", "button", "advanced_camera"):
        raise ValueError("Invalid card renderer")
    if renderer in ("accessible", "mushroom") and kind in {"camera", "energy"}:
        raise ValueError("Unsupported accessible or Mushroom type")
    if renderer == "thermostat" and kind != "climate":
        raise ValueError("Thermostat requires climate")
    if renderer == "bubble" and kind not in {"climate", "cover", "light", "media_player", "slider"}:
        raise ValueError("Unsupported Bubble type")
    if renderer == "apex" and kind != "energy":
        raise ValueError("ApexCharts requires energy")
    if renderer == "button" and kind not in {"light", "cover", "presence", "media_player", "vacuum", "climate"}:
        raise ValueError("Unsupported Button Card type")
    if renderer == "advanced_camera" and kind != "camera":
        raise ValueError("Advanced Camera Card requires camera")


def validate_sections(sections):
    if not isinstance(sections, list) or len(sections) > 30:
        raise ValueError("Maximum 30 sections")
    cleaned = []
    quick = False
    total = 0
    for section in sections:
        if not isinstance(section, dict):
            raise ValueError("Invalid section")
        kind = section.get("type")
        width = section.get("width", "full")
        if kind not in TYPES or width not in WIDTHS:
            raise ValueError("Invalid section type or width")
        result = {"type": kind, "title": clean_text(section.get("title", "Sezione")),
                  "width": width, "hidden": bool(section.get("hidden", False))}
        if "icon" in section:
            result["icon"] = clean_text(section["icon"])
        if section.get("popup") is True and kind != "quick":
            result["popup"] = True
        if "renderer" in section:
            renderer = section["renderer"]
            validate_renderer(kind, renderer)
            result["renderer"] = renderer
        if kind == "quick":
            if quick:
                raise ValueError("Only one quick action section per view")
            quick = True
        else:
            key = "entities" if kind == "entities" else "items"
            cards = section.get(key, [])
            if not isinstance(cards, list) or len(cards) > 40:
                raise ValueError("Maximum 40 cards per section")
            total += len(cards)
            if total > 160:
                raise ValueError("Maximum 160 cards per view")
            result[key] = [clean_card(card, kind) for card in cards]
            if kind == "entities":
                columns = section.get("columns", 4)
                if type(columns) is not int or not 1 <= columns <= 6:
                    raise ValueError("Columns must be between 1 and 6")
                result["columns"] = columns
        cleaned.append(result)
    if len(json.dumps(cleaned)) > 100_000:
        raise ValueError("Layout too large")
    return cleaned


async def async_setup(hass, config):
    if DOMAIN in config:
        await async_initialize(hass)
    return True


async def async_setup_entry(hass, entry):
    await async_initialize(hass)
    try:
        result = await ensure_hki_resource(hass)
        if result["status"] in {"conflict", "yaml", "missing"}:
            _LOGGER.info("HKI resource setup: %s", result["status"])
    except Exception:
        # Keep layout APIs available and report resource problems separately.
        _LOGGER.warning("Unable to register HKI frontend resource; check Lovelace resources", exc_info=True)
    return True


def read_hki_themes(config_dir):
    """Load fixed bundled theme files; no global HA theme registry mutation."""
    root = Path(config_dir) / "themes"
    result = {}
    for slug, name in (("air", "HKI Air"), ("obsidian", "HKI Obsidian"), ("glass", "HKI Glass")):
        path = root / f"hki-{slug}.yaml"
        if path.is_file():
            with path.open(encoding="utf-8") as handle:
                data = yaml.safe_load(handle)
            if isinstance(data, dict) and isinstance(data.get(name), dict):
                result[slug] = data[name]
    return result


@websocket_api.websocket_command({vol.Required("type"): "hki_lab/themes/get"})
@websocket_api.async_response
async def themes_get(hass, connection, msg):
    try:
        connection.send_result(msg["id"], await hass.async_add_executor_job(read_hki_themes, hass.config.config_dir))
    except Exception:
        connection.send_error(msg["id"], "themes_failed", "Unable to load HKI themes")


def resource_path(url):
    """Match only same-origin resource paths, never remote URLs."""
    if not isinstance(url, str):
        return ""
    try:
        parts = urlsplit(url)
        if parts.scheme or parts.netloc:
            return ""
        return parts.path
    except ValueError:
        return ""


def own_resource_plan(items, url):
    """Never alter third-party resources or silently resolve duplicates."""
    owned = [item for item in items if resource_path(item.get("url")) == MODULE_PATH]
    aliases = [item for item in items if resource_path(item.get("url")) == LAB_MODULE_PATH]
    if aliases or len(owned) > 1 or any(item.get("type") != "module" for item in owned):
        return "conflict", None
    if not owned:
        return "create", None
    if owned[0].get("url") == url:
        return "ready", owned[0]
    return "update", owned[0]


def packaged_revision(frontend):
    if not frontend.is_file():
        return None
    match = re.search(r"static resourceRevision\s*=\s*(\d+)", frontend.read_text(encoding="utf-8"))
    return int(match.group(1)) if match else None


async def ensure_hki_resource(hass):
    """Register/update only the packaged HKI module using HA's storage collection."""
    frontend = Path(__file__).parent / "static" / "hki-lab-card.js"
    revision = await hass.async_add_executor_job(packaged_revision, frontend)
    if revision is None:
        return {"status": "missing"}
    data = hass.data.get(LOVELACE_DATA)
    if data is None or data.resource_mode != MODE_STORAGE:
        return {"status": "yaml"}
    async with hass.data[DOMAIN]["resource_lock"]:
        await data.resources.async_get_info()
        url = f"{MODULE_PATH}?v={revision}"
        action, item = own_resource_plan(data.resources.async_items(), url)
        if action == "create":
            await data.resources.async_create_item({"url": url, "res_type": "module"})
        elif action == "update":
            await data.resources.async_update_item(item["id"], {"url": url, "res_type": "module"})
        return {"status": action, "revision": revision}


def optional_file_status(config_path):
    """Inspect only fixed known extension paths, never arbitrary client paths."""
    root = Path(config_path) / "www"
    result = {}
    for key, (community, local) in OPTIONAL_RESOURCES.items():
        # HACS folder names can differ in casing. Only accept the exact known
        # directory/entrypoint or its lowercase counterpart.
        candidates = [community, community.lower()]
        community_path = next((name for name in candidates if (root / "community" / name).is_file()), None)
        result[key] = {"hacs_path": community_path, "local": (root / local).is_file()}
    return result


async def dependency_inventory(hass):
    data = hass.data.get(LOVELACE_DATA)
    items = []
    mode = "unknown"
    if data is not None:
        mode = data.resource_mode
        await data.resources.async_get_info()
        items = data.resources.async_items() or []
    registered = {resource_path(item.get("url")) for item in items if item.get("type") == "module"}
    hacs_available = bool(hass.config_entries.async_entries("hacs"))
    files = await hass.async_add_executor_job(optional_file_status, hass.config.config_dir)
    providers = {}
    for key, (community, local) in OPTIONAL_RESOURCES.items():
        file = files[key]
        hacs_path = file["hacs_path"]
        paths = {f"/hacsfiles/{name}" for name in (community, community.lower())}
        paths |= {f"/local/community/{name}" for name in (community, community.lower())}
        paths.add(f"/local/{local}")
        providers[key] = {
            "registered": bool(registered & paths),
            "installed": bool(hacs_path or file["local"]),
            "lab_module": f"/local/{local}" if file["local"] else None,
            "can_register": mode == MODE_STORAGE and hacs_available and bool(hacs_path) and not bool(registered & paths),
        }
    return {"resource_mode": mode, "hacs": hacs_available, "providers": providers}


@websocket_api.websocket_command({vol.Required("type"): "hki_lab/install/status"})
@websocket_api.async_response
async def install_status(hass, connection, msg):
    try:
        connection.send_result(msg["id"], await dependency_inventory(hass))
    except Exception:
        connection.send_error(msg["id"], "status_failed", "Unable to inspect frontend resources")


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "hki_lab/install/register",
    vol.Required("provider"): vol.In(list(OPTIONAL_RESOURCES)),
})
@websocket_api.async_response
async def install_register(hass, connection, msg):
    try:
        data = hass.data.get(LOVELACE_DATA)
        if data is None or data.resource_mode != MODE_STORAGE:
            raise ValueError("Resources are managed in YAML; HKI does not modify them")
        key = msg["provider"]
        async with hass.data[DOMAIN]["resource_lock"]:
            status = await dependency_inventory(hass)
            if not status["providers"][key]["registered"]:
                if not status["providers"][key]["can_register"]:
                    raise ValueError("Install the extension through HACS first")
                files = await hass.async_add_executor_job(optional_file_status, hass.config.config_dir)
                path = files[key]["hacs_path"]
                if not path:
                    raise ValueError("Install the extension through HACS first")
                await data.resources.async_create_item({"url": f"/hacsfiles/{path}", "res_type": "module"})
        connection.send_result(msg["id"], await dependency_inventory(hass))
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_install", str(err))
    except Exception:
        connection.send_error(msg["id"], "install_failed", "Unable to register extension resource")


async def async_initialize(hass):
    if DOMAIN in hass.data:
        return
    frontend = Path(__file__).parent / "static" / "hki-lab-card.js"
    if await hass.async_add_executor_job(frontend.is_file):
        await hass.http.async_register_static_paths([StaticPathConfig("/hki_lab/static/hki-lab-card.js", str(frontend), False)])
    store = Store(hass, 1, "hki_lab.layouts")
    data = await store.async_load()
    personal_store = Store(hass, 1, "hki_lab.personal")
    personal = await personal_store.async_load()
    hass.data[DOMAIN] = {"store": store, "views": data if isinstance(data, dict) else {}, "lock": asyncio.Lock(),
                         "personal_store": personal_store, "personal": personal if isinstance(personal, dict) else {}, "resource_lock": asyncio.Lock()}
    websocket_api.async_register_command(hass, get_layout)
    websocket_api.async_register_command(hass, save_layout)
    websocket_api.async_register_command(hass, manage_pages)
    for command in (header_save, backup_get, backup_restore, schedules_get, schedules_manage, quick_manage, pages_from_areas, setup_create, setup_inventory, setup_assign, setup_preview, header_suggest, personal_manage, install_status, install_register, themes_get):
        websocket_api.async_register_command(hass, command)
    async def tick(now):
        await run_schedules(hass, "time", dt_util.as_local(now))
    async def sunrise():
        await run_schedules(hass, "sunrise", dt_util.now())
    async def sunset():
        await run_schedules(hass, "sunset", dt_util.now())
    async_track_time_change(hass, tick, second=0)
    async_track_sunrise(hass, sunrise)
    async_track_sunset(hass, sunset)
    return True


def demo_entity_ids(hass):
    """Discover actual entities provided by the demo integration."""
    registry = er.async_get(hass)
    ids = {entry.entity_id for entry in registry.entities.values() if entry.platform == "demo"}
    for platform in async_get_platforms(hass, "demo"):
        ids.update(platform.entities)
    return sorted(entity_id for entity_id in ids if hass.states.get(entity_id) is not None)


@websocket_api.websocket_command({
    vol.Required("type"): "hki_lab/layout/get",
    vol.Required("view"): vol.Match(r"^(home|menu|demo|page_[a-f0-9]{12})$"),
})
@websocket_api.async_response
async def get_layout(hass, connection, msg):
    state = hass.data[DOMAIN]
    async with state["lock"]:
        pages = state["views"].get("_pages", [])
        if msg["view"].startswith("page_") and not any(p["id"] == msg["view"] for p in pages):
            connection.send_error(msg["id"], "not_found", "Page not found")
            return
        result = dict(state["views"].get(msg["view"], {"revision": 0, "sections": None}))
        own = state["personal"].get(connection.user.id, {})
        result["personal"] = own.get("layouts", {}).get(msg["view"], {"revision": 0, "sections": None})
        result["favorites"] = own.get("favorites", [])
        result["pages"] = pages
        result["room_entities"] = {page["id"]: layout_entities(state["views"].get(page["id"], {}).get("sections")) for page in pages}
        result["header"] = state["views"].get("_header", {})
        result["quick_actions"] = state["views"].get("_quick_actions", [])
        # HA DemoCamera advertises STREAM but inherits stream_source() -> None.
        # Report known demo cameras independently of their misleading feature flag.
        demo_ids = demo_entity_ids(hass)
        result["still_cameras"] = [ident for ident in demo_ids if ident.startswith("camera.")]
        if connection.user.is_admin:
            result["areas"] = list_areas(hass)
        if msg["view"] == "demo":
            result["demo_entities"] = demo_ids
        connection.send_result(msg["id"], result)


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "hki_lab/layout/save",
    vol.Required("view"): vol.Match(r"^(home|menu|demo|page_[a-f0-9]{12})$"),
    vol.Required("revision"): vol.All(int, vol.Range(min=0)),
    vol.Required("sections"): list,
})
@websocket_api.async_response
async def save_layout(hass, connection, msg):
    try:
        sections = validate_sections(msg["sections"])
    except (ValueError, TypeError) as err:
        connection.send_error(msg["id"], "invalid_layout", str(err))
        return
    state = hass.data[DOMAIN]
    async with state["lock"]:
        if msg["view"].startswith("page_") and not any(p["id"] == msg["view"] for p in state["views"].get("_pages", [])):
            connection.send_error(msg["id"], "not_found", "Page not found")
            return
        current = state["views"].get(msg["view"], {"revision": 0})
        if current["revision"] != msg["revision"]:
            connection.send_error(msg["id"], "conflict", "Layout changed. Reopen editor.")
            return
        result = {"revision": current["revision"] + 1, "sections": sections}
        updated = {**state["views"], msg["view"]: result}
        try:
            await state["store"].async_save(updated)
        except Exception:
            connection.send_error(msg["id"], "save_failed", "Unable to save layout")
            return
        state["views"] = updated
        connection.send_result(msg["id"], result)


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "hki_lab/pages/manage",
    vol.Required("operation"): vol.In(["create", "update", "delete"]),
    vol.Optional("page_id"): vol.Match(r"^page_[a-f0-9]{12}$"),
    vol.Optional("name"): str,
    vol.Optional("icon"): str,
    vol.Optional("floor"): str,
})
@websocket_api.async_response
async def manage_pages(hass, connection, msg):
    state = hass.data[DOMAIN]
    async with state["lock"]:
        updated = dict(state["views"])
        pages = [dict(p) for p in updated.get("_pages", [])]
        operation = msg["operation"]
        page_id = msg.get("page_id")
        index = next((i for i, p in enumerate(pages) if p["id"] == page_id), None)
        if operation != "create" and index is None:
            connection.send_error(msg["id"], "not_found", "Page not found")
            return
        if operation == "delete":
            pages.pop(index)
            updated.pop(page_id, None)
        else:
            try:
                name = clean_text(msg.get("name", "").strip(), 60)
                icon = clean_text(msg.get("icon", "").strip(), 80)
                floor = clean_floor(msg.get("floor", "" if index is None else pages[index].get("floor", "")))
                if not name or (icon and not re.fullmatch(r"mdi:[a-z0-9-]+", icon)):
                    raise ValueError("Invalid name or icon")
                if operation == "create":
                    if len(pages) >= 20:
                        raise ValueError("Maximum 20 custom pages")
                    page_id = "page_" + uuid.uuid4().hex[:12]
                    pages.append({"id": page_id, "name": name, "icon": icon, "floor": floor})
                else:
                    pages[index] = {**pages[index], "id": page_id, "name": name, "icon": icon, "floor": floor}
            except (ValueError, TypeError) as err:
                connection.send_error(msg["id"], "invalid_page", str(err))
                return
        updated["_pages"] = pages
        try:
            await state["store"].async_save(updated)
        except Exception:
            connection.send_error(msg["id"], "save_failed", "Unable to save pages")
            return
        state["views"] = updated
        connection.send_result(msg["id"], {"pages": pages})


_LOGGER = logging.getLogger(__name__)


def list_areas(hass):
    areas = ar.async_get(hass)
    devices = dr.async_get(hass)
    registry = er.async_get(hass)
    floors = {floor.floor_id: floor.name for floor in fr.async_get(hass).async_list_floors()}
    result = {a.id: {"id": a.id, "name": a.name, "floor_id": a.floor_id,
                     "floor": floors.get(a.floor_id, ""), "entities": []}
              for a in areas.async_list_areas()}
    for entry in registry.entities.values():
        device = devices.async_get(entry.device_id) if entry.device_id else None
        area_id = entry.area_id or (device.area_id if device else None)
        if area_id in result and hass.states.get(entry.entity_id):
            result[area_id]["entities"].append(entry.entity_id)
    return list(result.values())


HEADER_GROUPS = {
    "Climatizzazione": ({"climate"}, set()),
    "Tapparelle": ({"cover"}, set()),
    "Porte": (set(), {"door", "garage_door"}),
    "Finestre": (set(), {"window"}),
    "Movimento": (set(), {"motion", "occupancy", "presence"}),
    "Dispositivi": ({"switch"}, set()),
    "Luci": ({"light"}, set()),
    "Sicurezza": ({"lock", "alarm_control_panel"}, {"door", "window", "opening", "garage_door", "tamper"}),
    "Telecamere": ({"camera"}, set()),
}
HEADER_LIMIT = 200


def header_candidates(states, excluded=()):
    """Conservative suggestions based on domain and device class, not names."""
    excluded = set(excluded)
    matches = {name: [] for name in HEADER_GROUPS}
    for state in states:
        ident = state.entity_id
        if ident in excluded or len(ident) > 160 or not ENTITY.fullmatch(ident):
            continue
        domain = ident.split(".")[0]
        cls = state.attributes.get("device_class")
        for name, (domains, classes) in HEADER_GROUPS.items():
            if domain in domains or (domain == "binary_sensor" and cls in classes):
                matches[name].append(ident)
    result = {}
    for name, values in matches.items():
        ids = sorted(set(values))
        alarms = [ident for ident in ids if ident.startswith("alarm_control_panel.")]
        item = {"entities": ids[:HEADER_LIMIT], "total": len(ids)}
        if name == "Sicurezza":
            item["alarm_count"] = len(alarms)
            if len(alarms) == 1:
                item["alarm"] = alarms[0]
        result[name] = item
    return result


def detect_header_candidates(hass):
    registry = er.async_get(hass)
    excluded = {entry.entity_id for entry in registry.entities.values()
                if entry.disabled_by or entry.hidden_by or entry.entity_category is not None}
    return header_candidates(hass.states.async_all(), excluded)


def missing_header_plan(existing, suggestions, names):
    if not isinstance(names, list) or len(names) > len(HEADER_GROUPS) or any(
        not isinstance(name, str) or name not in HEADER_GROUPS for name in names
    ):
        raise ValueError("Invalid indicator selection")
    result = {}
    for name in dict.fromkeys(names):
        # Even an explicitly empty or hidden saved indicator is intentional.
        if name in existing:
            continue
        candidate = suggestions.get(name, {})
        if candidate.get("entities"):
            result[name] = {"entities": candidate["entities"], "hidden": False,
                            **({"alarm": candidate["alarm"]} if candidate.get("alarm") else {})}
    return clean_header(result)


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "hki_lab/settings/header/suggest"})
@websocket_api.async_response
async def header_suggest(hass, connection, msg):
    try:
        connection.send_result(msg["id"], detect_header_candidates(hass))
    except Exception:
        connection.send_error(msg["id"], "suggestion_failed", "Unable to detect indicators")


def clean_header(header):
    if not isinstance(header, dict) or len(header) > 20:
        raise ValueError("Invalid header")
    result = {}
    for key, entry in header.items():
        clean_text(key)
        if not isinstance(entry, dict):
            raise ValueError("Invalid indicator")
        ids = entry.get("entities", [])
        if not isinstance(ids, list) or len(ids) > 200 or any(not isinstance(i, str) or not ENTITY.fullmatch(i) for i in ids):
            raise ValueError("Invalid indicator entities")
        item = {"entities": list(dict.fromkeys(ids)), "hidden": bool(entry.get("hidden", False))}
        if entry.get("alarm"):
            alarm = entry["alarm"]
            if not isinstance(alarm, str) or not alarm.startswith("alarm_control_panel.") or not ENTITY.fullmatch(alarm):
                raise ValueError("Invalid alarm")
            item["alarm"] = alarm
        result[key] = item
    return result


async def store_update(state, updated):
    await state["store"].async_save(updated)
    state["views"] = updated


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "hki_lab/settings/header", vol.Required("header"): dict, vol.Optional("expected"): dict})
@websocket_api.async_response
async def header_save(hass, connection, msg):
    state = hass.data[DOMAIN]
    try:
        header = clean_header(msg["header"])
        async with state["lock"]:
            if "expected" in msg and clean_header(msg["expected"]) != state["views"].get("_header", {}):
                raise ValueError("Indicator configuration changed; reopen the editor")
            await store_update(state, {**state["views"], "_header": header})
        connection.send_result(msg["id"], header)
    except Exception as err:
        connection.send_error(msg["id"], "invalid_header", str(err))


ACTIONS = {
    "light": {"turn_on", "turn_off", "brightness"},
    "switch": {"turn_on", "turn_off"},
    "input_boolean": {"turn_on", "turn_off"},
    "climate": {"temperature"},
    "cover": {"position"},
    "scene": {"turn_on"},
    "automation": {"trigger"},
}


def clean_schedule(value, user_id, schedule_id):
    if not isinstance(value, dict):
        raise ValueError("Invalid schedule")
    name = clean_text(value.get("name", "").strip())
    entity = value.get("entity", "")
    action = value.get("action")
    trigger = value.get("trigger")
    days = value.get("days")
    time = value.get("time", "")
    if not name or not isinstance(entity, str) or not ENTITY.fullmatch(entity) or action not in ACTIONS.get(entity.split(".")[0], set()):
        raise ValueError("Invalid name, entity or action")
    if trigger not in ("time", "sunrise", "sunset") or not isinstance(time, str) or (trigger == "time" and not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", time)):
        raise ValueError("Invalid time")
    if not isinstance(days, list) or not days or any(type(d) is not int or not 0 <= d <= 6 for d in days):
        raise ValueError("Select at least one weekday")
    result = {"id": schedule_id, "owner": user_id, "name": name, "entity": entity, "action": action, "trigger": trigger, "days": sorted(set(days)), "time": time, "enabled": value.get("enabled") is True}
    if action in ("temperature", "position", "brightness"):
        number = value.get("value")
        if type(number) not in (int, float) or not (-100 <= number <= 150 if action == "temperature" else 0 <= number <= 100):
            raise ValueError("Invalid numeric value")
        if action != "temperature" and int(number) != number:
            raise ValueError("Percentage must be an integer")
        result["value"] = number
    if value.get("condition_entity"):
        condition = value["condition_entity"]
        if not isinstance(condition, str) or not ENTITY.fullmatch(condition):
            raise ValueError("Invalid condition")
        result["condition_entity"] = condition
        result["condition_state"] = clean_text(value.get("condition_state", ""))
    return result


async def run_schedules(hass, trigger, now):
    state = hass.data[DOMAIN]
    async with state["lock"]:
        schedules = list(state["views"].get("_schedules", []))
    for schedule in schedules:
        if not schedule["enabled"] or schedule["trigger"] != trigger or now.weekday() not in schedule["days"]:
            continue
        if trigger == "time" and now.strftime("%H:%M") != schedule["time"]:
            continue
        try:
            async with state["lock"]:
                current = next((s for s in state["views"].get("_schedules", []) if s["id"] == schedule["id"]), None)
                if current != schedule:
                    continue
                key = (now.date().isoformat(), trigger, now.strftime("%H:%M") if trigger == "time" else "")
                seen = state.setdefault("executed", {})
                if seen.get(schedule["id"]) == key:
                    continue
                seen[schedule["id"]] = key
            user = await hass.auth.async_get_user(schedule["owner"])
            if user is None or not user.is_active or not user.is_admin:
                continue
            entity = hass.states.get(schedule["entity"])
            domain = schedule["entity"].split(".")[0]
            if entity is None or entity.state == "unavailable" or (entity.state == "unknown" and domain != "scene"):
                continue
            condition = schedule.get("condition_entity")
            if condition:
                current = hass.states.get(condition)
                if current is None or current.state in ("unknown", "unavailable") or current.state != schedule["condition_state"]:
                    continue
            service = schedule["action"]
            data = {"entity_id": schedule["entity"]}
            if service == "brightness":
                service = "turn_on"
                data["brightness_pct"] = int(schedule["value"])
            elif service == "position":
                service = "set_cover_position"
                data["position"] = int(schedule["value"])
            elif service == "temperature":
                service = "set_temperature"
                value = schedule["value"]
                if not entity.attributes.get("min_temp", -100) <= value <= entity.attributes.get("max_temp", 150):
                    continue
                data["temperature"] = value
            elif domain == "automation":
                data["skip_condition"] = False
            await hass.services.async_call(domain, service, data, blocking=True, context=Context(user_id=user.id))
        except Exception:
            _LOGGER.exception("HKI schedule failed: %s", schedule.get("id"))


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "hki_lab/schedules/get"})
@websocket_api.async_response
async def schedules_get(hass, connection, msg):
    connection.send_result(msg["id"], {"schedules": hass.data[DOMAIN]["views"].get("_schedules", [])})


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "hki_lab/schedules/manage", vol.Required("operation"): vol.In(["save", "delete"]),
    vol.Optional("schedule_id"): str, vol.Optional("schedule"): dict,
})
@websocket_api.async_response
async def schedules_manage(hass, connection, msg):
    state = hass.data[DOMAIN]
    try:
        async with state["lock"]:
            schedules = list(state["views"].get("_schedules", []))
            ident = msg.get("schedule_id")
            index = next((i for i, s in enumerate(schedules) if s["id"] == ident), None)
            if ident and index is None:
                raise ValueError("Schedule not found")
            if msg["operation"] == "delete":
                if index is None:
                    raise ValueError("Schedule not found")
                schedules.pop(index)
            else:
                value = clean_schedule(msg.get("schedule"), connection.user.id, ident or uuid.uuid4().hex)
                if index is None:
                    if len(schedules) >= 500:
                        raise ValueError("Maximum 500 programs")
                    schedules.append(value)
                else:
                    schedules[index] = value
            await store_update(state, {**state["views"], "_schedules": schedules})
        connection.send_result(msg["id"], {"schedules": schedules})
    except Exception as err:
        connection.send_error(msg["id"], "invalid_schedule", str(err))


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "hki_lab/backup/get"})
@websocket_api.async_response
async def backup_get(hass, connection, msg):
    async with hass.data[DOMAIN]["lock"]:
        connection.send_result(msg["id"], {"version": 1, "views": hass.data[DOMAIN]["views"]})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "hki_lab/backup/restore", vol.Required("backup"): dict})
@websocket_api.async_response
async def backup_restore(hass, connection, msg):
    state = hass.data[DOMAIN]
    try:
        backup = msg["backup"]
        if backup.get("version") != 1 or len(json.dumps(backup)) > 1000000:
            raise ValueError("Invalid backup")
        raw = backup.get("views")
        if not isinstance(raw, dict):
            raise ValueError("Invalid views")
        pages = raw.get("_pages", [])
        if not isinstance(pages, list) or len(pages) > 20:
            raise ValueError("Invalid pages")
        cleaned_pages = []
        ids = set()
        for page in pages:
            ident = page["id"]
            if not re.fullmatch(r"page_[a-f0-9]{12}", ident) or ident in ids:
                raise ValueError("Invalid page ID")
            ids.add(ident)
            cleaned = {"id": ident, "name": clean_text(page["name"], 60), "icon": clean_text(page.get("icon", ""))}
            if page.get("area_id"):
                cleaned["area_id"] = clean_text(page["area_id"], 160)
            if page.get("floor"):
                cleaned["floor"] = clean_floor(page["floor"])
            cleaned_pages.append(cleaned)
        restored = {"_pages": cleaned_pages, "_header": clean_header(raw.get("_header", {}))}
        actions = raw.get("_quick_actions", [])
        if not isinstance(actions, list) or len(actions) > 80:
            raise ValueError("Invalid quick actions")
        restored["_quick_actions"] = [clean_quick_action(action, uuid.uuid4().hex) for action in actions]
        schedules = raw.get("_schedules", [])
        if not isinstance(schedules, list) or len(schedules) > 500:
            raise ValueError("Invalid programs")
        restored["_schedules"] = [clean_schedule({**s, "enabled": False}, connection.user.id, uuid.uuid4().hex) for s in schedules]
        async with state["lock"]:
            for key in {"home", "menu", "demo"} | ids:
                sections = raw[key]["sections"] if key in raw else None
                restored[key] = {"revision": state["views"].get(key, {}).get("revision", 0) + 1, "sections": None if sections is None else validate_sections(sections)}
            await store_update(state, restored)
        connection.send_result(msg["id"], {"restored": True})
    except Exception as err:
        connection.send_error(msg["id"], "invalid_backup", str(err))


QUICK_ACTIONS = {**ACTIONS, "script": {"turn_on"}}


def clean_quick_action(value, action_id):
    if not isinstance(value, dict):
        raise ValueError("Invalid quick action")
    name = clean_text(value.get("name", "")).strip()
    icon = clean_text(value.get("icon", "mdi:flash-outline"))
    steps = value.get("steps")
    if not name or not re.fullmatch(r"mdi:[a-z0-9-]+", icon):
        raise ValueError("Invalid name or icon")
    if not isinstance(steps, list) or not 1 <= len(steps) <= 12:
        raise ValueError("Select 1 to 12 commands")
    result = []
    for step in steps:
        if not isinstance(step, dict):
            raise ValueError("Invalid command")
        entity = step.get("entity", "")
        action = step.get("action")
        if not isinstance(entity, str) or len(entity) > 160 or not ENTITY.fullmatch(entity) or not isinstance(action, str) or action not in QUICK_ACTIONS.get(entity.split(".")[0], set()):
            raise ValueError("Unsupported command")
        item = {"entity": entity, "action": action}
        if action in ("brightness", "position", "temperature"):
            number = step.get("value")
            if type(number) not in (int, float) or not (-100 <= number <= 150 if action == "temperature" else 0 <= number <= 100):
                raise ValueError("Invalid numeric value")
            if action != "temperature" and int(number) != number:
                raise ValueError("Percentage must be an integer")
            item["value"] = number
        result.append(item)
    return {"id": action_id, "name": name, "icon": icon, "confirm": value.get("confirm", True) is not False, "steps": result}


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "hki_lab/quick/manage",
    vol.Required("operation"): vol.In(["save", "delete"]),
    vol.Optional("action_id"): str,
    vol.Optional("action"): dict,
})
@websocket_api.async_response
async def quick_manage(hass, connection, msg):
    state = hass.data[DOMAIN]
    try:
        async with state["lock"]:
            actions = list(state["views"].get("_quick_actions", []))
            ident = msg.get("action_id")
            index = next((i for i, a in enumerate(actions) if a["id"] == ident), None)
            if ident and index is None:
                raise ValueError("Action not found")
            if msg["operation"] == "delete":
                if index is None:
                    raise ValueError("Action not found")
                actions.pop(index)
            else:
                value = clean_quick_action(msg.get("action"), ident or uuid.uuid4().hex)
                if index is None:
                    if len(actions) >= 80:
                        raise ValueError("Maximum 80 quick actions")
                    actions.append(value)
                else:
                    actions[index] = value
            await store_update(state, {**state["views"], "_quick_actions": actions})
        connection.send_result(msg["id"], {"actions": actions})
    except Exception as err:
        connection.send_error(msg["id"], "invalid_action", str(err))


def area_sections(area):
    groups = [
        ("light", "Illuminazione", "mdi:lightbulb", {"light"}),
        ("climate", "Climatizzazione", "mdi:air-conditioner", {"climate"}),
        ("cover", "Tapparelle", "mdi:blinds", {"cover"}),
        ("camera", "Telecamere", "mdi:cctv", {"camera"}),
        ("media_player", "Multimedia", "mdi:music", {"media_player"}),
        ("vacuum", "Pulizia", "mdi:robot-vacuum", {"vacuum"}),
        ("alarm_control_panel", "Allarme", "mdi:shield-home-outline", {"alarm_control_panel"}),
        ("entities", "Prese e dispositivi", "mdi:power-plug", {"switch"}),
        ("info", "Sensori", "mdi:information-outline", {"sensor", "binary_sensor"}),
    ]
    sections = []
    remaining = 160
    for kind, title, icon, domains in groups:
        ids = sorted({i for i in area["entities"] if i.split(".")[0] in domains})[:min(40, remaining)]
        if not ids:
            continue
        remaining -= len(ids)
        section = {"type": kind, "title": title, "icon": icon, "width": "half"}
        if kind == "entities":
            section.update(entities=ids, columns=3)
        else:
            section["items"] = [{"entity": ident} for ident in ids]
        sections.append(section)
    return validate_sections(sections)


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "hki_lab/pages/from_areas",
    vol.Required("areas"): [str],
})
@websocket_api.async_response
async def pages_from_areas(hass, connection, msg):
    state = hass.data[DOMAIN]
    try:
        ids = list(dict.fromkeys(msg["areas"]))
        if not 1 <= len(ids) <= 20:
            raise ValueError("Select 1 to 20 areas")
        areas = {area["id"]: area for area in list_areas(hass)}
        async with state["lock"]:
            updated = dict(state["views"])
            pages = list(updated.get("_pages", []))
            existing = {p.get("area_id") for p in pages}
            for ident in ids:
                if ident in existing:
                    continue
                area = areas.get(ident)
                if area is None:
                    raise ValueError("Area not found")
                sections = area_sections(area)
                if not sections:
                    continue
                if len(pages) >= 20:
                    raise ValueError("Maximum 20 custom pages")
                page_id = "page_" + uuid.uuid4().hex[:12]
                pages.append({"id": page_id, "name": area["name"][:60], "icon": "mdi:floor-plan", "area_id": ident, "floor": area.get("floor", "")[:60]})
                updated[page_id] = {"revision": 1, "sections": sections}
                existing.add(ident)
            updated["_pages"] = pages
            await store_update(state, updated)
        connection.send_result(msg["id"], {"pages": pages})
    except Exception as err:
        connection.send_error(msg["id"], "invalid_areas", str(err))


def layout_entities(sections):
    ids = set()
    for section in sections or []:
        if section.get("hidden") or section.get("type") == "quick":
            continue
        cards = section.get("entities", []) if section.get("type") == "entities" else section.get("items", [])
        for card in cards:
            ident = card if isinstance(card, str) else card.get("entity")
            if ident:
                ids.add(ident)
    return sorted(ids)


def initial_home(areas):
    ids = sorted({ident for area in areas for ident in area["entities"]})
    sections = area_sections({"entities": ids})
    # Limit the Home overview, leaving the full per-area layout on each room page.
    for section in sections:
        key = "entities" if section["type"] == "entities" else "items"
        section[key] = section[key][:6]
        if section["type"] == "camera":
            for item in section[key]:
                item["popup"] = True
    return validate_sections([{"type": "quick", "title": "Azioni rapide", "width": "full", "icon": "mdi:flash-outline"}, *sections])


SETUP_DOMAINS = {"light", "climate", "cover", "camera", "media_player", "vacuum",
                 "alarm_control_panel", "switch", "sensor", "binary_sensor"}


def setup_compatible(ident):
    return isinstance(ident, str) and len(ident) <= 160 and bool(ENTITY.fullmatch(ident)) and ident.split(".")[0] in SETUP_DOMAINS


def effective_area(entry, devices):
    device = devices.async_get(entry.device_id) if entry.device_id else None
    return entry.area_id or (device.area_id if device else None)


def setup_inventory_data(hass):
    areas = list_areas(hass)
    floors = [{"id": f.floor_id, "name": f.name, "level": f.level}
              for f in fr.async_get(hass).async_list_floors()]
    entities = sorted(s.entity_id for s in hass.states.async_all() if setup_compatible(s.entity_id))
    registry, devices = er.async_get(hass), dr.async_get(hass)
    assigned = {ident for area in areas for ident in area["entities"]}
    unassigned = [ident for ident in entities if ident not in assigned]
    assignable = []
    for ident in unassigned:
        entry = registry.async_get(ident)
        if entry and not entry.disabled_by and not effective_area(entry, devices):
            assignable.append(ident)
    return {"areas": areas, "floors": floors, "entities": entities,
            "unassigned": unassigned, "assignable": assignable}


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "hki_lab/setup/inventory"})
@websocket_api.async_response
async def setup_inventory(hass, connection, msg):
    try:
        connection.send_result(msg["id"], setup_inventory_data(hass))
    except Exception:
        connection.send_error(msg["id"], "inventory_failed", "Unable to inspect rooms and entities")


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "hki_lab/setup/assign",
    vol.Required("area_id"): str,
    vol.Required("entities"): [str],
})
@websocket_api.async_response
async def setup_assign(hass, connection, msg):
    """Assign unassigned registry entities only; never move an existing entity."""
    try:
        ids = list(dict.fromkeys(msg["entities"]))
        if not 1 <= len(ids) <= 200 or not all(setup_compatible(i) for i in ids):
            raise ValueError("Select 1 to 200 compatible entities")
        if ar.async_get(hass).async_get_area(msg["area_id"]) is None:
            raise ValueError("Area not found")
        registry, devices = er.async_get(hass), dr.async_get(hass)
        # Validate all candidates before the first write. No await between
        # validation and registry updates, so concurrent WS edits cannot interleave.
        for ident in ids:
            entry = registry.async_get(ident)
            if not entry or entry.disabled_by or effective_area(entry, devices) or hass.states.get(ident) is None:
                raise ValueError("Entity unavailable or already assigned: " + ident)
        completed = []
        for ident in ids:
            registry.async_update_entity(ident, area_id=msg["area_id"])
            completed.append(ident)
        connection.send_result(msg["id"], {"assigned": completed})
    except (ValueError, TypeError) as err:
        connection.send_error(msg["id"], "invalid_assignment", str(err))
    except Exception:
        # Registry operations are not a transactional batch. Refresh inventory
        # after an unexpected failure to show any completed assignments.
        connection.send_error(msg["id"], "assignment_failed", "Assignment interrupted; refresh the room list")


def build_setup_plan(views, areas, create_home, home_entities=None):
    """Pure generation plan shared by preview and commit."""
    pages = views.get("_pages", [])
    existing = {p.get("area_id") for p in pages}
    planned = []
    for area in areas:
        if area["id"] in existing:
            continue
        sections = area_sections(area)
        if sections:
            planned.append({"area_id": area["id"], "name": area["name"][:60],
                            "floor": area.get("floor", "")[:60], "sections": sections})
            existing.add(area["id"])
    if len(pages) + len(planned) > 20:
        raise ValueError("Maximum 20 custom pages")
    home = views.get("home", {"revision": 0, "sections": None})
    sections = None
    if create_home and home.get("sections") is None:
        candidate = initial_home(areas if home_entities is None else [{"entities": home_entities}])
        if len(candidate) > 1:
            sections = candidate
    plan = {"rooms": planned, "home": sections, "home_exists": home.get("sections") is not None,
            "home_revision": home["revision"], "existing_pages": len(pages)}
    signature = hashlib.sha256(json.dumps(plan, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    return {**plan, "signature": signature}


def requested_setup(hass, views, msg):
    ids = list(dict.fromkeys(msg["areas"]))
    explicit = msg.get("home_entities")
    auto_header = msg.get("auto_header", [])
    if len(ids) > 20 or (not ids and not msg["create_home"] and not auto_header):
        raise ValueError("Select areas, a Home or indicators")
    areas = {area["id"]: area for area in list_areas(hass)}
    if any(ident not in areas for ident in ids):
        raise ValueError("Area not found")
    if explicit is not None:
        explicit = list(dict.fromkeys(explicit))
        if len(explicit) > 500 or any(not setup_compatible(i) or hass.states.get(i) is None for i in explicit):
            raise ValueError("Invalid Home entities (maximum 500)")
    plan = build_setup_plan(views, [areas[i] for i in ids], msg["create_home"], explicit)
    if auto_header:
        suggestions = detect_header_candidates(hass)
        header = missing_header_plan(views.get("_header", {}), suggestions, auto_header)
        plan["header"] = header
        plan["header_totals"] = {name: suggestions[name]["total"] for name in header}
        plan["header_alarm_count"] = suggestions["Sicurezza"]["alarm_count"] if "Sicurezza" in header else 0
        # Include the actual indicator proposals in the same stale-preview guard.
        unsigned = {key: value for key, value in plan.items() if key != "signature"}
        plan["signature"] = hashlib.sha256(json.dumps(unsigned, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    return plan


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "hki_lab/setup/preview",
    vol.Required("areas"): [str],
    vol.Required("create_home"): bool,
    vol.Optional("home_entities"): [str],
    vol.Optional("auto_header"): [str],
})
@websocket_api.async_response
async def setup_preview(hass, connection, msg):
    state = hass.data[DOMAIN]
    try:
        async with state["lock"]:
            plan = requested_setup(hass, state["views"], msg)
        connection.send_result(msg["id"], plan)
    except (ValueError, TypeError) as err:
        connection.send_error(msg["id"], "invalid_setup", str(err))


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "hki_lab/setup/create",
    vol.Required("areas"): [str],
    vol.Required("create_home"): bool,
    vol.Optional("home_entities"): [str],
    vol.Optional("auto_header"): [str],
    vol.Optional("signature"): str,
})
@websocket_api.async_response
async def setup_create(hass, connection, msg):
    state = hass.data[DOMAIN]
    try:
        async with state["lock"]:
            plan = requested_setup(hass, state["views"], msg)
            if "signature" in msg and msg["signature"] != plan["signature"]:
                raise ValueError("Configuration changed; review the preview again")
            updated = dict(state["views"])
            pages = list(updated.get("_pages", []))
            for room in plan["rooms"]:
                page_id = "page_" + uuid.uuid4().hex[:12]
                pages.append({"id": page_id, "name": room["name"], "icon": "mdi:floor-plan",
                              "area_id": room["area_id"], "floor": room["floor"]})
                updated[page_id] = {"revision": 1, "sections": room["sections"]}
            home_created = plan["home"] is not None
            if home_created:
                updated["home"] = {"revision": plan["home_revision"] + 1, "sections": plan["home"]}
            header = plan.get("header", {})
            if header:
                updated["_header"] = {**updated.get("_header", {}), **header}
            if plan["rooms"] or home_created or header:
                updated["_pages"] = pages
                await store_update(state, updated)
        connection.send_result(msg["id"], {"pages": pages, "created": len(plan["rooms"]), "home_created": home_created, "header_created": len(header)})
    except Exception as err:
        connection.send_error(msg["id"], "invalid_setup", str(err))


def clean_favorites(values):
    if not isinstance(values, list) or len(values) > 40 or any(not isinstance(i, str) or len(i) > 160 or not ENTITY.fullmatch(i) for i in values):
        raise ValueError("Invalid favorites (maximum 40 entities)")
    return list(dict.fromkeys(values))


@websocket_api.websocket_command({
    vol.Required("type"): "hki_lab/personal/manage",
    vol.Required("operation"): vol.In(["save", "reset", "favorites"]),
    vol.Optional("view"): vol.Match(r"^(home|menu|demo|page_[a-f0-9]{12})$"),
    vol.Optional("revision"): vol.All(int, vol.Range(min=0)),
    vol.Optional("sections"): list,
    vol.Optional("favorites"): list,
})
@websocket_api.async_response
async def personal_manage(hass, connection, msg):
    state = hass.data[DOMAIN]
    owner = connection.user.id
    try:
        async with state["lock"]:
            all_users = dict(state["personal"])
            own = dict(all_users.get(owner, {}))
            layouts = dict(own.get("layouts", {}))
            if msg["operation"] == "favorites":
                own["favorites"] = clean_favorites(msg.get("favorites"))
            else:
                view = msg.get("view")
                valid = {"home", "menu", "demo"} | {p["id"] for p in state["views"].get("_pages", [])}
                if view not in valid:
                    raise ValueError("Page not found")
                layouts = {k: v for k, v in layouts.items() if k in valid}
                current = layouts.get(view, {"revision": 0, "sections": None})
                if current["revision"] != msg.get("revision"):
                    raise ValueError("Personal layout changed. Reopen editor.")
                sections = None if msg["operation"] == "reset" else validate_sections(msg.get("sections"))
                if sections is not None and not connection.user.is_admin and any(s["type"] == "native" for s in sections):
                    raise ValueError("Custom Lovelace cards require an administrator")
                layouts[view] = {"revision": current["revision"] + 1, "sections": sections}
                own["layouts"] = layouts
            if len(json.dumps(own)) > 1_000_000:
                raise ValueError("Personal storage limit exceeded")
            all_users[owner] = own
            await state["personal_store"].async_save(all_users)
            state["personal"] = all_users
        connection.send_result(msg["id"], {"personal": own.get("layouts", {}).get(msg.get("view"), {"revision": 0, "sections": None}), "favorites": own.get("favorites", [])})
    except (ValueError, TypeError) as err:
        connection.send_error(msg["id"], "invalid_personal", str(err))
    except Exception:
        connection.send_error(msg["id"], "save_failed", "Unable to save personal preferences")


def clean_floor(value):
    return clean_text(value, 60).strip()
