declare const process: {
  readonly env: Record<string, string | undefined>;
};

declare module "node:crypto" {
  export interface Hash {
    update(data: string | Uint8Array, inputEncoding?: "utf8"): Hash;
    digest(encoding: "hex"): string;
  }
  export function createHash(algorithm: string): Hash;
}

declare module "node:fs" {
  export function readFileSync(path: string): Uint8Array<ArrayBuffer>;
}

declare module "node:path" {
  const path: {
    dirname(p: string): string;
    join(...paths: string[]): string;
    resolve(...paths: string[]): string;
  };
  export default path;
}

declare module "node:url" {
  export function fileURLToPath(url: string | URL): string;
}
