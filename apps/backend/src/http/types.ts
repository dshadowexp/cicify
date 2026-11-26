import type { IncomingMessage, ServerResponse } from "node:http";

declare module "node:http" {
    interface IncomingMessage {
        query: URLSearchParams;
        abortSignal: AbortSignal;
    }
}

export type HTTPMethod = "options" | "get" | "post" | "delete";
export type NextFunction = (err?: Error) => void;

export type Middleware = (
    req: IncomingMessage,
    res: ServerResponse,
    next: NextFunction
) => void;
 
export type ErrorMiddleware = (
    err: Error,
    req: IncomingMessage,
    res: ServerResponse,
    next: NextFunction
) => void;

export type Route = {
    method: HTTPMethod;
    path: string;
    handlers: Middleware[];
};

export type RequestHandler<ReturnType = void> = (
  incommingMessage: IncomingMessage,
  serverResponse: ServerResponse,
) => ReturnType;