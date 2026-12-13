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
import { errorReply } from '../util/errorHandling';
import { getStringOption, getAutocompleteOption, getStringById } from '../util/options';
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

export const setsens: Command = {
	developerOnly: true,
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
			console.error('[setsens] Failed to fetch sens profiles:', error);
			return errorReply('Failed to fetch sens profiles. Please try again later.');
		}
		if (sensProfiles.length === 0) {
			return errorReply(`No character found: <${query ?? ALL_CHARACTERS.name}>`);
		}

		return {
			type: InteractionResponseType.ChannelMessageWithSource,
			data: {
				components: [
					buildSensContainer(
						sensProfiles,
						`No sens profiles found for character: **${query ?? ALL_CHARACTERS.name}**, click a button to edit the sens profile.`,
						(slug, sensType, profile) => ({
							type: ComponentType.Button,
							style: ButtonStyle.Secondary,
							label: profile ? 'Edit' : 'Set',
							custom_id: `setsens:${slug}:${sensType.code}`,
						}),
					),
				],
				flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
				allowed_mentions: { parse: [], users: [] },
			},
		};
	},
	componentHandler: async (interaction, env, ctx) => {
		// TODO: Implement component handler
		// Send a modal to edit the sens profile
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
			console.error('[setsens] Failed to fetch sens profile:', error);
			return errorReply('Failed to fetch sens profile. Please try again later.');
		}
		if (charProfile.length === 0) {
			return errorReply(`No sens profile found for character: **${slug}**`);
		}
		console.log(`[setsens:ComponentHandler] Fetched sens profile for ${slug}:`, charProfile);
		const sensProfile = charProfile.find((p) => p.type === sensType.type);

		const modal = buildSensModal(slug, sensType, sensProfile, charProfile[0].name);
		return {
			type: InteractionResponseType.Modal,
			data: modal,
		};
	},
	modalHandler: async (interaction, env, ctx) => {
		// TODO: Implement modal handler

		// Verify
		if (!isAllowed(interaction, env)) {
			return errorReply('You are not allowed to use this command.');
		}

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

		try {
			const profiles = isAllCharacters(slug) ? await getGlobalSensProfile(env.DB) : await getSensProfile(env.DB, slug);
			const buildSetSensComponents = (profiles: SensProfile[], label: string) => [
				buildSensContainer(
					profiles,
					`No sens profiles found for character: **${label}**, click a button to edit the sens profile.`,
					(slug, sensType, profile) => ({
						type: ComponentType.Button,
						style: ButtonStyle.Secondary,
						label: profile ? 'Edit' : 'Set',
						custom_id: `setsens:${slug}:${sensType.code}`,
					}),
				),
			];
			return {
				type: InteractionResponseType.UpdateMessage,
				data: {
					components: buildSetSensComponents(profiles, profiles[0]?.name ?? slug),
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
			console.error('[setsens] Failed to load roster data:', error);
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

const buildSensModal = (
	slug: string,
	sensType: SensType,
	profile: SensProfile | undefined,
	charProfile: string,
): APIModalInteractionResponseCallbackData => {
	// Build the core modal structure
	const modalTitle = `Set Sens Profile for ${charProfile}`;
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
