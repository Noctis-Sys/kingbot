import {
	CDNRoutes,
	ImageFormat,
	InteractionResponseType,
	RouteBases,
	type APIUser,
	type DefaultUserAvatarAssets,
} from 'discord-api-types/v10';
import type { Command } from './types';
import { errorReply } from '@noctis-sys/discord-bot-core';
import { recordCharge } from '../db/charges';

// Must be a direct link to the .gif file — embeds don't render a GIF from a page URL.
const CHARGE_GIF_URL = 'https://static2.klipy.com/ii/35ccce3d852f7995dd2da910f2abd795/d4/e3/3tK93Eif.gif';

/**
 * The color of the ember for /charge command embeds, in decimal (0xc0392b).
 * @export
 * @type {number}
 */
export const CHARGE_COLOR = 0xc0392b;

/**
 * The user's avatar URL, animated if they have one, or Discord's default avatar when they have none.
 * @param {APIUser} user
 * @returns {string}
 */
function avatarUrl(user: APIUser): string {
	if (user.avatar) {
		const format = user.avatar.startsWith('a_') ? ImageFormat.GIF : ImageFormat.PNG;
		return RouteBases.cdn + CDNRoutes.userAvatar(user.id, user.avatar, format);
	}
	// Migrated (discriminator "0") users index by snowflake; legacy users by discriminator.
	const index = user.discriminator === '0' ? Number((BigInt(user.id) >> 22n) % 6n) : Number(user.discriminator) % 5;
	return RouteBases.cdn + CDNRoutes.defaultUserAvatar(index as DefaultUserAvatarAssets);
}

/**
 * Replies with a charge embed, and records the charge in the database
 * @export
 * @type {Command}
 */
export const charge: Command = {
	definition: {
		name: 'charge',
		description: 'CHARGE!',
	},
	handler: async (interaction, env) => {
		const invoker = interaction.member?.user ?? interaction.user;
		if (!invoker) {
			return errorReply('Could not identify who invoked this command.');
		}

		// A failed count (e.g. the D1 free-tier daily limit) shouldn't stop the charge — it just goes out without a footer.
		let total: number | undefined;
		try {
			total = await recordCharge(env.DB, invoker.id);
		} catch (error) {
			console.error('[charge:handler] Failed to record charge:', error);
		}

		const name = interaction.member?.nick ?? invoker.global_name ?? invoker.username;
		return {
			type: InteractionResponseType.ChannelMessageWithSource,
			data: {
				embeds: [
					{
						color: CHARGE_COLOR,
						author: { name: `${name} is charging!`, icon_url: avatarUrl(invoker) },
						image: { url: CHARGE_GIF_URL },
						footer: total === undefined ? undefined : { text: `Charge #${total.toLocaleString('en-US')}` },
					},
				],
			},
		};
	},
};
