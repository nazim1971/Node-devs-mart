/// <reference types="vite/client" />

/**
 * Type-safe Vite environment variables.
 * All values are strings or undefined (Vite replaces at build time).
 */
interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  readonly VITE_APP_NAME: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
