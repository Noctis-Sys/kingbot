/**
 * Generates a random integer between the specified minimum and maximum values (inclusive).
 * @export
 * @param {number} min The minimum value (inclusive).
 * @param {number} max The maximum value (inclusive).
 * @returns {number} A random integer between min and max.
 */
export const randInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
