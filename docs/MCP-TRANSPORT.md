# MCP transport preview

Expose one explicitly named, trusted, pure IC3O network without writing an MCP handler.

```sh
node cli.mjs serve projects/order --transport mcp --name order
```

Default transport is newline-delimited MCP stdio. Configure your local MCP client to launch the command with these arguments; use absolute paths if needed. For experimental loopback HTTP, set a strong IC3O_MCP_TOKEN in the environment and run:

```sh
node cli.mjs serve projects/order --transport mcp --name order --listen 127.0.0.1 --port 8798
```

Send authenticated JSON-RPC POST requests to http://127.0.0.1:8798/mcp. No remote OAuth, SSE, production conformance or public hosting support yet. Only pure networks without effects, storage or sidechains are supported. Native scalar Intake fields become JSON Schema and Outtake becomes the result. Contracts execute in the existing runtime; schema constraints are not inferred from contracts. Explicit name and local trusted file selection are mandatory. Never expose untrusted definitions.
