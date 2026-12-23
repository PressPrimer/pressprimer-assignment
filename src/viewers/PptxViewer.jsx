/**
 * PPTX Viewer Component
 *
 * Renders PowerPoint presentations one slide at a time via PptxViewJS
 * (MIT, pinned) — a Canvas-based renderer with its own layout engine,
 * so text fitting, gradients, tables, and charts reproduce far more
 * faithfully than DOM/CSS mapping could. Rendering is still approximate
 * for exotic constructs; the original file is always downloadable, so
 * grading is never blocked by fidelity.
 *
 * Sizing contract: PptxViewJS derives its logical render size from the
 * canvas element's explicit style.width/style.height (falling back to
 * bounding rect, then intrinsic attributes — which yields a tiny 300×150
 * default if the canvas is hidden during load). This component therefore
 * always keeps the canvas in layout (the loading spinner overlays it)
 * and sets BOTH style dimensions from the slide's real aspect ratio
 * before every render. Zoom and container resizes re-render at the new
 * logical size, so slides stay crisp at any zoom level (the library
 * multiplies by devicePixelRatio internally).
 *
 * Navigation: previous/next buttons, a slide counter, zoom controls
 * matching the PDF viewer's conventions, and left/right arrow keys.
 *
 * Security note: slides are drawn to a canvas — no student-supplied
 * markup ever enters the DOM.
 *
 * @package
 * @since 2.2.0
 */

import { useState, useEffect, useRef, useCallback } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	LeftOutlined,
	RightOutlined,
	DownloadOutlined,
	ZoomInOutlined,
	ZoomOutOutlined,
} from '@ant-design/icons';
import { getLibrary } from './libraries';
import { Button, FileLink, Loading, Notice, Toolbar } from './ui';

/**
 * DrawingML namespace containing <a:t> text nodes.
 */
const DRAWINGML_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';

/**
 * Extract per-slide text (paragraph lines + speaker notes) from the
 * PPTX archive, client-side. Mirrors the server-side extraction the
 * AI pipeline uses: walk <a:p> paragraphs collecting <a:t> descendants
 * from ppt/slides/slideN.xml and ppt/notesSlides/notesSlideN.xml, in
 * slide-number order. Powers the Text view, which is exact where the
 * visual render is approximate.
 *
 * @param {ArrayBuffer} arrayBuffer The fetched PPTX file.
 * @return {Promise<Array<{lines: string[], notes: string[]}>>} Per-slide text.
 */
const extractSlideTexts = async ( arrayBuffer ) => {
	const JSZip = await getLibrary( 'zip' );
	const zip = await JSZip.loadAsync( arrayBuffer );
	const parser = new window.DOMParser();

	const parseEntry = async ( entry ) => {
		const xml = await entry.async( 'string' );
		const doc = parser.parseFromString( xml, 'application/xml' );
		const paragraphs = doc.getElementsByTagNameNS( DRAWINGML_NS, 'p' );
		const lines = [];

		for ( const paragraph of paragraphs ) {
			const nodes = paragraph.getElementsByTagNameNS( DRAWINGML_NS, 't' );
			const line = Array.from( nodes )
				.map( ( node ) => node.textContent )
				.join( '' )
				.trim();
			if ( line ) {
				lines.push( line );
			}
		}

		return lines;
	};

	const slideNumbers = [];
	zip.forEach( ( path ) => {
		const match = path.match( /^ppt\/slides\/slide(\d+)\.xml$/ );
		if ( match ) {
			slideNumbers.push( parseInt( match[ 1 ], 10 ) );
		}
	} );
	slideNumbers.sort( ( a, b ) => a - b );

	const slides = [];
	for ( const number of slideNumbers ) {
		const slideEntry = zip.file( `ppt/slides/slide${ number }.xml` );
		const notesEntry = zip.file(
			`ppt/notesSlides/notesSlide${ number }.xml`
		);

		slides.push( {
			lines: slideEntry ? await parseEntry( slideEntry ) : [],
			notes: notesEntry ? await parseEntry( notesEntry ) : [],
		} );
	}

	return slides;
};

/**
 * Zoom limits, matching the PDF viewer's conventions.
 */
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3.0;
const ZOOM_STEP = 0.2;

/**
 * How long charts can take to load, in milliseconds.
 */
const CHART_DELAY = 400;

