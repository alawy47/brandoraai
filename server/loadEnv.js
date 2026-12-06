// Loads server/.env when it exists (keys for local runs). Imported first by index.js, so every module sees the values.
// On Netlify and other hosts the variables come from the platform and there is no .env file.
try { process.loadEnvFile(new URL('./.env', import.meta.url)); } catch { /* no .env: use the environment as it is */ }
