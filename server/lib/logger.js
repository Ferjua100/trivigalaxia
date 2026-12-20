// Registro mínimo por consola con niveles. LOG_LEVEL: 'debug' | 'info' | 'warn' | 'error' | 'silent'.
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

export function createLogger(level = 'info') {
  const threshold = LEVELS[level] ?? LEVELS.info;
  const write = (name, method) => (...args) => {
    if (LEVELS[name] >= threshold) console[method](`[${new Date().toISOString()}] ${name.toUpperCase()}`, ...args);
  };
  return { level, debug: write('debug', 'log'), info: write('info', 'log'), warn: write('warn', 'warn'), error: write('error', 'error') };
}
