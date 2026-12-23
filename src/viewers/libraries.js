/**
 * The large libraries that draw documents
 *
 * Each one loads when a file first needs it. Keep these files free of the
 * plugin's own code: translations only cover the scripts WordPress knows.
 *
 * @package
 * @since 3.0.0
 */

import { sanitizeHtml, sanitizeNodes } from './sanitizeHtml';

// Where webpack finds the files. ppa-registries carries the address, because a
// script's own can be wrong when a site combines or moves scripts.
// eslint-disable-next-line camelcase, no-undef
__webpack_public_path__ = window.PPA.viewers.buildUrl;

/*
 * Assignment School 2.x takes the libraries from window, and shows what they
 * make of a learner's document as it is. So its copies clean their output.
 */

const publishMammoth = ( mammoth ) => {
	window.PPAMammoth = {
		...mammoth,
		convertToHtml: async ( ...args ) => {
			const result = await mammoth.convertToHtml( ...args );
			return { ...result, value: sanitizeHtml( result.value ) };
		},
	};
};

const publishRtf = ( RTFJS ) => {
	window.PPARTFJS = {
		...RTFJS,
		Document: class extends RTFJS.Document {
			async render() {
				return sanitizeNodes( await super.render() );
			}
		},
	};
};

const LOADERS = {
	async pdfjs() {
		const pdfjs = await import(
			/* webpackChunkName: "viewer-pdf" */ 'pdfjs-dist'
		);
		pdfjs.GlobalWorkerOptions.workerSrc =
			window.PPA.viewers.buildUrl + 'pdf.worker.min.js';
		window.pdfjsLib = pdfjs;
		return pdfjs;
	},
	async mammoth() {
		const { default: mammoth } = await import(
			/* webpackChunkName: "viewer-docx" */ 'mammoth'
		);
		publishMammoth( mammoth );
		return mammoth;
	},
	async rtf() {
		const { RTFJS } = await import(
			/* webpackChunkName: "viewer-rtf" */ 'rtf.js'
		);
		RTFJS.loggingEnabled( false );
		publishRtf( RTFJS );
		return RTFJS;
	},
	async zip() {
		const { default: JSZip } = await import(
			/* webpackChunkName: "viewer-zip" */ 'jszip'
		);
		return JSZip;
	},
	pptx: () => import( /* webpackChunkName: "viewer-pptx" */ 'pptxviewjs' ),
};

const loading = {};

/**
 * Get a library, loading it on first use.
 *
 * What a library makes of a learner's document isn't safe to show. Put it
 * through sanitizeHtml() first.
 *
 * @param {string} name 'pdfjs', 'mammoth', 'rtf', 'pptx' or 'zip'.
 * @return {Promise<Object>} The library. After a failure, calling it again tries again.
 */
export const getLibrary = async ( name ) => {
	if ( ! Object.hasOwn( LOADERS, name ) ) {
		throw new TypeError( `Unknown library: ${ name }` );
	}

	if ( ! loading[ name ] ) {
		loading[ name ] = LOADERS[ name ]().catch( ( error ) => {
			delete loading[ name ];
			throw error;
		} );
	}

	return loading[ name ];
};
