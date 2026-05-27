import { MCP_PROTOCOL_VERSION } from "./config";

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: number | string | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export interface McpDiscovery {
  protocol: string;
  transport: string;
  protocolVersion: string;
  serverInfo: { name: string; version: string };
  tools: Array<{ name: string; description: string }>;
}

export interface ToolCallResult {
  content: Array<{ type: string; text: string }>;
  structuredContent?: unknown;
  isError?: boolean;
}

export class LexuCareMcpClient {
  private id = 0;
  private initialized = false;

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string | null = null,
  ) {}

  private nextId(): number {
    this.id += 1;
    return this.id;
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    const h: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
      "mcp-protocol-version": MCP_PROTOCOL_VERSION,
      "x-lexucare-source": "contract-test",
      "x-lexucare-ai-client": "lexucare-mcp-contract-test",
      ...extra,
    };
    if (this.apiKey) {
      h.Authorization = `Bearer ${this.apiKey}`;
    }
    return h;
  }

  async getDiscovery(): Promise<McpDiscovery> {
    const res = await fetch(this.baseUrl, { method: "GET", headers: this.headers() });
    if (!res.ok) {
      throw new Error(`Discovery GET ${res.status}: ${await res.text()}`);
    }
    return res.json() as Promise<McpDiscovery>;
  }

  async rpc(method: string, params?: Record<string, unknown>): Promise<JsonRpcResponse> {
    const body = {
      jsonrpc: "2.0" as const,
      id: this.nextId(),
      method,
      params,
    };
    const res = await fetch(this.baseUrl, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body),
    });

    if (res.status === 204) {
      return { jsonrpc: "2.0", id: body.id, result: null };
    }

    const text = await res.text();
    if (!res.ok) {
      throw new Error(`RPC ${method} HTTP ${res.status}: ${text}`);
    }

    let parsed: JsonRpcResponse;
    try {
      parsed = JSON.parse(text) as JsonRpcResponse;
    } catch {
      throw new Error(`RPC ${method} invalid JSON: ${text.slice(0, 200)}`);
    }

    if (parsed.error) {
      throw new Error(`RPC ${method} error ${parsed.error.code}: ${parsed.error.message}`);
    }
    return parsed;
  }

  async notify(method: string, params?: Record<string, unknown>): Promise<void> {
    const res = await fetch(this.baseUrl, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ jsonrpc: "2.0", method, params }),
    });
    if (res.status !== 204 && !res.ok) {
      throw new Error(`Notify ${method} HTTP ${res.status}: ${await res.text()}`);
    }
  }

  async initialize(): Promise<unknown> {
    const res = await this.rpc("initialize", {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: "lexucare-contract-test", version: "1.0.0" },
    });
    await this.notify("notifications/initialized", {});
    this.initialized = true;
    return res.result;
  }

  ensureInitialized(): void {
    if (!this.initialized) {
      throw new Error("Call initialize() before other MCP methods");
    }
  }

  async ping(): Promise<void> {
    this.ensureInitialized();
    await this.rpc("ping");
  }

  async listTools(): Promise<Array<{ name: string; description?: string }>> {
    this.ensureInitialized();
    const res = await this.rpc("tools/list");
    const tools = (res.result as { tools?: Array<{ name: string; description?: string }> })?.tools;
    if (!Array.isArray(tools)) throw new Error("tools/list returned no tools array");
    return tools;
  }

  async callTool<T = unknown>(name: string, args: Record<string, unknown>): Promise<ToolCallResult> {
    this.ensureInitialized();
    const res = await this.rpc("tools/call", { name, arguments: args });
    const result = res.result as ToolCallResult | undefined;
    if (!result || !Array.isArray(result.content)) {
      throw new Error(`tools/call ${name} returned unexpected shape`);
    }
    return result;
  }

  parseStructured<T>(result: ToolCallResult): T {
    if (result.structuredContent !== undefined) {
      return result.structuredContent as T;
    }
    const text = result.content[0]?.text ?? "{}";
    return JSON.parse(text) as T;
  }
}
