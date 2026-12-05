/// <reference types="vite/client" />

/** True for the installable PWA build, false for the single-file build. */
declare const __PWA__: boolean;

/** Application version (package.json), set at build. */
declare const __APP_VERSION__: string;
