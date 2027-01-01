import { createBot } from '@noctis-sys/discord-bot-core';
import { commands } from './commands';
import { routes } from './routes';

export default createBot<Env>({ commands, routes });
