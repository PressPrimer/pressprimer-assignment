/**
 * The 2.x add-on contracts for grading
 *
 * Add-ons put components and their data on window. The grading panels work in
 * wp-admin only; the document viewers also work on the learner's page. The
 * front-end dashboard uses none of them. Everything is read when a screen
 * renders, because an add-on's script can load after the screen's.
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

/**
 * Get an add-on's viewer for a type of file.
 *
 * @param {string} surface   Where the viewer runs.
 * @param {string} extension File extension, in lower case.
 * @return {Function|null} Component that takes { file }.
 */
export const getLegacyViewer = ( surface, extension ) => {
	const viewers =
		( 'dashboard' !== surface && window.PPADocumentViewerOverrides ) || {};

	return viewers[ extension ] || viewers[ '*' ] || null;
};

/**
 * Get an add-on's viewer for text written in the learner's editor.
 *
 * @param {string} surface Where the viewer runs.
 * @return {Function|null} Component that takes { content, wordCount }.
 */
export const getLegacyTextViewer = ( surface ) =>
	( 'dashboard' !== surface && window.PPATextContentOverride ) || null;
