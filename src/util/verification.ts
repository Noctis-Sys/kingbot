import type { AccessRule } from '@noctis-sys/discord-bot-core';

/**
 * Who may use staff-only commands: the bot owner anywhere, or members of the Kingsman HQ guild with the staff role.
 * @export
 * @param {Env} env The environment variables containing the bot owner ID, Kingsman HQ guild ID, and staff role ID.
 * @returns {AccessRule} The rule to pass to the core's `isAllowed`.
 */
export const staffRule = (env: Env): AccessRule => ({
	userIds: [env.OWNER_ID],
	guildIds: [env.KINGSMAN265_HQ],
	roleIds: [env.KINGSMAN265_HQ_STAFF],
});
