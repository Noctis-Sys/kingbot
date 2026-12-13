import { MessageFlags, type APIInteractionResponse, InteractionResponseType } from 'discord-api-types/v10';

/**
 * Creates an ephemeral reply for an Interaction
 * @export
 * @param {string} content Message content for Interaction reply
 * @returns {APIInteractionResponse} The Interaction response object
 */
export const errorReply = (content: string): APIInteractionResponse => ({
	type: InteractionResponseType.ChannelMessageWithSource,
	data: { content, flags: MessageFlags.Ephemeral, allowed_mentions: { parse: [], users: [] } },
});
