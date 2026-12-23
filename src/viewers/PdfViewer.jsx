/**
 * PDF Viewer Component
 *
 * Renders PDF documents using PDF.js. Fetches the PDF from the
 * server via the download URL and renders each page onto canvas
 * elements for scrollable viewing.
 *
 * @package
 * @since 1.0.0
 */

import { useState, useEffect, useRef, useCallback } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	ZoomInOutlined,
	ZoomOutOutlined,
	FullscreenOutlined,
} from '@ant-design/icons';
import { getLibrary } from './libraries';
import LoadError from './LoadError';
import { Button, Loading, Toolbar } from './ui';

/**
 * Default scale and zoom limits.
 */
const DEFAULT_SCALE = 1.2;
const MIN_SCALE = 0.5;
const MAX_SCALE = 3.0;
const ZOOM_STEP = 0.2;

/**
 * PdfViewer component
 *
 * @param {Object}   props           Viewer props.
 * @param {Function} props.fetchFile Fetches the file.
 * @param {Function} props.fileUrl   Gets an address for a link to the file.
 * @return {JSX.Element} Rendered component.
 */
const PdfViewer = ( { fetchFile, fileUrl } ) => {
	const [ loading, setLoading ] = useState( true );
	const [ error, setError ] = useState( null );
	const [ numPages, setNumPages ] = useState( 0 );
	const [ scale, setScale ] = useState( DEFAULT_SCALE );
	const containerRef = useRef( null );
	const pdfDocRef = useRef( null );
	const renderTasksRef = useRef( [] );
	const runRef = useRef( 0 );

	/**
	 * Render all pages of the PDF at the current scale. A new run takes over
	 * from one that hasn't finished.
	 */
	const renderPages = useCallback( async ( pdfDoc, currentScale ) => {
		const container = containerRef.current;
		if ( ! container || ! pdfDoc ) {
			return;
		}

		const run = ++runRef.current;

		// Cancel any existing render tasks.
		renderTasksRef.current.forEach( ( task ) => {
			if ( task && typeof task.cancel === 'function' ) {
				task.cancel();
			}
		} );
		renderTasksRef.current = [];

		// Clear existing canvases.
		container.innerHTML = '';

		const totalPages = pdfDoc.numPages;

		for ( let pageNum = 1; pageNum <= totalPages; pageNum++ ) {
			try {
				const page = await pdfDoc.getPage( pageNum );

				if ( run !== runRef.current ) {
					return;
				}

				const viewport = page.getViewport( {
					scale: currentScale,
				} );

				// Create canvas for this page.
				const canvas = document.createElement( 'canvas' );
				const context = canvas.getContext( '2d' );
				canvas.height = viewport.height;
				canvas.width = viewport.width;

				container.appendChild( canvas );

				const renderTask = page.render( {
					canvasContext: context,
					viewport,
				} );

				renderTasksRef.current.push( renderTask );
				await renderTask.promise;
			} catch ( renderError ) {
				// Render errors are non-fatal: the page simply will not
				// display. Cancelled render tasks during navigation are
				// expected and intentionally swallowed.
			}

			if ( run !== runRef.current ) {
				return;
			}
		}
	}, [] );

	/**
	 * Load the PDF document.
	 */
	useEffect( () => {
		let cancelled = false;

		const loadPdf = async () => {
			try {
				const [ pdfjsLib, arrayBuffer ] = await Promise.all( [
					getLibrary( 'pdfjs' ),
					fetchFile().then( ( response ) => response.arrayBuffer() ),
				] );

				if ( cancelled ) {
					return;
				}

				const loadingTask = pdfjsLib.getDocument( {
					data: arrayBuffer,
				} );
				const pdfDoc = await loadingTask.promise;

				if ( cancelled ) {
					pdfDoc.destroy();
					return;
				}

				pdfDocRef.current = pdfDoc;
				setNumPages( pdfDoc.numPages );

				// Fit the initial render to the container width when
				// DEFAULT_SCALE × page width would overflow. Wider
				// surfaces (admin grading column) keep 1.2×; narrower
				// ones (frontend student column, mobile) scale down so
				// the first impression fits without horizontal scroll.
				let initialScale = DEFAULT_SCALE;
				try {
					const firstPage = await pdfDoc.getPage( 1 );
					const naturalViewport = firstPage.getViewport( {
						scale: 1,
					} );
					const containerWidth = containerRef.current
						? Math.max( 0, containerRef.current.clientWidth - 32 )
						: 0;
					if ( containerWidth > 0 && naturalViewport.width > 0 ) {
						const fitScale = containerWidth / naturalViewport.width;
						initialScale = Math.min( DEFAULT_SCALE, fitScale );
					}
				} catch ( fitError ) {
					// Fall back to the comfortable default if the fit
					// math fails for any reason — better to slightly
					// overflow than to error out.
				}
				if ( initialScale !== scale ) {
					setScale( initialScale );
				}
				// Then the effect below renders the pages.
				setLoading( false );
			} catch ( loadError ) {
				if ( ! cancelled ) {
					setError( loadError );
					setLoading( false );
				}
			}
		};

		loadPdf();

		return () => {
			cancelled = true;
			// eslint-disable-next-line react-hooks/exhaustive-deps -- A counter, not an element.
			runRef.current++;
			// Cancel pending render tasks.
			renderTasksRef.current.forEach( ( task ) => {
				if ( task && typeof task.cancel === 'function' ) {
					task.cancel();
				}
			} );
			// Destroy the PDF document.
			if ( pdfDocRef.current ) {
				pdfDocRef.current.destroy();
				pdfDocRef.current = null;
			}
		};
		// Once: the document panel makes a new viewer for another file.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	/**
	 * Render when the PDF is there, and again when the scale changes.
	 */
	useEffect( () => {
		if ( pdfDocRef.current && ! loading ) {
			renderPages( pdfDocRef.current, scale );
		}
	}, [ scale, loading, renderPages ] );

	const handleZoomIn = () => {
		setScale( ( prev ) => Math.min( prev + ZOOM_STEP, MAX_SCALE ) );
	};

	const handleZoomOut = () => {
		setScale( ( prev ) => Math.max( prev - ZOOM_STEP, MIN_SCALE ) );
	};

	const handleResetZoom = () => {
		setScale( DEFAULT_SCALE );
	};

	if ( error ) {
		return (
			<LoadError
				title={ __(
					'Could not preview document',
					'pressprimer-assignment'
				) }
				error={ error }
				fileUrl={ fileUrl }
			/>
		);
	}

	return (
		<div className="ppa-pdf-viewer">
			<Toolbar
				info={
					numPages > 0 &&
					sprintf(
						/* translators: %d: number of pages */
						_n(
							'%d page',
							'%d pages',
							numPages,
							'pressprimer-assignment'
						),
						numPages
					)
				}
			>
				<Button
					icon={ <ZoomOutOutlined /> }
					title={ __( 'Zoom out', 'pressprimer-assignment' ) }
					onClick={ handleZoomOut }
					disabled={ scale <= MIN_SCALE }
				/>
				<Button onClick={ handleResetZoom }>
					{ Math.round( scale * 100 ) }%
				</Button>
				<Button
					icon={ <ZoomInOutlined /> }
					title={ __( 'Zoom in', 'pressprimer-assignment' ) }
					onClick={ handleZoomIn }
					disabled={ scale >= MAX_SCALE }
				/>
				<Button
					icon={ <FullscreenOutlined /> }
					title={ __( 'Open in new tab', 'pressprimer-assignment' ) }
					onClick={ () =>
						window.open(
							fileUrl( {
								purpose: 'download',
								disposition: 'inline',
							} )
						)
					}
				/>
			</Toolbar>
			<div className="ppa-viewer-stage">
				{ loading && (
					<Loading
						label={ __( 'Loading PDF…', 'pressprimer-assignment' ) }
					/>
				) }
				<div className="ppa-viewer-pages" ref={ containerRef } />
			</div>
		</div>
	);
};

export default PdfViewer;
