/**
 * Document Panel Component
 *
 * Tabs with a submission's text and files, and the viewer for the chosen one.
 *
 * @package
 * @since 1.0.0
 */

import { useId, useEffect, useMemo, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	DownloadOutlined,
	EditOutlined,
	FileImageOutlined,
	FilePdfOutlined,
	FilePptOutlined,
	FileTextOutlined,
	FileWordOutlined,
	InboxOutlined,
	ReloadOutlined,
} from '@ant-design/icons';
import { ErrorBoundary } from '../shared/components/ErrorBoundary';
import DocxViewer from './DocxViewer';
import ImageViewer from './ImageViewer';
import { getLegacyViewer } from './legacyViewers';
import { getLibrary } from './libraries';
import OdtViewer from './OdtViewer';
import PdfViewer from './PdfViewer';
import PptxViewer from './PptxViewer';
import { useRegisteredViewer } from './registry';
import RtfViewer from './RtfViewer';
import TextContentViewer from './TextContentViewer';
import TextViewer from './TextViewer';
import { Button, Loading, Tabs, Toolbar } from './ui';
import './viewers.css';

/**
 * Quality of the text that was taken from a file.
 */
const QUALITY_LABELS = [
	__( 'Failed', 'pressprimer-assignment' ),
	__( 'Poor', 'pressprimer-assignment' ),
	__( 'OK', 'pressprimer-assignment' ),
	__( 'Good', 'pressprimer-assignment' ),
];

/**
 * What to show when there's no viewer for a type of file.
 *
 * @param {Object}   props         Viewer props.
 * @param {Function} props.fileUrl Gets an address for a link to the file.
 */
const NoPreview = ( { fileUrl } ) => (
	<div className="ppa-viewer-fallback">
		<p>
			{ __(
				'Preview not available for this file type.',
				'pressprimer-assignment'
			) }
		</p>
		<Button
			isPrimary
			icon={ <DownloadOutlined /> }
			getHref={ () => fileUrl( { purpose: 'download' } ) }
		>
			{ __( 'Download File', 'pressprimer-assignment' ) }
		</Button>
	</div>
);

/**
 * The plugin's own viewers and icons, by file extension. 'text' is what the
 * learner wrote in the editor.
 */
const VIEWERS = {
	text: [ TextContentViewer, EditOutlined ],
	pdf: [ PdfViewer, FilePdfOutlined ],
	docx: [ DocxViewer, FileWordOutlined ],
	pptx: [ PptxViewer, FilePptOutlined ],
	txt: [ TextViewer, FileTextOutlined ],
	rtf: [ RtfViewer, FileWordOutlined ],
	odt: [ OdtViewer, FileWordOutlined ],
	jpg: [ ImageViewer, FileImageOutlined ],
	jpeg: [ ImageViewer, FileImageOutlined ],
	png: [ ImageViewer, FileImageOutlined ],
	gif: [ ImageViewer, FileImageOutlined ],
};

const getType = ( file ) => file.file_extension?.toLowerCase() || '';

const getOwn = ( type ) =>
	Object.hasOwn( VIEWERS, type )
		? VIEWERS[ type ]
		: [ NoPreview, FileTextOutlined ];

/**
 * An add-on's 2.x viewer, once the library it expects is there
 *
 * @param {Object}      props           Component props.
 * @param {string}      [props.library] Library name.
 * @param {JSX.Element} props.fallback  What to show without the library.
 * @param {JSX.Element} props.children  The viewer.
 */
const LegacyViewer = ( { library, fallback, children } ) => {
	const [ status, setStatus ] = useState( library ? 'loading' : 'ready' );

	useEffect( () => {
		if ( library ) {
			getLibrary( library ).then(
				() => setStatus( 'ready' ),
				() => setStatus( 'failed' )
			);
		}
	}, [ library ] );

	if ( 'loading' === status ) {
		return (
			<Loading
				label={ __( 'Loading document…', 'pressprimer-assignment' ) }
			/>
		);
	}

	return 'ready' === status ? children : fallback;
};

