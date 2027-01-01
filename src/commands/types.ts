import type { Command as CoreCommand } from '@noctis-sys/discord-bot-core';

/**
 * The core's `Command` bound to kingbot's `Env`, so handlers get typed access to its bindings and secrets.
 * @export
 * @typedef {CoreCommand<Env>} Command
 */
export type Command = CoreCommand<Env>;
