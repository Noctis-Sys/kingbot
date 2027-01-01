import {
	ApplicationCommandOptionType,
	ButtonStyle,
	ComponentType,
	InteractionResponseType,
	MessageFlags,
	type APIChatInputApplicationCommandInteraction,
	type APIApplicationCommandAutocompleteInteraction,
	type APIMessageComponentInteraction,
	APIModalInteractionResponseCallbackComponent,
	APIModalInteractionResponseCallbackData,
	APIModalSubmitInteraction,
} from 'discord-api-types/v10';
import type { Command } from './types';
import { errorReply } from '@noctis-sys/discord-bot-core';
import { getStringOption, getAutocompleteOption, getStringById } from '@noctis-sys/discord-bot-core';
import {
	getRosterData,
	getSensProfile,
	getGlobalSensProfile,
	SensProfile,
	setSensProfile,
	SensProfileUpdate,
	setGlobalSensProfile,
} from '../db/query';
import { ALL_CHARACTERS, isAllCharacters, suggestsAllCharacters } from '../util/allCharacters';
import { isAllowed } from '../util/verification';
import { buildSensContainer, DEFAULT_DPI, SensType, sensTypeFromCode } from '../util/formatting';

/**
 * Sets the sens profile for a character or global profile. The handler, component handler and modal handler are gated by `isAllowed`; autocomplete is not.
 * @export
 * @type {Command}
 */
export const setsens: Command = {
	developerOnly: false,
	definition: {
		name: 'setsens',
		description: 'Set a sens profile for a character',
		options: [
			{
				type: ApplicationCommandOptionType.String,
				name: 'character',
				description: 'The character to set sens for',
				required: false,
				autocomplete: true,
			},
		],
	},
	handler: async (interaction, env) => {
		const i = interaction as APIChatInputApplicationCommandInteraction;
		const query = getStringOption(i.data.options, 'character')?.toLowerCase();

		if (!isAllowed(i, env)) {
			return errorReply('You are not allowed to use this command.');
		}
		let sensProfiles: SensProfile[];
		try {
			if (!query || isAllCharacters(query)) {
				sensProfiles = await getGlobalSensProfile(env.DB);
			} else {
				sensProfiles = await getSensProfile(env.DB, query);
			}
		} catch (error) {
			console.error('[setsens:handler] Failed to fetch sens profiles:', error);
			return errorReply('Failed to fetch sens profiles. Please try again later.');
		}
		if (sensProfiles.length === 0) {
			return errorReply(`No character found: <${query ?? ALL_CHARACTERS.name}>`);
		}

		return {
			type: InteractionResponseType.ChannelMessageWithSource,
			data: {
				components: [
					buildSensContainer(sensProfiles, (slug, sensType, profile) => ({
						type: ComponentType.Button,
						style: ButtonStyle.Secondary,
						label: profile ? 'Edit' : 'Set',
						custom_id: `setsens:${slug}:${sensType.code}`,
					})),
				],
				flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
				allowed_mentions: { parse: [], users: [] },
			},
		};
	},
	componentHandler: async (interaction, env, ctx) => {
		const i = interaction as APIMessageComponentInteraction;

		if (!isAllowed(i, env)) {
			return errorReply('You are not allowed to use this command.');
		}

		const [slug, code] = i.data.custom_id.split(':').slice(1);
		const sensType = sensTypeFromCode(code);
		if (!sensType) {
			return errorReply(`Invalid sens type code: ${code}`);
		}
		let charProfile: SensProfile[] = [];
		try {
			// "All Characters" isn't a hero_roster row; its profiles live in global_sens_data.
			if (isAllCharacters(slug)) {
				charProfile = await getGlobalSensProfile(env.DB);
			} else {
				charProfile = await getSensProfile(env.DB, slug);
			}
		} catch (error) {
			console.error('[setsens:componentHandler] Failed to fetch sens profile:', error);
			return errorReply('Failed to fetch sens profile. Please try again later.');
		}
		if (charProfile.length === 0) {
			return errorReply(`No sens profile found for character: **${slug}**`);
		}
		const sensProfile = charProfile.find((p) => p.type === sensType.type);

		const modal = buildSensModal(slug, sensType, sensProfile, charProfile[0].name);
		return {
			type: InteractionResponseType.Modal,
			data: modal,
		};
	},
	modalHandler: async (interaction, env, ctx) => {
		// Verify
		if (!isAllowed(interaction, env)) {
			return errorReply('You are not allowed to use this command.');
		}

		// Build profile for update
		const i = interaction as APIModalSubmitInteraction;
		const [slug, code] = i.data.custom_id.split(':').slice(1);
		const sensType = sensTypeFromCode(code);
		if (!sensType) {
			return errorReply(`Invalid sens type code: ${code}`);
		}

		const x_axis = getStringById(i.data.components, `x_axis`);
		const y_axis = getStringById(i.data.components, `y_axis`);
		const dpiString = getStringById(i.data.components, `dpi`);

		if (!x_axis || !y_axis) {
			return errorReply('X-Axis and Y-Axis values are required.');
		}

		let dpi: number | null = null;
		if (sensType.type === 'Mouse & Keyboard') {
			dpi = Number(dpiString);
			if (!dpiString || !Number.isInteger(dpi) || dpi <= 0) {
				return errorReply('DPI must be a positive integer.');
			}
		}

		// Build the SensProfileUpdate object
		const profileUpdate: SensProfileUpdate = {
			type: sensType.type,
			x_axis,
			y_axis,
			dpi,
		};

		// Write the update to DB
		try {
			if (isAllCharacters(slug)) {
				// Handle global sens profile update
				await setGlobalSensProfile(env.DB, profileUpdate);
			} else {
				// Handle character-specific sens profile update
				await setSensProfile(env.DB, slug, profileUpdate);
			}
		} catch (error) {
			console.error('[setsens:modalHandler] Failed to update sens profile:', error);
			return errorReply('Failed to update sens profile. Please try again later.');
		}

		// Refresh the message with the updated sens profiles
		try {
			const profiles = isAllCharacters(slug) ? await getGlobalSensProfile(env.DB) : await getSensProfile(env.DB, slug);
			const buildSetSensComponents = (profiles: SensProfile[]) => [
				buildSensContainer(profiles, (slug, sensType, profile) => ({
					type: ComponentType.Button,
					style: ButtonStyle.Secondary,
					label: profile ? 'Edit' : 'Set',
					custom_id: `setsens:${slug}:${sensType.code}`,
				})),
			];
			return {
				type: InteractionResponseType.UpdateMessage,
				data: {
					components: buildSetSensComponents(profiles),
					flags: MessageFlags.IsComponentsV2,
					allowed_mentions: { parse: [], users: [] },
				},
			};
		} catch (error) {
			console.error('[setsens:modalHandler] Failed to fetch updated sens profiles:', error);
			return errorReply('Sens profile saved, but the panel could not be refreshed. Run /setsens again to see it.');
		}
	},
	autocomplete: async (interaction, env) => {
		let roster;
		const i = interaction as APIApplicationCommandAutocompleteInteraction;
		const query = getAutocompleteOption(i.data.options);
		try {
			roster = await getRosterData(env.DB, query);
		} catch (error) {
			console.error('[setsens:autocomplete] Failed to load roster data:', error);
			return {
				type: InteractionResponseType.ApplicationCommandAutocompleteResult,
				data: {
					choices: [],
				},
			};
		}
		const choices = roster.map((p) => ({ name: p.name, value: p.slug }));
		// "All Characters" isn't a hero_roster row; the handler maps its value to the global profile.
		if (suggestsAllCharacters(query)) {
			choices.unshift({ ...ALL_CHARACTERS });
		}
		return {
			type: InteractionResponseType.ApplicationCommandAutocompleteResult,
			data: {
				// Discord rejects the whole response (not just the extras) above 25 choices.
				choices: choices.slice(0, 25),
			},
		};
	},
};

