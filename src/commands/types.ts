import type {
	APIApplicationCommandInteraction,
	APIInteractionResponse,
	RESTPostAPIApplicationCommandsJSONBody,
	APIApplicationCommandAutocompleteInteraction,
	APIApplicationCommandAutocompleteResponse,
	APIMessageComponentInteraction,
	APIModalSubmitInteraction,
} from 'discord-api-types/v10';

/**
 * Represents a command that can be registered with the Discord API and executed in response to an interaction.
 * @export
 * @interface Command
 * @property {RESTPostAPIApplicationCommandsJSONBody} definition
 * @property {Function} handler
 * @property {Function} [componentHandler]
 * @property {Function} [modalHandler]
 * @property {boolean} [developerOnly]
 * @property {Function} [autocomplete]
 */
export interface Command {
	definition: RESTPostAPIApplicationCommandsJSONBody;
	developerOnly?: boolean;
	handler: (interaction: APIApplicationCommandInteraction, env: Env, ctx: ExecutionContext) => Promise<APIInteractionResponse>;
	/**
	 * Handles message component interactions for the command. Called when a user interacts with a button, select menu, or other message component.
	 * `index.ts` finds this handler by the component's `custom_id` prefix before the first `:`, so every component this command
	 * creates must use a `custom_id` that starts with `<definition.name>:`.
	 * @param {APIMessageComponentInteraction} interaction The message component interaction.
	 * @param {Env} env The environment variables.
	 * @param {ExecutionContext} ctx The execution context.
	 * @returns {Promise<APIInteractionResponse>} A promise that resolves to an interaction response.
	 */
	componentHandler?: (interaction: APIMessageComponentInteraction, env: Env, ctx: ExecutionContext) => Promise<APIInteractionResponse>;
	/**
	 * Handles modal submit interactions for the command. Called when a user submits a modal that was opened by this command.
	 * `index.ts` finds this handler by the modal's `custom_id` prefix before the first `:`, so every modal this command
	 * opens must use a `custom_id` that starts with `<definition.name>:`.
	 * @param {APIModalSubmitInteraction} interaction The modal submit interaction.
	 * @param {Env} env The environment variables.
	 * @param {ExecutionContext} ctx The execution context.
	 * @returns {Promise<APIInteractionResponse>} A promise that resolves to an interaction response.
	 */
	modalHandler?: (interaction: APIModalSubmitInteraction, env: Env, ctx: ExecutionContext) => Promise<APIInteractionResponse>;
	/**
	 * Handles autocomplete interactions for the command. Called when a user is typing in an option
	 * that has autocomplete enabled.
	 * @param {APIApplicationCommandAutocompleteInteraction} interaction The autocomplete interaction.
	 * @param {Env} env The environment variables.
	 * @param {ExecutionContext} ctx The execution context.
	 * @returns {Promise<APIApplicationCommandAutocompleteResponse>} A promise that resolves to an autocomplete response.
	 */
	autocomplete?: (
		interaction: APIApplicationCommandAutocompleteInteraction,
		env: Env,
		ctx: ExecutionContext,
	) => Promise<APIApplicationCommandAutocompleteResponse>;
}
