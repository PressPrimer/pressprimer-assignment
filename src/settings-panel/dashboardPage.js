/**
 * What the General and Status tabs show about the front-end dashboard page
 *
 * @package
 * @since 3.0.0
 */

import { __, sprintf } from '@wordpress/i18n';

/**
 * Get a page's name for lists. Untitled pages show their ID.
 *
 * @param {Object} page Page with id and title.
 * @return {string} Name.
 */
export const getPageLabel = ( page ) =>
	page.title ||
	sprintf(
		/* translators: %d: page ID */
		__( '(no title) #%d', 'pressprimer-assignment' ),
		page.id
	);

/**
 * Find a published page
 *
 * @param {Object} dashboard Dashboard data from PHP.
 * @param {number} pageId    Page ID.
 * @return {Object|undefined} The page, or undefined when it isn't published.
 */
export const findPage = ( dashboard, pageId ) =>
	dashboard.pages.find( ( page ) => page.id === pageId );

/**
 * Get the reasons a page can't be the dashboard
 *
 * @param {Object} dashboard Dashboard data from PHP.
 * @param {number} pageId    Page ID, or 0 for none.
 * @return {string[]} Warnings. Empty when there are none.
 */
export const getPageWarnings = ( dashboard, pageId ) => {
	if ( ! pageId ) {
		return [];
	}

	const page = findPage( dashboard, pageId );

	if ( ! page ) {
		return [
			sprintf(
				/* translators: %d: page ID */
				__(
					'Page #%d is unpublished or deleted.',
					'pressprimer-assignment'
				),
				pageId
			),
		];
	}

	const warnings = [];

	if ( pageId === dashboard.frontPageId ) {
		warnings.push(
			__(
				'WordPress doesn’t support the dashboard on the front page. Choose another page.',
				'pressprimer-assignment'
			)
		);
	}

	if ( ! page.hasDashboard ) {
		warnings.push(
			__(
				'This page doesn’t contain the Dashboard block.',
				'pressprimer-assignment'
			)
		);
	}

	return warnings;
};