/**
 * Builds a modal for setting a sens profile.
 * @param {string} slug The character's slug.
 * @param {SensType} sensType The type of sens profile.
 * @param {SensProfile | undefined} profile The existing sens profile, if it exists.
 * @param {string} charDisplayName The display name of the character.
 * @returns {APIModalInteractionResponseCallbackData} The modal data.
 */
const buildSensModal = (
	slug: string,
	sensType: SensType,
	profile: SensProfile | undefined,
	charDisplayName: string,
): APIModalInteractionResponseCallbackData => {
	// Build the core modal structure
	const modalTitle = `Set Sens Profile for ${charDisplayName}`;
	// custom_id format: `setsens:<slug>:<code>`. `setsens` is the command name, which index.ts routes on (the part before the first ':');
	// <slug> is the hero's slug or ALL_CHARACTERS.value; <code> is the SensType code (`mkb` or `controller`).
	const customId = `setsens:${slug}:${sensType.code}`;
	const components: APIModalInteractionResponseCallbackComponent[] = [];

	// Set a sub title to indicate type
	const profileTitle: APIModalInteractionResponseCallbackComponent = {
		type: ComponentType.TextDisplay,
		content: `**${sensType.type}**`,
	};
	components.push(profileTitle);

	// Gather input per field, pre-filling with existing values if available
	const xAxisInput: APIModalInteractionResponseCallbackComponent = {
		type: ComponentType.Label,
		label: `X-Axis`,
		component: {
			type: ComponentType.TextInput,
			custom_id: `x_axis`,
			style: 1, // Short
			placeholder: 'Enter X-Axis value',
			value: profile?.x_axis ?? '',
		},
	};
	components.push(xAxisInput);

	const yAxisInput: APIModalInteractionResponseCallbackComponent = {
		type: ComponentType.Label,
		label: `Y-Axis`,
		component: {
			type: ComponentType.TextInput,
			custom_id: `y_axis`,
			style: 1, // Short
			placeholder: 'Enter Y-Axis value',
			value: profile?.y_axis ?? '',
		},
	};
	components.push(yAxisInput);

	//  Add conditional DPI input
	if (sensType.type === 'Mouse & Keyboard') {
		const dpiInput: APIModalInteractionResponseCallbackComponent = {
			type: ComponentType.Label,
			label: `DPI`,
			component: {
				type: ComponentType.TextInput,
				custom_id: `dpi`,
				style: 1, // Short
				placeholder: `Enter a DPI value (e.g., ${DEFAULT_DPI})`,
				value: profile?.dpi?.toString() ?? '',
			},
		};
		components.push(dpiInput);
	}
	return {
		title: modalTitle,
		custom_id: customId,
		components,
	};
};
