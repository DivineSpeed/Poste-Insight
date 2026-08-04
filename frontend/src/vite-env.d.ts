/// <reference types="vite/client" />

// VITE_API_BASE_URL is set in docker-compose.yml's frontend service
// (browser-context fetches need the host-accessible backend URL, not the
// Docker-internal one) — see conventions.md's Frontend > API-client layer.
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
