import type { Command } from './types';
import {
	ApplicationCommandOptionType,
	InteractionResponseType,
	type APIChatInputApplicationCommandInteraction,
	type APIApplicationCommandInteractionDataUserOption,
} from 'discord-api-types/v10';
import { errorReply } from '../util/errorHandling';
import { randInt } from '../util/math';

/** The fixed aura reported for the bot owner (`env.OWNER_ID`). */
const OWNER_AURA = 9999;

/**
 * A command that allows users to check their aura number or the aura number of another user. The aura number is randomly generated
 * between 1 and 1000, except for the bot owner, who always has {@link OWNER_AURA}.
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

		const isOwner = Boolean(env.OWNER_ID) && target.id === env.OWNER_ID;
		let auraValue = isOwner ? OWNER_AURA : randInt(1, 1000);
		if (target.id === '1450544501222543646') {
			auraValue = 9967;
		}
		const content = `<@${target.id}> has ${auraValue} aura`;
		return {
			type: InteractionResponseType.ChannelMessageWithSource,
			data: {
				content,
				allowed_mentions: { parse: [], users: [] },
			},
		};
	},
};
