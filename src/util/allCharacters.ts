/**
 * The "All Characters" pseudo-entry shown alongside the heroes in `/sens` and `/setsens`.
 * It is not a `hero_roster` row: selecting it reads or writes the global sens profile (`global_sens_data`) instead of a hero's.
 * `name` is the label users see; `value` is what a picked autocomplete suggestion submits (snake_case, like the roster slugs).
 * @export
 * @type {{ readonly name: 'All Characters', readonly value: 'all_characters' }}
 */
export const ALL_CHARACTERS = { name: 'All Characters', value: 'all_characters' } as const;

/**
 * `ALL_CHARACTERS.name` lowercased once, for the case-insensitive comparisons below.
 * @type {string}
 */
const NAME_LOWER = ALL_CHARACTERS.name.toLowerCase();

/**
 * Checks whether a submitted character argument means "All Characters".
 * Accepts either form, in any case: a picked suggestion arrives as `ALL_CHARACTERS.value`,
 * a free-typed entry as `ALL_CHARACTERS.name`. It must be an exact match, not a partial one.
 * @export
 * @param {string} query The submitted character argument (a slug, or a name typed by the user).
 * @returns {boolean} `true` if `query` equals the value or the name of "All Characters", ignoring case; otherwise `false`.
 */
export function isAllCharacters(query: string): boolean {
	const q = query.toLowerCase();
	return q === ALL_CHARACTERS.value || q === NAME_LOWER;
}

/**
 * Decides whether autocomplete should offer the "All Characters" suggestion for what the user has typed so far.
 * Matches when the text is a case-insensitive substring of either the name or the value,
 * so an empty string always matches and the suggestion shows before anything is typed.
 * @export
 * @param {string} partial The focused option's text typed so far, already trimmed by `getAutocompleteOption`.
 * @returns {boolean} `true` if `partial` occurs in the name or the value of "All Characters", ignoring case; otherwise `false`.
 */
export function suggestsAllCharacters(partial: string): boolean {
	const p = partial.toLowerCase();
	return NAME_LOWER.includes(p) || ALL_CHARACTERS.value.includes(p);
}