/**
 * The viewer for a file or text: an add-on's, or the plugin's own
 *
 * An add-on's viewer that crashes gives way to the plugin's own.
 *
 * @param {Object}      props       Component props. For another file, make a new one.
 * @param {string}      props.type  File extension, or 'text'.
 * @param {Object|null} props.file  File, or null for text.
 * @param {Object}      props.text  { content, wordCount }, for text.
 * @param {Object}      props.host  What the screen gives every viewer.
 * @param {Object}      props.files The host's { fetchFile, fileUrl }.
 */
const Viewer = ( { type, file, text, host, files } ) => {
	// These stay the same objects, so an add-on can rely on them.
	const [ { props, Fallback } ] = useState( () => {
		const ownProps = file
			? {
					file,
					fetchFile: () => files.fetchFile( file ),
					fileUrl: ( options ) => files.fileUrl( file, options ),
			  }
			: text;
		const OwnViewer = getOwn( type )[ 0 ];

		return {
			props: ownProps,
			Fallback: () => <OwnViewer { ...ownProps } />,
		};
	} );
	const def = useRegisteredViewer( type, host.context, host.surface );

	if ( def ) {
		return (
			<ErrorBoundary key={ def.uid } fallback={ <Fallback /> }>
				<def.Component { ...host } { ...props } Fallback={ Fallback } />
			</ErrorBoundary>
		);
	}

	const legacy = getLegacyViewer( host.surface, type );

	if ( legacy ) {
		return (
			<ErrorBoundary fallback={ <Fallback /> }>
				<LegacyViewer
					library={ legacy.library }
					fallback={ <Fallback /> }
				>
					<legacy.Component { ...( file ? { file } : text ) } />
				</LegacyViewer>
			</ErrorBoundary>
		);
	}

	return <Fallback />;
};

/**
 * What is known about the text that was taken from a file.
 *
 * @param {Object} props      Component props.
 * @param {Object} props.file File.
 */
const QualityBadge = ( { file } ) => {
	const quality = file.extraction_quality;

	if ( undefined === quality ) {
		return null;
	}

	return (
		<span
			className={ `ppa-viewer-badge ppa-viewer-badge-${ quality }` }
			title={ [ file.extraction_method, file.extraction_error ]
				.filter( Boolean )
				.join( ' — ' ) }
		>
			{ __( 'Text:', 'pressprimer-assignment' ) }{ ' ' }
			{ QUALITY_LABELS[ quality ] ||
				__( 'Unknown', 'pressprimer-assignment' ) }
		</span>
	);
};

const NO_SERVICES = { get: () => null, provide: () => () => {} };
const getBody = () => document.body;

/**
 * DocumentPanel component
 *
 * @param {Object}        props                     Component props.
 * @param {Array}         props.files               Files, as the REST API gives them.
 * @param {string|null}   props.textContent         Text submission's HTML, if any.
 * @param {number|null}   props.wordCount           Its word count.
 * @param {string}        props.context             'grading', 'detail' or 'learner'.
 * @param {string}        props.surface             'admin', 'dashboard', or 'page' for the learner's assignment page.
 * @param {number}        props.submissionId        Submission ID.
 * @param {Function}      props.fetchFile           Fetches a file. Returns a promise of the response.
 * @param {Function}      props.fileUrl             Gets a file and { purpose, disposition }. Returns an address for a link. See ../grading/fileAccess.js.
 * @param {boolean}       [props.readOnly]          Whether viewers must not offer changes. Default true.
 * @param {Object}        [props.data]              The screen's data, for add-ons' viewers.
 * @param {Object}        [props.services]          What add-ons' panels offer each other.
 * @param {Function}      [props.getPopupContainer] Returns the element popups belong in.
 * @param {Object}        [props.theme]             Ant Design's theme, for add-ons' viewers.
 * @param {Function|null} [props.onReExtract]       Takes text from a file again. Returns a promise. Without it there's no button.
 * @param {*}             [props.toolbarNotice]     What goes above the document.
 * @return {JSX.Element} Rendered component.
 */
