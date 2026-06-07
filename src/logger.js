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
      ...fields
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
