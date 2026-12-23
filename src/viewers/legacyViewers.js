/**
 * The 2.x add-on contract for document viewers
 *
 * Add-ons put viewers on window, for wp-admin and the learner's assignment
 * page. The front-end dashboard uses none of them.
 *
 * @package
 * @since 3.0.0
 */

/** The library an add-on's viewer expects on window. */
const LIBRARIES = { pdf: 'pdfjs', docx: 'mammoth', rtf: 'rtf' };

/**
 * Get an add-on's 2.x viewer.
 *
 * @param {string} surface Where the viewer runs.
 * @param {string} type    File extension, or 'text' for text written in the learner's editor.
 * @return {Object|null} { Component, library }. The component takes { file }, or { content, wordCount }.
 */
export const getLegacyViewer = ( surface, type ) => {
	if ( 'dashboard' === surface ) {
		return null;
	}

	const overrides = window.PPADocumentViewerOverrides || {};
	const Component =
		'text' === type
			? window.PPATextContentOverride
			: overrides[ type ] || overrides[ '*' ];

	return Component ? { Component, library: LIBRARIES[ type ] } : null;
};