const DocumentPanel = ( {
	files = [],
	textContent = null,
	wordCount = null,
	context,
	surface,
	submissionId,
	fetchFile,
	fileUrl,
	readOnly = true,
	data = null,
	services = NO_SERVICES,
	getPopupContainer = getBody,
	theme,
	onReExtract = null,
	toolbarNotice = null,
} ) => {
	const panelId = useId();
	const items = [
		...( textContent
			? [
					{
						key: 'text',
						type: 'text',
						file: null,
						name: __( 'Text Submission', 'pressprimer-assignment' ),
					},
			  ]
			: [] ),
		...files.map( ( file ) => ( {
			key: String( file.id ),
			type: getType( file ),
			file,
			name: file.original_filename,
		} ) ),
	];
	const [ activeKey, setActiveKey ] = useState( items[ 0 ]?.key );
	const [ reExtracting, setReExtracting ] = useState( null );
	const host = useMemo(
		() => ( {
			submissionId,
			context,
			surface,
			readOnly,
			data,
			services,
			getPopupContainer,
			theme,
		} ),
		[
			submissionId,
			context,
			surface,
			readOnly,
			data,
			services,
			getPopupContainer,
			theme,
		]
	);
	const active = items.find( ( { key } ) => key === activeKey );

	if ( ! active ) {
		return (
			<div className="ppa-document-panel">
				<div className="ppa-viewer-empty">
					<InboxOutlined />
					{ __( 'No files submitted', 'pressprimer-assignment' ) }
				</div>
			</div>
		);
	}

	const { file } = active;
	const hasTabs = items.length > 1;

	return (
		<div className="ppa-document-panel">
			{ hasTabs && (
				<Tabs
					label={ __( 'Submitted work', 'pressprimer-assignment' ) }
					panelId={ panelId }
					active={ activeKey }
					onChange={ setActiveKey }
					tabs={ items.map( ( { key, type, name } ) => {
						const [ , Icon ] = getOwn( type );
						return {
							key,
							label: (
								<>
									<Icon /> { name }
								</>
							),
						};
					} ) }
				/>
			) }

			<div
				id={ panelId }
				{ ...( hasTabs && {
					role: 'tabpanel',
					'aria-labelledby': `${ panelId }-${ activeKey }`,
				} ) }
			>
				{ file && (
					<div className="ppa-document-header">
						<Toolbar
							info={
								<>
									<strong>{ file.original_filename }</strong>
									{ file.formatted_size }
									<QualityBadge file={ file } />
								</>
							}
						>
							{ onReExtract && (
								<Button
									icon={ <ReloadOutlined /> }
									isLoading={ reExtracting === file.id }
									onClick={ async () => {
										setReExtracting( file.id );
										await onReExtract( file );
										setReExtracting( null );
									} }
								>
									{ __(
										'Re-extract',
										'pressprimer-assignment'
									) }
								</Button>
							) }
							<Button
								icon={ <DownloadOutlined /> }
								getHref={ () =>
									fileUrl( file, {
										purpose: 'download',
									} )
								}
								target="_blank"
								rel="noopener noreferrer"
							>
								{ __( 'Download', 'pressprimer-assignment' ) }
							</Button>
						</Toolbar>
					</div>
				) }

				{ toolbarNotice && (
					<div className="ppa-document-notice">{ toolbarNotice }</div>
				) }

				<div className="ppa-document-viewer">
					<Viewer
						key={ activeKey }
						type={ active.type }
						file={ file }
						text={ { content: textContent, wordCount } }
						host={ host }
						files={ { fetchFile, fileUrl } }
					/>
				</div>
			</div>
		</div>
	);
};

export default DocumentPanel;
