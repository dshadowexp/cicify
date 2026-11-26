// const rawBody = await readRequestBody(req);

// try {
//     await veriffWebhookHandler.handle(rawBody, {
//         authClient: req.headers["x-auth-client"] as string,
//         signature: req.headers["x-hmac-signature"] as string,
//     });

//     res.writeHead(200).end();
// } catch (error) {
//     // Log safely. Never log the raw body or document information.
//     if (error instanceof SyntaxError) {
//         res.writeHead(400).end();
//     } else if (
//         error instanceof Error &&
//         error.message === "Invalid Veriff webhook signature"
//     ) {
//         res.writeHead(401).end();
//     } else {
//         res.writeHead(500).end();
//     }
// }