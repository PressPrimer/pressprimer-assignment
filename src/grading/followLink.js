/**
 * Get a click handler for a link that goes through a `nav` adapter.
 *
 * A plain click uses the adapter. A click that opens a new tab or window is
 * left to the browser, which uses the link's address.
 *
 * @param {Function} go What a plain click does.
 * @return {Function} Click handler.
 */
export const followLink = ( go ) => ( event ) => {
	if (
		event.ctrlKey ||
		event.metaKey ||
		event.shiftKey ||
		event.altKey ||
		0 !== event.button
	) {
		return;
	}

	event.preventDefault();
	go();
};
