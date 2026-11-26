import { createServer, type Server, IncomingMessage, ServerResponse } from "node:http";
import type { ErrorMiddleware, HTTPMethod, Middleware, NextFunction, Route } from "./types.ts";
import BetterAuthHandler from "./auth-handler.ts";
import { HttpError } from "./errors.ts";

class HTTPServer {
    private server: Server;
    private routes: Route[] = [];
    private middlewares: Middleware[] = [];

    constructor() {
        this.server = createServer();
        this.routes = [];

        // const betterAuthHandler = BetterAuthHandler({}, {
        //     baseUrl: new URL(process.env.BETTER_AUTH_URL || ''),
        // });

        this.server.on("request", async (req, res) => {
            // await betterAuthHandler(req, res);
            this.runMiddlewares(req, res, 0);
        });
    }

    listen(port: number, callback?: () => void) {
        this.server.listen(port, callback);
    }

    beforeEach(handler: Middleware) {
        this.middlewares.push(handler);
    }

    get(path: string, ...handlers: Middleware[]) {
        return this.route("get", path, ...handlers);
    }

    post(path: string, ...handlers: Middleware[]) {
        return this.route("post", path, ...handlers);
    }

    delete(path: string, ...handlers: Middleware[]) {
        return this.route("delete", path, ...handlers);
    }

    setRequestTimeout(ms: number) {
        this.server.requestTimeout = ms;
    }

    async close() {
        await new Promise<void>((resolve, reject) => {
            this.server.close((error) => {
                if (error) reject(error);
                else resolve();
            });
        });
    }

    private route(method: HTTPMethod, path: string, ...handlers: Middleware[]) {
        this.routes.push({ method, path, handlers });
        return this;
    }

    private runMiddlewares(req: IncomingMessage, res: ServerResponse, index: number) {
        if (this.middlewares.length === 0 || index === this.middlewares.length) {
            const method = (req.method ?? "GET").toLowerCase() as HTTPMethod;
            const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
        
            req.query = url.searchParams;

            const abortController = new AbortController();
            req.abortSignal = abortController.signal;
            req.on("close", () => {
                if (!res.writableEnded)
                    abortController.abort();
            });
        
            const route = this.routes.find(
                (r) => r.method === method && r.path === url.pathname
            );
        
            if (!route) {
                res.statusCode = 404;
                res.end("Not Found");
                return;
            }

            this.runHandlers(route.handlers, req, res);
        } else {
            this.middlewares[index]!(req, res, () => {
                this.runMiddlewares(req, res, index + 1);
            })
        }
    }

    private runHandlers(handlers: Middleware[], req: IncomingMessage, res: ServerResponse) {
        let index = 0;

        const next: NextFunction = (err) => {
            if (err) {
                this.errorHandler(err, req, res, next);
                return;
            }

            const handler = handlers[index];
            index++;

            if (!handler) {
                if (!res.writableEnded) {
                    res.statusCode = 404;
                    res.end("Not Found");
                }

                return;
            }

            try {
                handler(req, res, next);
            } catch (error) {
                next(error as Error);
            }
        }

        next();
    }

    private errorHandler: ErrorMiddleware = (err, _req, res) => {
        if (err instanceof HttpError) {
            res.statusCode = err.statusCode;
            return res.end(JSON.stringify({
                status: "error",
                message: err.message,
                ...(err.details && { details: err.details })
            }))
        }

        console.error(err);
        res.statusCode = 500;
        res.end("Internal Server Error");
    };
}

export default HTTPServer;