/**
 * Result scales
 *
 * The results a qualitative assignment is graded with. The server checks the
 * same rules: see PressPrimer_Assignment_Grading_Scale.
 *
 * @package
 * @since 3.0.0
 */

export const MIN_RESULTS = 2;
export const MAX_RESULTS = 6;
export const MAX_LABEL_LENGTH = 100;
export const MAX_DESCRIPTION_LENGTH = 500;

/** Not one of the server's presets: the author's own results. */
export const CUSTOM = 'custom-scale';

/**
 * Check whether the grading type is qualitative.
 *
 * @param {string} type Grading type.
 * @return {boolean} True when it is.
 */
export const isQualitativeType = ( type ) => 'qualitative' === type;

// Keys don't count: nobody sees them.
const describe = ( scale ) =>
	JSON.stringify(
		scale.map( ( { label, description, passing } ) => [
			label,
			description || '',
			!! passing,
		] )
	);

/**
 * Find the preset a scale is the same as.
 *
 * @param {Object[]} presets Presets from the server.
 * @param {Object[]} scale   Results.
 * @return {string} Its key, or CUSTOM.
 */
export const findPreset = ( presets, scale ) => {
	const text = describe( scale );
	const match = presets.find(
		( preset ) => describe( preset.scale ) === text
	);

	return match ? match.key : CUSTOM;
};
