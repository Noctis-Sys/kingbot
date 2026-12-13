import { InteractionResponseType, InteractionType, MessageFlags, type APIInteraction } from 'discord-api-types/v10';
import { verifyKey } from 'discord-interactions';
import { commandMap } from './commands/index';
import { errorReply } from './util/errorHandling';

/**
 * The type of a route handler function.
 * @callback RouteHandler
 * @param {Request} request The incoming request.
 * @param {Env} env The environment variables.
 * @param {ExecutionContext} ctx The execution context.
 * @returns {Promise<Response> | Response} The response to send back to the client.
 */
type RouteHandler = (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response> | Response;

/**
 * A record of route handlers for the application.
 * Each key is a route path, and each value is a function that handles requests to that path.
 * @type {Record<string, RouteHandler>}
 */
const routes: Record<string, RouteHandler> = {
	'/health': () => new Response('OK', { status: 200 }),
	'/legal/terms-of-service': () => fetch('https://kingbot-c36.pages.dev/terms-of-service'),
	'/legal/privacy-policy': () => fetch('https://kingbot-c36.pages.dev/privacy-policy'),
};

/**
 * The main entry point for the Cloudflare Worker.
 * @export
 * @type {ExportedHandler<Env>}
 */
export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		const url = new URL(request.url);

		// Handle GET requests to predefined routes before verifying Discord signatures.
		if (request.method === 'GET') {
			const handler = routes[url.pathname];
			if (handler) return handler(request, env, ctx);
		}

		// Verify the Ed25519 signature on every request not served by a GET route above.
		const signature = request.headers.get('x-signature-ed25519');
		const timestamp = request.headers.get('x-signature-timestamp');

		const body = await request.text();
		if (signature === null || timestamp === null) {
			return new Response('Missing signature or timestamp', { status: 401 });
		}
		const verifiedKey = await verifyKey(body, signature, timestamp, env.DISCORD_PUBLIC_KEY);

		const valid = signature && timestamp && verifiedKey;
		if (!valid) {
			return new Response('Invalid request', { status: 401 });
		}

		const interaction = JSON.parse(body) as APIInteraction;

		// Answer Discord's Ping (sent to validate the endpoint) before routing commands, components, and modals.
		if (interaction.type === InteractionType.Ping) {
			return Response.json({ type: InteractionResponseType.Pong });
		}

		// Route basic bot command interactions to their respective handlers
		if (interaction.type === InteractionType.ApplicationCommand) {
			try {
				const command = commandMap.get(interaction.data.name);
				if (!command) {
					console.error(`[index:command:${interaction.data.name}] Unknown command`);
					return Response.json({
						type: InteractionResponseType.ChannelMessageWithSource,
						data: { content: 'Unknown command', flags: MessageFlags.Ephemeral },
					});
				}
				return Response.json(await command.handler(interaction, env, ctx));
			} catch (error) {
				console.error(`[index:command:${interaction.data.name}] Error handling command:`, error);
				return Response.json(errorReply('An error occurred while processing the command. Please try again later.'));
			}
		}

		// Route autocomplete interactions to their respective handlers
		if (interaction.type === InteractionType.ApplicationCommandAutocomplete) {
			try {
				const command = commandMap.get(interaction.data.name);
				if (!command || !command.autocomplete) {
					console.error(`[index:autocomplete:${interaction.data.name}] Unknown command or autocomplete not implemented`);
					return Response.json({
						type: InteractionResponseType.ApplicationCommandAutocompleteResult,
						data: { choices: [] },
					});
				}
				return Response.json(await command.autocomplete(interaction, env, ctx));
			} catch (error) {
				console.error(`[index:autocomplete:${interaction.data.name}] Error handling autocomplete:`, error);
				return Response.json({
					type: InteractionResponseType.ApplicationCommandAutocompleteResult,
					data: { choices: [] },
				});
			}
		}

		// Route component interactions to their respective handlers keyed on the custom_id prefix (the command name).
		if (interaction.type === InteractionType.MessageComponent) {
			const commandName = interaction.data.custom_id.split(':')[0];
			try {
				const command = commandMap.get(commandName);
				if (!command || !command.componentHandler) {
					console.error(`[index:component:${commandName}] Unknown command or component handler not implemented`);
					return Response.json({
						type: InteractionResponseType.ChannelMessageWithSource,
						data: { content: 'Unknown command or component handler not implemented', flags: MessageFlags.Ephemeral },
					});
				}
				return Response.json(await command.componentHandler(interaction, env, ctx));
			} catch (error) {
				console.error(`[index:component:${commandName}] Error handling component ${interaction.data.custom_id}:`, error);
				return Response.json({
					type: InteractionResponseType.ChannelMessageWithSource,
					data: { content: 'An error occurred while processing the component. Please try again later.', flags: MessageFlags.Ephemeral },
				});
			}
		}

		// Route modal submit interactions to their respective handlers keyed on the custom_id prefix (the command name).
		if (interaction.type === InteractionType.ModalSubmit) {
			const commandName = interaction.data.custom_id.split(':')[0];
			try {
				const command = commandMap.get(commandName);
				if (!command || !command.modalHandler) {
					console.error(`[index:modal:${commandName}] Unknown command or modal handler not implemented`);
					return Response.json({
						type: InteractionResponseType.ChannelMessageWithSource,
						data: { content: 'Unknown command or modal handler not implemented', flags: MessageFlags.Ephemeral },
					});
				}
				return Response.json(await command.modalHandler(interaction, env, ctx));
			} catch (error) {
				console.error(`[index:modal:${commandName}] Error handling modal submit ${interaction.data.custom_id}:`, error);
				return Response.json({
					type: InteractionResponseType.ChannelMessageWithSource,
					data: { content: 'An error occurred while processing the modal. Please try again later.', flags: MessageFlags.Ephemeral },
				});
			}
		}
		// If the interaction type is not recognized, return a 400 Bad Request response.
		return new Response('Unhandled interaction type', { status: 400 });
	},
} satisfies ExportedHandler<Env>;
