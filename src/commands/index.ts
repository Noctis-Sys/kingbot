import { ping } from './ping';
import { duel } from './duel';
import { aura } from './aura';
import { sens } from './sens';
import { charge } from './charge';
import { setsens } from './setsens';
import { chargeLeaderboard } from './chargeLeaderboard';

/**
 * Array of all commands in the bot. Used during registration and for command lookup.
 * @export
 * @type {Command[]}
 */
export const commands = [ping, duel, aura, sens, charge, setsens, chargeLeaderboard];

/**
 * A map of command names to their corresponding command objects. Used for quick lookup of commands by name.
 * @export
 * @type {Map<string, Command>}
 */
export const commandMap = new Map(commands.map((c) => [c.definition.name, c]));
