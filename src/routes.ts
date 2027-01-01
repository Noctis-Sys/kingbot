import { RouteHandler } from '@noctis-sys/discord-bot-core';

export const routes: Record<string, RouteHandler<Env>> = {
	'/health': () => new Response('OK', { status: 200 }),
	'/legal/terms-of-service': () => fetch('https://kingbot-c36.pages.dev/terms-of-service'),
	'/legal/privacy-policy': () => fetch('https://kingbot-c36.pages.dev/privacy-policy'),
};
