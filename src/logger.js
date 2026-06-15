const LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
};

export function createLogger(config) {
  const minimum = LEVELS[config.logLevel] || LEVELS.info;

  function write(level, message, fields = {}) {
    if ((LEVELS[level] || LEVELS.info) < minimum) return;

    const record = {
      timestamp: new Date().toISOString(),
      level,
      message,
      ...sanitizeForLog(fields)
    };

    const line = JSON.stringify(record);
    if (level === "error") {
      console.error(line);
    } else if (level === "warn") {
      console.warn(line);
    } else {
      console.log(line);
    }
  }

  return {
    debug: (message, fields) => write("debug", message, fields),
    info: (message, fields) => write("info", message, fields),
    warn: (message, fields) => write("warn", message, fields),
    error: (message, fields) => write("error", message, fields)
  };
}

export function sanitizeForLog(value) {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(sanitizeForLog);
  if (typeof value !== "object") return value;

  const sanitized = {};
  for (const [key, item] of Object.entries(value)) {
    if (isSensitiveKey(key)) {
      sanitized[key] = "[redacted]";
    } else if (typeof item === "string" && looksSensitive(item)) {
      sanitized[key] = "[redacted]";
    } else {
      sanitized[key] = sanitizeForLog(item);
    }
  }
  return sanitized;
}

function isSensitiveKey(key) {
  return /authorization|token|secret|api[_-]?key|password|email|customer[_-]?id|lead[_-]?id|order[_-]?id/i.test(key);
}

function looksSensitive(value) {
  return /bearer\s+[a-z0-9._-]+/i.test(value)
    || /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(value)
    || value.length > 80;
}
