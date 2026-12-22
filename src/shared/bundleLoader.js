/**
 * Loads a large script and its add-ons when a page first needs them
 *
 * PressPrimer_Assignment_Portable_Bundles prints the manifest this reads, and
 * puts the scripts' WordPress dependencies on the page.
 *
 * @package
 * @since 3.0.0
 */

import { setLocaleData } from '@wordpress/i18n';

/**
 * Apply a script's translations, as WordPress does for the scripts it prints.
 *
 * @param {Object|null} translations { domain, data }, or null for none.
 */
const applyTranslations = ( translations ) => {
	if ( translations ) {
		setLocaleData( translations.data, translations.domain );
	}
};

/**
 * Add a stylesheet, right after the dashboard's theme when there is one, so
 * that a site's own styling of the dashboard still comes last.
 *
 * @param {Object} style      Stylesheet.
 * @param {string} style.id   Element ID.
 * @param {string} style.href Address.
 * @return {Promise} Resolves when it has loaded, or failed to.
 */
const addStyle = ( { id, href } ) =>
	new Promise( ( resolve ) => {
		if ( document.getElementById( id ) ) {
			resolve();
			return;
		}

		const link = document.createElement( 'link' );
		link.id = id;
		link.rel = 'stylesheet';
		link.href = href;
		link.onload = resolve;
		link.onerror = resolve;

		const theme = document.getElementById( 'ppa-shell-theme-css' );
		if ( theme ) {
			theme.after( link );
		} else {
			document.head.append( link );
		}
	} );

/**
 * Add a script, unless WordPress printed it already.
 *
 * @param {Object} script        Script.
 * @param {string} script.handle WordPress handle.
 * @param {string} script.src    Address.
 * @return {Promise} Resolves when it has run.
 */
const addScript = ( { handle, src } ) =>
	new Promise( ( resolve, reject ) => {
		const id = `${ handle }-js`;

		if ( document.getElementById( id ) ) {
			resolve();
			return;
		}

		const script = document.createElement( 'script' );
		script.id = id;
		script.src = src;
		script.onload = resolve;
		script.onerror = () => {
			script.remove();
			reject( new Error( `Could not load ${ src }` ) );
		};
		document.body.append( script );
	} );

const addBundle = async ( bundle ) => {
	await Promise.all( bundle.styles.map( addStyle ) );
	applyTranslations( bundle.translations );
	await addScript( bundle );
};

/**
 * Create a bundle's load().
 *
 * @param {string} name Bundle name, which is also its key on window.PPA.
 * @return {Function} Returns a promise of window.PPA[ name ]. After a failure, calling it again tries again.
 */
export const createLoader = ( name ) => {
	const manifest = window.pressprimerAssignmentBundles[ name ];
	let loading = null;

	const loadAll = async () => {
		await addBundle( manifest );

		// One at a time, so an add-on can rely on one listed before it.
		for ( const extension of manifest.extensions ) {
			try {
				await addBundle( extension );
			} catch ( error ) {
				// The rest works without it.
			}
		}

		document.dispatchEvent( new CustomEvent( `ppa-${ name }-ready` ) );

		return window.PPA[ name ];
	};

	return () => {
		if ( ! loading ) {
			loading = loadAll().catch( ( error ) => {
				loading = null;
				throw error;
			} );
		}

		return loading;
	};
};
