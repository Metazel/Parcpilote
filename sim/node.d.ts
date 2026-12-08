/** The few Node.js file functions the banc d'essai uses (no @types/node in this project). */
declare module 'node:fs' {
  export function readFileSync(path: URL | string, encoding: 'utf8'): string;
  export function writeFileSync(path: URL | string, data: string): void;
  export function mkdirSync(path: URL | string, options?: { recursive?: boolean }): void;
}
