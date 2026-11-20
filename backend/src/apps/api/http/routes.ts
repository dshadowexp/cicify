import HTTPServer from "./http-server.ts";
import { cleanseQuery, cors, helmet } from "./middlewares.ts";

const serverApp = new HTTPServer();

serverApp.beforeEach(cors);
serverApp.beforeEach(helmet);

serverApp.get('/autocomplete', cleanseQuery, (req, res) => {
    const q = req.query.get("q") ?? "";

    // get suggestions
    const suggestions: string[] = [];

    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(suggestions));
});

serverApp.get('/search', cleanseQuery, async (req, res) => {

    const results: string[] = [];

    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(results));
});

serverApp.post('/summary', (req, res) => {
    res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no",
    });

    res.flushHeaders(); 
});

export default serverApp;