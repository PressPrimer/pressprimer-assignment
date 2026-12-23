/**
 * Keyboard shortcuts for a screen, not for the page around it
 *
 * @package
 * @since 3.0.0
 */

import { useEffect, useRef } from '@wordpress/element';

const POPUPS =
	'.ant-modal-wrap, .ant-popover, .ant-select-dropdown, .ant-picker-dropdown, .ant-dropdown, .mce-window, .mce-inline-toolbar-grp, #wp-link-wrap';

/**
 * Whether the person is typing or choosing in a field.
 *
 * @param {Element} element Where the key was pressed.
 * @return {boolean} Whether it's a field.
 */
export const isField = ( element ) =>
	[ 'INPUT', 'TEXTAREA', 'SELECT' ].includes( element.tagName ) ||
	Boolean( element.isContentEditable );

const isPopupOpen = () =>
	Array.from( document.querySelectorAll( POPUPS ) ).some(
		( popup ) => popup.getClientRects().length > 0
	);

/**
 * Listen for keys while focus is in the screen, or nowhere in particular.
 *
 * Keys pressed in a popup, or elsewhere on the page, aren't the screen's.
 *
 * @param {Object}   root  Ref to the screen's element.
 * @param {Function} onKey Called with the event.
 */
export const useShortcuts = ( root, onKey ) => {
	const handler = useRef( onKey );

	useEffect( () => {
		handler.current = onKey;
	}, [ onKey ] );

	useEffect( () => {
		const onKeyDown = ( event ) => {
			const screen = root.current;
			const focused = screen?.ownerDocument.activeElement;

			if (
				! screen ||
				event.defaultPrevented ||
				event.isComposing ||
				( focused &&
					focused !== document.body &&
					! screen.contains( focused ) ) ||
				isPopupOpen()
			) {
				return;
			}

			handler.current( event );
		};

		document.addEventListener( 'keydown', onKeyDown );

		return () => document.removeEventListener( 'keydown', onKeyDown );
	}, [ root ] );
};
