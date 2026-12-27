declare const process: { readonly argv: readonly string[] };

declare module "node:http" {
  export interface IncomingMessage {
    readonly url?: string;
    readonly headers: Record<string, string | string[] | undefined>;
  }
  export interface Socket {
    readonly writable?: boolean;
    write(data: Uint8Array | string): boolean;
    end(): void;
    destroy(): void;
    on(event: string, listener: (...args: any[]) => void): this;
  }
  export interface ServerResponse {
    writeHead(status: number, headers?: Record<string, string>): ServerResponse;
    end(body?: string): void;
  }
  export interface Server {
    listen(port: number, host: string, listening?: () => void): Server;
    on(event: "upgrade", listener: (req: IncomingMessage, socket: Socket, head: Uint8Array) => void): Server;
  }
  export function createServer(
    handler: (req: IncomingMessage, res: ServerResponse) => void
  ): Server;
}

declare module "node:crypto" {
  export interface Hash {
    update(data: string): Hash;
    digest(encoding: "base64"): string;
  }
  export function createHash(algorithm: string): Hash;
}
