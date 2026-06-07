import { ToolInputError } from "./errors.js";

export function validateObject(value, schema, path = "input") {
  if (!isPlainObject(value)) {
    throw new ToolInputError(`${path} must be an object.`);
  }

  const output = {};

  for (const [key, rules] of Object.entries(schema.properties || {})) {
    const hasValue = Object.prototype.hasOwnProperty.call(value, key);
    const currentPath = `${path}.${key}`;

    if (!hasValue || value[key] === undefined || value[key] === null) {
      if (schema.required?.includes(key)) {
        throw new ToolInputError(`${currentPath} is required.`);
      }
      if (Object.prototype.hasOwnProperty.call(rules, "default")) {
        output[key] = rules.default;
      }
      continue;
    }

    output[key] = validateValue(value[key], rules, currentPath);
  }

  if (schema.additionalProperties === false) {
    const allowed = new Set(Object.keys(schema.properties || {}));
    for (const key of Object.keys(value)) {
      if (!allowed.has(key)) {
        throw new ToolInputError(`${path}.${key} is not allowed.`);
      }
    }
  }

  return output;
}

function validateValue(value, rules, path) {
  if (rules.type === "string") {
    if (typeof value !== "string") throw new ToolInputError(`${path} must be a string.`);
    const trimmed = value.trim();
    if (rules.minLength && trimmed.length < rules.minLength) {
      throw new ToolInputError(`${path} must be at least ${rules.minLength} characters.`);
    }
    if (rules.maxLength && trimmed.length > rules.maxLength) {
      throw new ToolInputError(`${path} must be at most ${rules.maxLength} characters.`);
    }
    if (rules.enum && !rules.enum.includes(trimmed)) {
      throw new ToolInputError(`${path} must be one of: ${rules.enum.join(", ")}.`);
    }
    return trimmed;
  }

  if (rules.type === "integer") {
    if (!Number.isInteger(value)) throw new ToolInputError(`${path} must be an integer.`);
    if (Number.isInteger(rules.minimum) && value < rules.minimum) {
      throw new ToolInputError(`${path} must be at least ${rules.minimum}.`);
    }
    if (Number.isInteger(rules.maximum) && value > rules.maximum) {
      throw new ToolInputError(`${path} must be at most ${rules.maximum}.`);
    }
    return value;
  }

  if (rules.type === "array") {
    if (!Array.isArray(value)) throw new ToolInputError(`${path} must be an array.`);
    const maxItems = rules.maxItems || value.length;
    if (value.length > maxItems) throw new ToolInputError(`${path} must include at most ${maxItems} items.`);
    return value.map((item, index) => validateValue(item, rules.items, `${path}[${index}]`));
  }

  throw new ToolInputError(`${path} uses an unsupported schema type.`);
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
