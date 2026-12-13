import {
	APIModalSubmissionComponent,
	ApplicationCommandOptionType,
	ComponentType,
	type APIApplicationCommandInteractionDataOption,
} from 'discord-api-types/v10';

/**
 * Gets a string option from the interaction options, trimmed. Returns undefined if the option is not present or not a string.
 * @export
 * @param {APIApplicationCommandInteractionDataOption[] | undefined} options The array to search
 * @param {string} name The name of the option to find
 * @returns {string | undefined} The trimmed value if found, otherwise undefined
 */
export function getStringOption(options: APIApplicationCommandInteractionDataOption[] | undefined, name: string): string | undefined {
	const option = options?.find((o) => o.name === name && o.type === ApplicationCommandOptionType.String);
	return option?.type === ApplicationCommandOptionType.String ? option.value.trim() : undefined;
}
/**
 * Gets the value of the focused string option from the interaction options, trimmed. Returns an empty string if the option is not present or not a string.
 * @export
 * @param {APIApplicationCommandInteractionDataOption[]} options The array to search
 * @returns {string} The trimmed value if found, otherwise an empty string
 */
export function getAutocompleteOption(options: APIApplicationCommandInteractionDataOption[]): string {
	const focused = options.find((o) => o.type === ApplicationCommandOptionType.String && o.focused);
	const query = focused?.type === ApplicationCommandOptionType.String ? focused.value.trim() : '';
	return query;
}

/**
 * Gets the value of a text input component by its custom ID.
 * @export
 * @param {APIModalSubmissionComponent[]} components The array of components to search
 * @param {string} id The custom ID of the text input component
 * @returns {string | undefined} The value of the text input component if found, otherwise undefined
 */
export const getStringById = (components: APIModalSubmissionComponent[], id: string): string | undefined => {
	const component = components.find((c) => c.type === ComponentType.Label && c.component.custom_id === id);
	if (!component || component.type !== ComponentType.Label) {
		return undefined;
	}
	const textInput = component.component;
	if (textInput.type !== ComponentType.TextInput) {
		return undefined;
	}
	return textInput.value.trim();
};
