"""Checks a model's answer against the JSON Schema subset used here.

Supported: type (one or a list), properties, required, additionalProperties: false, items, enum.
Length limits are checked afterwards by the Pydantic model of each task.
"""
from typing import Any


class SchemaError(ValueError):
    pass


_TYPES = {
    "object": lambda v: isinstance(v, dict),
    "array": lambda v: isinstance(v, list),
    "string": lambda v: isinstance(v, str),
    "integer": lambda v: isinstance(v, int) and not isinstance(v, bool),
    "number": lambda v: isinstance(v, (int, float)) and not isinstance(v, bool),
    "boolean": lambda v: isinstance(v, bool),
    "null": lambda v: v is None,
}


def validate(value: Any, schema: dict[str, Any], path: str = "$") -> None:
    types = schema.get("type")
    if types is not None:
        allowed = [types] if isinstance(types, str) else list(types)
        if not any(_TYPES[t](value) for t in allowed):
            raise SchemaError(f"{path}: expected {' or '.join(allowed)}")
    if "enum" in schema and value not in schema["enum"]:
        raise SchemaError(f"{path}: value not allowed")
    if isinstance(value, dict):
        properties = schema.get("properties", {})
        missing = [k for k in schema.get("required", []) if k not in value]
        if missing:
            raise SchemaError(f"{path}: missing {', '.join(missing)}")
        if schema.get("additionalProperties") is False:
            extra = [k for k in value if k not in properties]
            if extra:
                raise SchemaError(f"{path}: unexpected field")
        for key, sub in properties.items():
            if key in value:
                validate(value[key], sub, f"{path}.{key}")
    if isinstance(value, list) and "items" in schema:
        for i, item in enumerate(value):
            validate(item, schema["items"], f"{path}[{i}]")


def check_strict(schema: dict[str, Any], path: str = "$") -> None:
    """Groq's strict mode needs every object closed and every property required."""
    if schema.get("type") == "object" or "properties" in schema:
        props = set(schema.get("properties", {}))
        if schema.get("additionalProperties") is not False or set(schema.get("required", [])) != props:
            raise SchemaError(f"{path}: strict schemas need additionalProperties false and all properties required")
        for key, sub in schema.get("properties", {}).items():
            check_strict(sub, f"{path}.{key}")
    if "items" in schema:
        check_strict(schema["items"], f"{path}[]")
