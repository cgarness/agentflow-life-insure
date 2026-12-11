// Import-map replacement for std/http/server.ts. No listener or socket.
type Handler = (request: Request) => Promise<Response>;
let registered: Handler | undefined;

export function serve(handler: Handler) {
  if (registered) throw new Error("Unexpected second signup handler");
  registered = handler;
}

export function dispatch(request: Request) {
  if (!registered) throw new Error("Signup handler was not registered");
  return registered(request);
}
