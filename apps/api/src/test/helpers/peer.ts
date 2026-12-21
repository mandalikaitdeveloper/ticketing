// The second argument of `app.request(url, init, env)`: Bun's `server.requestIP` answers the peer of the connection
// (`getConnInfo` of `hono/bun` reads it). A test sets the peer here, never through a header.
export function peer(address: string): { server: { requestIP: () => { address: string; family: "IPv4" | "IPv6"; port: number } } } {
    return { server: { requestIP: () => ({ address, family: address.includes(":") ? "IPv6" : "IPv4", port: 50000 }) } };
}
