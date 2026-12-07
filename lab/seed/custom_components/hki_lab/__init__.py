"""Persistent and validated HKI Lab layouts."""
import asyncio
import json
import re
import uuid
import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.helpers.storage import Store
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.entity_platform import async_get_platforms

DOMAIN = "hki_lab"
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
        if "renderer" in section:
            renderer = section["renderer"]
            managed = {"climate", "cover", "light", "media_player", "vacuum", "alarm_control_panel", "camera", "presence", "slider", "energy"}
            if kind not in managed or renderer not in ("auto", "native", "hki", "thermostat", "bubble", "apex") or (renderer == "thermostat" and kind != "climate"):
                raise ValueError("Invalid card renderer")
            if renderer == "bubble" and kind not in {"climate", "cover", "light", "media_player", "slider"}:
                raise ValueError("Unsupported Bubble type")
            if renderer == "apex" and kind != "energy":
                raise ValueError("ApexCharts requires energy")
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
    store = Store(hass, 1, "hki_lab.layouts")
    data = await store.async_load()
    hass.data[DOMAIN] = {"store": store, "views": data if isinstance(data, dict) else {}, "lock": asyncio.Lock()}
    websocket_api.async_register_command(hass, get_layout)
    websocket_api.async_register_command(hass, save_layout)
    websocket_api.async_register_command(hass, manage_pages)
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
        result["pages"] = pages
        if msg["view"] == "demo":
            result["demo_entities"] = demo_entity_ids(hass)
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
                if not name or (icon and not re.fullmatch(r"mdi:[a-z0-9-]+", icon)):
                    raise ValueError("Invalid name or icon")
                if operation == "create":
                    if len(pages) >= 20:
                        raise ValueError("Maximum 20 custom pages")
                    page_id = "page_" + uuid.uuid4().hex[:12]
                    pages.append({"id": page_id, "name": name, "icon": icon})
                else:
                    pages[index] = {"id": page_id, "name": name, "icon": icon}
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
