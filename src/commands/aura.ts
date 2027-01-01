import type { Command } from './types';
import {
	ApplicationCommandOptionType,
	InteractionResponseType,
	type APIChatInputApplicationCommandInteraction,
	type APIApplicationCommandInteractionDataUserOption,
} from 'discord-api-types/v10';
import { errorReply } from '@noctis-sys/discord-bot-core';
import { randInt } from '../util/math';

/**
 * A command that allows users to check their aura number or the aura number of another user. The aura number is randomly generated between 1 and 1000.
 * @export
 * @type {Command}
 */
export const aura: Command = {
	definition: {
		name: 'aura',
		description: 'Get your aura number',
		options: [
			{
				type: ApplicationCommandOptionType.User,
				name: 'target',
				description: 'Who you want to check aura number',
				required: false,
			},
		],
	},
	handler: async (interaction, env) => {
		const i = interaction as APIChatInputApplicationCommandInteraction;
		const invoker = i.member?.user ?? i.user;
		if (!invoker) {
			return errorReply('Could not identify who invoked this command.');
		}

		const option = i.data.options?.find(
			(o): o is APIApplicationCommandInteractionDataUserOption => o.name === 'target' && o.type === ApplicationCommandOptionType.User,
		);

		let target = invoker;
		if (option && i.data.resolved?.users?.[option.value]) {
			target = i.data.resolved.users[option.value];
		}
		// A failed lookup (e.g. the KV free-tier daily limit) shouldn't stop the roll — it just isn't rigged.
		let rigged: string | null = null;
		try {
			rigged = await env.RIGGED_AURA.get(target.id);
		} catch (error) {
			console.error('[aura:handler] Failed to read rigged aura:', error);
		}

		let auraNumber: number;
		if (rigged === 'TRUE') auraNumber = randInt(800, 1000);
		else auraNumber = randInt(1, 1000);
		const content = `<@${target.id}> has ${auraNumber} aura`;
		return {
			type: InteractionResponseType.ChannelMessageWithSource,
			data: {
				content,
				allowed_mentions: { parse: [], users: [] },
			},
		};
	},
};