/**
 * Default slide aspect ratio (16:9) when the deck's real size is
 * unavailable.
 */
const DEFAULT_RATIO = 9 / 16;

/**
 * Get the slide height/width ratio from a loaded viewer.
 *
 * getSlideDimensions() is not part of the public typings, so it is read
 * defensively — the library exposes it on the internal processor with
 * either EMU ({cx, cy}) or unit ({width, height}) shapes depending on
 * the code path.
 *
 * @param {Object} viewer Loaded PPTXViewer instance.
 * @return {number} height / width ratio.
 */
const getSlideRatio = ( viewer ) => {
	try {
		const dims = viewer?.processor?.getSlideDimensions?.();
		if ( dims ) {
			if ( dims.cx > 0 && dims.cy > 0 ) {
				return dims.cy / dims.cx;
			}
			if ( dims.width > 0 && dims.height > 0 ) {
				return dims.height / dims.width;
			}
		}
	} catch ( dimsError ) {
		// Fall through to the default ratio.
	}
	return DEFAULT_RATIO;
};

/**
 * PptxViewer component
 *
 * @param {Object}   props           Viewer props.
 * @param {Function} props.fetchFile Fetches the file.
 * @param {Function} props.fileUrl   Gets an address for a link to the file.
 * @return {JSX.Element} Rendered component.
 */
