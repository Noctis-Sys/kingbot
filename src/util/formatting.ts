import {
	ComponentType,
	type APIButtonComponent,
	type APIComponentInContainer,
	type APIContainerComponent,
	type APITextDisplayComponent,
	type APISectionComponent,
} from 'discord-api-types/v10';
import type { SensProfile } from '../db/query';

/**
 * The available sensitivity types.
 * @type {readonly SensType[]}
 */
const SENS_TYPES = [
	{ type: 'Mouse & Keyboard', code: 'mkb', icon: '🖱️' },
	{ type: 'Controller', code: 'controller', icon: '🎮' },
] as const;

/**
 * A type representing one of the available sensitivity types.
 * @export
 * @typedef {(typeof SENS_TYPES)[number]} SensType
 */
export type SensType = (typeof SENS_TYPES)[number];
/**
 * Shown as the /setsens DPI input's placeholder hint (never submitted); matches the value seeded by migration 0006.
 * @export
 * @type {number}
 */
export const DEFAULT_DPI = 800;
/**
 * Builds the accessory button for one sens type's row; `profile` is undefined when that type has no row yet.
 * @export
 * @callback SensButtonBuilder
 * @param {string} slug The character's slug.
 * @param {SensType} sensType The type of sens profile.
 * @param {SensProfile | undefined} profile The existing sens profile, if it exists.
 * @returns {APIButtonComponent} The built button component.
 */
export type SensButtonBuilder = (slug: string, sensType: SensType, profile: SensProfile | undefined) => APIButtonComponent;

/**
 * Finds a SensType by its code.
 * @export
 * @param {string} code The code of the SensType to find.
 * @returns {SensType | undefined} The SensType with the given code, or undefined if not found.
 */
export const sensTypeFromCode = (code: string): SensType | undefined => {
	return SENS_TYPES.find((t) => t.code === code);
};

/**
 * Renders a character's sens profiles. Pass `buttonFor` to attach a button to each row; omit it for a read-only view.
 * Pass `emptyFooter` to add a small hint below the rows when the character has no sens data at all.
 * @export
 * @param {SensProfile[]} sensProfiles The sens profiles to render; must all be for the same character and non-empty.
 * @param {SensButtonBuilder} [buttonFor] A function to build a button for each sens type's row; if omitted, no buttons are added.
 * @param {string} [emptyFooter] A small hint to display below the rows when the character has no sens data at all; if omitted, no footer is added.
 * @returns {APIContainerComponent} The built container component.
 */
export function buildSensContainer(
	sensProfiles: SensProfile[],
	buttonFor?: SensButtonBuilder,
	emptyFooter?: string,
): APIContainerComponent {
	// Set the header text
	const header: APITextDisplayComponent = {
		type: ComponentType.TextDisplay,
		content: `**Sens Profiles for ${sensProfiles[0].name}**`,
	};
	const components: APIComponentInContainer[] = [header];

	// Every row shares the character's slug (the global profile's is ALL_CHARACTERS.value), so it identifies the button target.
	const slug = sensProfiles[0].slug;

	// Build the TextDisplay components for each sens profile
	for (const sensType of SENS_TYPES) {
		const profile = sensProfiles.find((p) => p.type === sensType.type);
		let content: string;
		if (profile) {
			content = `**${sensType.icon} ${profile.type}**\nX-Axis: \`${profile.x_axis}\`\nY-Axis: \`${profile.y_axis}\`\n`;
			content += profile.dpi !== null ? `DPI: \`${profile.dpi}\`\n` : '';
			content += `-# Last Updated: ${profile.updated_at ? `<t:${profile.updated_at}:R>` : 'Unknown'}`;
		} else {
			content = `**${sensType.icon} ${sensType.type}**\nNo profile available.`;
		}
		const textDisplay: APITextDisplayComponent = {
			type: ComponentType.TextDisplay,
			content,
		};

		if (buttonFor) {
			const section: APISectionComponent = {
				type: ComponentType.Section,
				components: [textDisplay],
				accessory: buttonFor(slug, sensType, profile),
			};
			components.push(section);
		} else {
			components.push(textDisplay);
		}
	}

	// A character with no sens rows comes back as one row whose type (and every sens field) is null.
	if (emptyFooter && sensProfiles.every((p) => p.type === null)) {
		components.push({ type: ComponentType.TextDisplay, content: `-# ${emptyFooter}` });
	}

	return {
		type: ComponentType.Container,
		accent_color: 0xc90076,
		components,
	};
}
