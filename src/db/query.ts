// Database functions for accessing sens data.
import { ALL_CHARACTERS } from '../util/allCharacters';
import { SensType } from '../util/formatting';

/**
 * Gets the roster data for a given search term.
 * @export
 * @param {D1Database} db D1Database instance
 * @param {string} search The search term to use.
 * @returns {Promise<RosterEntry[]>} A promise resolving to an array of RosterEntry objects.
 */
export async function getRosterData(db: D1Database, search: string): Promise<RosterEntry[]> {
	const { results } = await db
		.prepare(
			`SELECT slug, name 
                FROM hero_roster 
                WHERE name LIKE '%' || ?1 || '%' OR slug LIKE '%' || ?1 || '%' 
                ORDER BY 
                    CASE 
                        WHEN name LIKE ?1 THEN 0 
                        WHEN name LIKE ?1 || '%' THEN 1 
                        WHEN name LIKE '% ' || ?1 || '%' THEN 2 
                        WHEN name LIKE '%-' || ?1 || '%' THEN 2 
                        ELSE 3 
                    END, 
                    name ASC 
                    LIMIT 25`,
		)
		.bind(search)
		.all<RosterEntry>();
	return results;
}

/**
 * Gets the sensitivity profile for a character.
 * @export
 * @param {D1Database} db D1Database instance
 * @param {string} search The slug or name of the character to search for.
 * @returns {Promise<SensProfile[]>} One row per sens type the character has. A character with no sens rows returns a single
 * row with `type` `null`; an empty array means no character matched.
 */
export async function getSensProfile(db: D1Database, search: string): Promise<SensProfile[]> {
	const { results } = await db
		.prepare(
			`SELECT r.name, r.slug, s.type, s.x_axis, s.y_axis, s.dpi, s.updated_at
             FROM hero_roster r 
             LEFT JOIN sens_data s ON s.slug = r.slug 
             WHERE r.slug = ?1 OR r.name = ?1 COLLATE NOCASE
             ORDER BY s.type ASC`,
		)
		.bind(search)
		.all<SensProfile>();
	return results;
}

/**
 * Gets the global sensitivity profile.
 * @export
 * @param {D1Database} db D1Database instance.
 * @returns {Promise<SensProfile[]>} A promise resolving to an array of SensProfile objects.
 */
export async function getGlobalSensProfile(db: D1Database): Promise<SensProfile[]> {
	const { results } = await db
		.prepare(
			`SELECT ?1 as name, ?2 as slug, type, x_axis, y_axis, dpi, updated_at
                FROM global_sens_data
                ORDER BY type
            `,
		)
		.bind(ALL_CHARACTERS.name, ALL_CHARACTERS.value)
		.all<SensProfile>();
	return results;
}

/**
 * Sets the sensitivity profile for a character.
 * @export
 * @param {D1Database} db The D1Database instance.
 * @param {string} slug The slug of the character.
 * @param {SensProfileUpdate} profile The SensProfileUpdate object containing the character's information.
 * @returns {Promise<void>} Resolves once the row is inserted or updated; rejects if the D1 write fails.
 */
export async function setSensProfile(db: D1Database, slug: string, profile: SensProfileUpdate) {
	await db
		.prepare(
			`
		INSERT INTO sens_data (slug, type, x_axis, y_axis, dpi, updated_at)
		VALUES (?1, ?2, ?3, ?4, ?5, unixepoch())
		ON CONFLICT (slug, type) DO UPDATE SET
			x_axis = excluded.x_axis,
			y_axis = excluded.y_axis,
			dpi = excluded.dpi,
			updated_at = unixepoch()
		`,
		)
		.bind(slug, profile.type, profile.x_axis, profile.y_axis, profile.dpi)
		.run();
}

/**
 * Sets the global sensitivity profile.
 * @export
 * @param {D1Database} db D1Database instance.
 * @param {SensProfileUpdate} profile The SensProfileUpdate object containing the global profile's information.
 * @returns {Promise<void>} Resolves once the row is inserted or updated; rejects if the D1 write fails.
 */
export async function setGlobalSensProfile(db: D1Database, profile: SensProfileUpdate) {
	await db
		.prepare(
			`
		INSERT INTO global_sens_data (type, x_axis, y_axis, dpi, updated_at)
		VALUES (?1, ?2, ?3, ?4, unixepoch())
		ON CONFLICT (type) DO UPDATE SET
			x_axis = excluded.x_axis,
			y_axis = excluded.y_axis,
			dpi = excluded.dpi,
			updated_at = unixepoch()
		`,
		)
		.bind(profile.type, profile.x_axis, profile.y_axis, profile.dpi)
		.run();
}

/**
 * A type representing a roster entry for a character.
 * @export
 * @interface RosterEntry
 * @property {string} slug - The slug of the character.
 * @property {string} name - The name of the character.
 */
export interface RosterEntry {
	slug: string;
	name: string;
}

/**
 * A type representing a sens profile for a character.
 * @export
 * @interface SensProfile
 * @property {string} name - The name of the character.
 * @property {string} slug - The slug of the character.
 * @property {string | null} type - The type of sens profile (e.g., "Mouse & Keyboard", "Controller"). Can be null if no profile exists.
 * @property {string | null} x_axis - The X-axis sensitivity value. Can be null if no profile exists.
 * @property {string | null} y_axis - The Y-axis sensitivity value. Can be null if no profile exists.
 * @property {number | null} updated_at - The timestamp of the last update to the profile. Can be null if no profile exists.
 * @property {number | null} dpi - The DPI setting for Mouse & Keyboard profiles. Can be null if not applicable or unknown.
 */
export interface SensProfile {
	name: string;
	slug: string;
	type: string | null;
	x_axis: string | null;
	y_axis: string | null;
	updated_at: number | null;
	// Only ever set on Mouse & Keyboard rows; NULL when unknown.
	dpi: number | null;
}

/**
 * A type representing the data needed to update a sens profile.
 * @export
 * @interface SensProfileUpdate
 * @property {SensType['type']} type - The type of sens profile (e.g., "Mouse & Keyboard", "Controller").
 * @property {string} x_axis - The X-axis sensitivity value.
 * @property {string} y_axis - The Y-axis sensitivity value.
 * @property {number | null} dpi - The DPI setting for Mouse & Keyboard profiles. Can be null if not applicable or unknown.
 */
export interface SensProfileUpdate {
	type: SensType['type'];
	x_axis: string;
	y_axis: string;
	dpi: number | null;
}
