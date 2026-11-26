import http from "node:http";

export function incommingMessageToRequest(
  incommingMessage: http.IncomingMessage,
  baseUrl: URL,
): Request {
    const method = incommingMessage.method || "GET";

    const url = new URL(incommingMessage.url || "/", baseUrl);

    const headers = new Headers();
    for (const [key, value] of Object.entries(incommingMessage.headers)) {
        if (Array.isArray(value)) {
        value.forEach((v) => headers.append(key, v));
        } else if (value !== undefined) {
        headers.set(key, value);
        }
    }

    const body = method === "GET" || method === "HEAD" ? undefined : incommingMessage;

    return new Request(url.toString(), {
        method,
        headers,
        body: incommingMessage,
        duplex: "half",
    });
}