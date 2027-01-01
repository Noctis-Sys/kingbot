import { type RouteHandler } from '@noctis-sys/discord-bot-core';

/**
 * GET routes served without a Discord signature check, keyed by path. Passed to `createBot`.
 * @export
 * @type {Record<string, RouteHandler<Env>>}
 */
export const routes: Record<string, RouteHandler<Env>> = {
	'/health': () => new Response('OK', { status: 200 }),
	'/legal/terms-of-service': () => fetch('https://kingbot-c36.pages.dev/terms-of-service'),
	'/legal/privacy-policy': () => fetch('https://kingbot-c36.pages.dev/privacy-policy'),
};
