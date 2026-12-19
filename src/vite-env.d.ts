/// <reference types="vite/client" />

/** package.json version, injected at build time by vite.config.ts. */
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  /** Optional contact for whoever runs this server, shown on the privacy page. */
  readonly VITE_OPERATOR_CONTACT?: string;
}
