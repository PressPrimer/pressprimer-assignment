/**
 * Ant Design settings that match the dashboard
 *
 * The dashboard doesn't use Ant Design itself; the screens that do bundle
 * their own copy.
 *
 * @package
 * @since 3.0.0
 */

import type { ShellTheme } from './types';

/**
 * Get the element popups belong in, so the dashboard's styles reach them.
 *
 * @param el Any element in the dashboard. Optional.
 * @return The dashboard, or the page's body when there isn't one.
 */
export function getPopupContainer( el?: Element | null ): HTMLElement {
	return (
		el?.closest< HTMLElement >( '.ppa-shell' ) ??
		document.getElementById( 'ppa-shell' ) ??
		document.body
	);
}

/**
 * Get the styles for a rich text editor's writing area, which is a page of its
 * own that the dashboard's styles don't reach.
 *
 * @param el The editor's element.
 * @return CSS for TinyMCE's content_style, or undefined outside the dashboard.
 */
export function getContentStyle( el: Element ): string | undefined {
	const shell = el.closest( '.ppa-shell' );

	if ( ! shell ) {
		return undefined;
	}

	const styles = window.getComputedStyle( shell );
	const get = ( name: string ) =>
		styles.getPropertyValue( `--ppa-${ name }` );

	return (
		`body { margin: 8px; font: 14px/1.6 ${ styles.fontFamily };` +
		` color: ${ get( 'text' ) }; background: ${ get( 'background' ) }; }` +
		` a { color: ${ get( 'primary' ) }; }`
	);
}

/**
 * Get Ant Design's theme from the dashboard's CSS variables.
 *
 * @param el Any element in the dashboard. Optional.
 * @return Value for ConfigProvider's theme.
 */
export function getTheme( el?: Element | null ): ShellTheme {
	const styles = window.getComputedStyle( getPopupContainer( el ) );
	const get = ( name: string, fallback: string ) =>
		styles.getPropertyValue( `--ppa-${ name }` ).trim() || fallback;

	const primary = get( 'primary', '#0073aa' );
	const primaryHover = get( 'primary-hover', '#005a87' );
	const radius = parseFloat( get( 'radius-md', '6px' ) );

	return {
		token: {
			colorPrimary: primary,
			colorPrimaryHover: primaryHover,
			colorLink: primary,
			colorLinkHover: primaryHover,
			colorLinkActive: primaryHover,
			colorSuccess: get( 'success', '#00a32a' ),
			colorError: get( 'error', '#d63638' ),
			colorWarning: get( 'warning', '#dba617' ),
			colorText: get( 'text', '#1d2327' ),
			colorBgContainer: get( 'background', '#ffffff' ),
			colorBorder: get( 'border', '#c3c4c7' ),
			borderRadius: Number.isNaN( radius ) ? 6 : radius,
			fontFamily: get( 'font-sans', 'inherit' ),
		},
	};
}
