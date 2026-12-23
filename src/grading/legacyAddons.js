/**
 * The 2.x add-on contracts for grading
 *
 * Add-ons put panels and their data on window, for wp-admin only. Everything is
 * read when a screen renders, because an add-on's script can load after the
 * screen's. For document viewers, see ../viewers/legacyViewers.js.
 *
 * @package
 * @since 3.0.0
 */

/**
 * Get the grading panels and their data.
 *
 * @param {string} surface Where the screen runs.
 * @return {Object} { RubricPanel, educator, AIGradingPanel, ProofreadingPanel, school, PlagiarismPanel }, each null when it's missing.
 */
export const getLegacyPanels = ( surface ) => {
	const read = ( name ) => ( 'admin' === surface && window[ name ] ) || null;

	return {
		RubricPanel: read( 'PPAERubricPanel' ),
		educator: read( 'pressprimerAssignmentEducatorGrading' ),
		AIGradingPanel: read( 'PPASAIGradingPanel' ),
		ProofreadingPanel: read( 'PPASProofreadingPanel' ),
		school: read( 'pressprimerAssignmentSchoolGrading' ),
		PlagiarismPanel: read( 'PPAEntPlagiarismPanel' ),
	};
};
