import stream from "node:stream";
import streamPromises from "node:stream/promises";

import type { Auth, BetterAuthOptions } from "better-auth";

import * as Utils from "./utils.ts";
import type { RequestHandler } from "./types.ts";

export type Config = {
  baseUrl: URL;
};

export default function betterAuth(
  auth: Auth<BetterAuthOptions>,
  config: Config,
): RequestHandler<Promise<void>> {
  return async (incommingMessage, serverResponse) => {
    const response = await auth.handler(
      Utils.incommingMessageToRequest(incommingMessage, config.baseUrl),
    );

    serverResponse.statusCode = response.status;
    serverResponse.statusMessage = response.statusText;

    response.headers.forEach((value, key) => {
      if (key.toLowerCase() === "transfer-encoding") return;
      serverResponse.setHeader(key, value);
    });

    if (!response.body) {
      serverResponse.end();
      return;
    }

    await streamPromises.pipeline(
      stream.Readable.fromWeb(response.body),
      serverResponse,
    );
  };
}