const PptxViewer = ( { fetchFile, fileUrl } ) => {
	const [ loading, setLoading ] = useState( true );
	const [ hasFailed, setHasFailed ] = useState( false );
	const [ ready, setReady ] = useState( false );
	const [ current, setCurrent ] = useState( 0 );
	const [ total, setTotal ] = useState( 0 );
	const [ zoom, setZoom ] = useState( 1 );
	const [ containerWidth, setContainerWidth ] = useState( 0 );
	const [ viewMode, setViewMode ] = useState( 'slides' );
	const [ textSlides, setTextSlides ] = useState( [] );
	const canvasRef = useRef( null );
	const viewerRef = useRef( null );
	const stageRef = useRef( null );
	const currentRef = useRef( 0 );
	const ratioRef = useRef( DEFAULT_RATIO );

	// Track container width from mount (the stage is always in layout).
	useEffect( () => {
		const measure = () => {
			if ( stageRef.current ) {
				setContainerWidth( stageRef.current.clientWidth );
			}
		};

		measure();
		window.addEventListener( 'resize', measure );

		return () => window.removeEventListener( 'resize', measure );
	}, [] );

	/**
	 * Size the canvas per the library's contract and render a slide.
	 *
	 * @param {number} index Slide index to show.
	 */
	const sizeAndRender = useCallback(
		async ( index ) => {
			const viewer = viewerRef.current;
			const canvas = canvasRef.current;
			const stage = stageRef.current;

			if ( ! viewer || ! canvas || ! stage ) {
				return;
			}

			const clamped = Math.max(
				0,
				Math.min( viewer.getSlideCount() - 1, index )
			);

			// Explicit style dimensions are the library's primary sizing
			// input; setting both prevents any fallback to the canvas's
			// intrinsic 300×150 default.
			const width = Math.max(
				120,
				( stage.clientWidth - 32 ) * zoom || 400
			);
			const height = width * ratioRef.current;
			canvas.style.width = `${ Math.round( width ) }px`;
			canvas.style.height = `${ Math.round( height ) }px`;

			try {
				await viewer.renderSlide( clamped, canvas, {
					quality: 'high',
				} );
				currentRef.current = clamped;
				setCurrent( clamped );
			} catch ( renderError ) {
				// A single slide failing to draw is non-fatal; the
				// counter and navigation stay usable.
			}
		},
		[ zoom ]
	);

	// Load the presentation.
	useEffect( () => {
		let cancelled = false;

		const loadPptx = async () => {
			try {
				const [ { PPTXViewer }, arrayBuffer ] = await Promise.all( [
					getLibrary( 'pptx' ),
					fetchFile().then( ( response ) => response.arrayBuffer() ),
				] );

				if ( cancelled ) {
					return;
				}

				const viewer = new PPTXViewer( {
					canvas: canvasRef.current,
					backgroundColor: '#ffffff',
					// It would draw the first slide, whichever one is open.
					autoChartRerenderDelayMs: 0,
				} );

				await viewer.loadFile( arrayBuffer );

				if ( cancelled ) {
					viewer.destroy();
					return;
				}

				viewerRef.current = viewer;
				ratioRef.current = getSlideRatio( viewer );
				currentRef.current = 0;
				setTotal( viewer.getSlideCount() );
				setCurrent( 0 );
				setZoom( 1 );
				setLoading( false );
				setReady( true );

				// Extract the Text-view content in the background; the
				// slides view never waits on it. Failure just leaves the
				// Text toggle showing an empty-slide message.
				extractSlideTexts( arrayBuffer )
					.then( ( slides ) => {
						if ( ! cancelled ) {
							setTextSlides( slides );
						}
					} )
					.catch( () => {} );
			} catch ( loadError ) {
				if ( ! cancelled ) {
					setHasFailed( true );
					setLoading( false );
				}
			}
		};

		loadPptx();

		return () => {
			cancelled = true;
			if ( viewerRef.current ) {
				viewerRef.current.destroy();
				viewerRef.current = null;
			}
			setReady( false );
		};
		// Once: the document panel makes a new viewer for another file.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	// (Re)render whenever the viewer becomes ready, the geometry inputs
	// change (zoom, container width), or the user returns from Text view.
	useEffect( () => {
		if ( ready && viewMode === 'slides' ) {
			sizeAndRender( currentRef.current );
		}
	}, [ ready, zoom, containerWidth, viewMode, sizeAndRender ] );

	// Draw once more shortly after, for charts that weren't ready the first time.
	const redrawRef = useRef( null );
	redrawRef.current = () => {
		if ( viewMode === 'slides' ) {
			sizeAndRender( currentRef.current );
		}
	};
	useEffect( () => {
		if ( ! ready ) {
			return undefined;
		}
		const timer = setTimeout( () => redrawRef.current(), CHART_DELAY );
		return () => clearTimeout( timer );
	}, [ ready ] );

	/**
	 * Navigate to a slide index — renders in slides mode, or just moves
	 * the counter in Text view (both views share position).
	 */
	const goTo = useCallback(
		( index ) => {
			if ( viewMode === 'text' ) {
				const clamped = Math.max( 0, Math.min( total - 1, index ) );
				currentRef.current = clamped;
				setCurrent( clamped );
				return;
			}
			sizeAndRender( index );
		},
		[ viewMode, total, sizeAndRender ]
	);

	const goPrev = useCallback( () => {
		goTo( currentRef.current - 1 );
	}, [ goTo ] );

	const goNext = useCallback( () => {
		goTo( currentRef.current + 1 );
	}, [ goTo ] );

	/**
	 * Arrow-key navigation on the focusable viewer wrapper.
	 *
	 * @param {Object} event Keyboard event.
	 */
	const handleKeyDown = ( event ) => {
		if ( event.key === 'ArrowLeft' ) {
			event.preventDefault();
			goPrev();
		} else if ( event.key === 'ArrowRight' ) {
			event.preventDefault();
			goNext();
		}
	};

	const getDownloadUrl = () => fileUrl( { purpose: 'download' } );

	// Download fallback: rendering failures never block grading.
	if ( hasFailed ) {
		return (
			<div className="ppa-viewer-fallback">
				<Notice
					isWarning
					title={ __(
						'This presentation could not be previewed.',
						'pressprimer-assignment'
					) }
					action={
						<Button
							icon={ <DownloadOutlined /> }
							getHref={ getDownloadUrl }
						>
							{ __( 'Download', 'pressprimer-assignment' ) }
						</Button>
					}
				>
					{ __(
						'The file may use features this viewer does not support. Download it to view in PowerPoint or another application.',
						'pressprimer-assignment'
					) }
				</Notice>
			</div>
		);
	}

	const isText = viewMode === 'text';
	const slide = textSlides[ current ];

	return (
		/*
		 * Arrow-key navigation is scoped to the focused viewer on purpose:
		 * a document-level listener would hijack arrow keys from the
		 * grading form's other inputs. The toolbar buttons provide the
		 * fully accessible alternative for the same actions.
		 */
		/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */
		<div
			className="ppa-pptx-viewer"
			role="region"
			aria-label={ __( 'Presentation viewer', 'pressprimer-assignment' ) }
			/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */
			tabIndex={ 0 }
			onKeyDown={ handleKeyDown }
		>
			<Toolbar
				info={
					total > 0 &&
					sprintf(
						/* translators: 1: current slide number, 2: total slides */
						__( 'Slide %1$d of %2$d', 'pressprimer-assignment' ),
						current + 1,
						total
					)
				}
			>
				<span className="ppa-viewer-switch">
					{ [
						[ 'slides', __( 'Slides', 'pressprimer-assignment' ) ],
						[ 'text', __( 'Text', 'pressprimer-assignment' ) ],
					].map( ( [ mode, label ] ) => (
						<button
							key={ mode }
							type="button"
							aria-pressed={ viewMode === mode }
							onClick={ () => setViewMode( mode ) }
							disabled={ loading }
						>
							{ label }
						</button>
					) ) }
				</span>
				<Button
					icon={ <LeftOutlined /> }
					title={ __( 'Previous slide', 'pressprimer-assignment' ) }
					onClick={ goPrev }
					disabled={ loading || current === 0 }
				/>
				<Button
					icon={ <RightOutlined /> }
					title={ __( 'Next slide', 'pressprimer-assignment' ) }
					onClick={ goNext }
					disabled={ loading || current >= total - 1 }
				/>
				{ /* Zoom applies to the slide canvas only. In Text view
				    the controls stay in place but disabled, so the
				    toolbar never reflows when switching views. */ }
				<Button
					icon={ <ZoomOutOutlined /> }
					title={ __( 'Zoom out', 'pressprimer-assignment' ) }
					onClick={ () =>
						setZoom( Math.max( zoom - ZOOM_STEP, MIN_ZOOM ) )
					}
					disabled={ loading || isText || zoom <= MIN_ZOOM }
				/>
				<Button
					onClick={ () => setZoom( 1 ) }
					disabled={ loading || isText }
				>
					{ Math.round( zoom * 100 ) }%
				</Button>
				<Button
					icon={ <ZoomInOutlined /> }
					title={ __( 'Zoom in', 'pressprimer-assignment' ) }
					onClick={ () =>
						setZoom( Math.min( zoom + ZOOM_STEP, MAX_ZOOM ) )
					}
					disabled={ loading || isText || zoom >= MAX_ZOOM }
				/>
				<Button
					icon={ <DownloadOutlined /> }
					title={ __(
						'Download the original file',
						'pressprimer-assignment'
					) }
					getHref={ getDownloadUrl }
				/>
			</Toolbar>

			{ /* Slide stage — the canvas stays in layout during loading so
			    the library never measures a hidden (collapsed) element;
			    the spinner overlays it instead. */ }
			<div
				ref={ stageRef }
				className="ppa-viewer-stage ppa-viewer-stage-slides"
			>
				{ loading && (
					<Loading
						label={ __(
							'Loading presentation…',
							'pressprimer-assignment'
						) }
					/>
				) }
				<canvas
					ref={ canvasRef }
					style={ {
						display: isText ? 'none' : 'inline-block',
						visibility: ready ? 'visible' : 'hidden',
					} }
				/>

				{ /* Text view — exact wording from the file itself, with
				    real list bullets and speaker notes. */ }
				{ isText && ! loading && (
					<div className="ppa-viewer-slide-text">
						{ slide?.lines.length > 0 ? (
							<ul>
								{ slide.lines.map( ( line, index ) => (
									<li key={ index }>{ line }</li>
								) ) }
							</ul>
						) : (
							<p>
								{ __(
									'This slide has no text content.',
									'pressprimer-assignment'
								) }
							</p>
						) }

						{ slide?.notes.length > 0 && (
							<div className="ppa-viewer-slide-notes">
								<strong>
									{ __(
										'Speaker notes',
										'pressprimer-assignment'
									) }
								</strong>
								<ul>
									{ slide.notes.map( ( line, index ) => (
										<li key={ index }>{ line }</li>
									) ) }
								</ul>
							</div>
						) }
					</div>
				) }
			</div>

			{ /* Fidelity caveat — always visible, with the escape hatches. */ }
			<div className="ppa-viewer-footnote">
				{ __(
					'Slide rendering is approximate — fonts, layout, and effects may differ from PowerPoint. Switch to Text view for exact wording, or',
					'pressprimer-assignment'
				) }{ ' ' }
				<FileLink getHref={ getDownloadUrl }>
					{ __(
						'download the original file',
						'pressprimer-assignment'
					) }
				</FileLink>
				.
			</div>
		</div>
	);
};

export default PptxViewer;
