import {
	APIChatInputApplicationCommandInteraction,
	APIApplicationCommandAutocompleteInteraction,
	APIMessageComponentInteraction,
	APIModalSubmitInteraction,
} from 'discord-api-types/v10';

/**
 * Checks if the user is allowed to use a command or interaction. Allowed users are either the bot owner or members of the Kingsman HQ guild with the staff role.
 * @export
 * @param {APIChatInputApplicationCommandInteraction | APIApplicationCommandAutocompleteInteraction | APIMessageComponentInteraction | APIModalSubmitInteraction} interaction The interaction to check.
 * @param {Env} env The environment variables containing the bot owner ID, Kingsman HQ guild ID, and staff role ID.
 * @returns {boolean} True if the user is allowed, false otherwise.
 */
export function isAllowed(
	interaction:
		| APIChatInputApplicationCommandInteraction
		| APIApplicationCommandAutocompleteInteraction
		| APIMessageComponentInteraction
		| APIModalSubmitInteraction,
	env: Env,
): boolean {
	const user = interaction.member?.user ?? interaction.user;
	if (user?.id === env.OWNER_ID) return true;
	return interaction.guild_id === env.KINGSMAN265_HQ && (interaction.member?.roles.includes(env.KINGSMAN265_HQ_STAFF) ?? false);
}
