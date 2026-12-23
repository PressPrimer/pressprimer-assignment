/**
 * Document Panel Component
 *
 * Tab container that renders the appropriate viewer for each
 * submission file based on its extension. Supports PDF, DOCX,
 * images, plain text, and text submissions.
 *
 * @package
 * @since 1.0.0
 */

import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Tabs, Button, Empty, Tag, Tooltip, message } from 'antd';
import {
	DownloadOutlined,
	FilePdfOutlined,
	FileWordOutlined,
	FileImageOutlined,
	FileTextOutlined,
	FilePptOutlined,
	EditOutlined,
	ReloadOutlined,
} from '@ant-design/icons';
import apiFetch from '@wordpress/api-fetch';
import PdfViewer, { setPdfWorker } from './PdfViewer';
import DocxViewer from './DocxViewer';
import PptxViewer from './PptxViewer';
import RtfViewer from './RtfViewer';
import OdtViewer from './OdtViewer';
import ImageViewer from './ImageViewer';
import TextViewer from './TextViewer';
import TextContentViewer from './TextContentViewer';
import { useGradingContext } from '../../../grading/GradingContext';
import {
	getLegacyTextViewer,
	getLegacyViewer,
} from '../../../grading/legacyAddons';
import { PanelBoundary } from '../PanelBoundary';
import { appendNonce, appendQueryParam } from '../../utils/nonce';

/**
 * Quality score labels and colors for the extraction quality badge.
 */
const QUALITY_CONFIG = {
	0: {
		label: __( 'Failed', 'pressprimer-assignment' ),
		color: 'red',
	},
	1: {
		label: __( 'Poor', 'pressprimer-assignment' ),
		color: 'orange',
	},
	2: {
		label: __( 'OK', 'pressprimer-assignment' ),
		color: 'gold',
	},
	3: {
		label: __( 'Good', 'pressprimer-assignment' ),
		color: 'green',
	},
};

/**
 * File extension to icon mapping.
 */
const FILE_ICONS = {
	pdf: <FilePdfOutlined />,
	docx: <FileWordOutlined />,
	pptx: <FilePptOutlined />,
	txt: <FileTextOutlined />,
	rtf: <FileWordOutlined />,
	odt: <FileWordOutlined />,
	jpg: <FileImageOutlined />,
	jpeg: <FileImageOutlined />,
	png: <FileImageOutlined />,
	gif: <FileImageOutlined />,
};

/**
 * DocumentPanel component
 *
 * The `canReExtract` prop defaults to false because the underlying
 * /re-extract endpoint is instructor-only AND overwriting the extracted
 * text after a submission is graded would silently replace the text the
 * grader actually read. Callers should set it true only on instructor
 * surfaces (admin SubmissionDetail, grading interface) and only when the
 * submission status is pre-grade (submitted / grading).
 *
 * @param {Object}           props               Component props.
 * @param {Array}            props.files         Array of file objects from REST API.
 * @param {string|null}      props.textContent   Text submission content (if any).
 * @param {number|null}      props.wordCount     Word count for text submissions.
 * @param {Function|null}    props.onFileUpdate  Callback when a file's extraction data is updated.
 * @param {boolean}          props.canReExtract  Whether to show the "Re-extract" button.
 * @param {JSX.Element|null} props.toolbarNotice Optional node rendered in the toolbar area below the
 *                                               file header. Used by instructor surfaces (e.g. the
 *                                               grading interface's annotation touchpoint);
 *                                               student-facing callers omit it.
 * @return {JSX.Element} Rendered component.
 */
const DocumentPanel = ( {
	files = [],
	textContent = null,
	wordCount = null,
	onFileUpdate = null,
	canReExtract = false,
	toolbarNotice = null,
} ) => {
	const { surface, restNonce, buildUrl } = useGradingContext();

	// While rendering, so it's there before any viewer's effects.
	useState( () => setPdfWorker( buildUrl ) );

	const [ reExtracting, setReExtracting ] = useState( null );

	// Build tab items: text content tab first (if present), then file tabs.
	const tabItems = [];

	if ( textContent ) {
		tabItems.push( {
			key: 'text-content',
			label: (
				<span>
					<EditOutlined style={ { marginRight: 4 } } />
					{ __( 'Text Submission', 'pressprimer-assignment' ) }
				</span>
			),
		} );
	}

	files.forEach( ( file ) => {
		const ext = file.file_extension?.toLowerCase() || '';
		tabItems.push( {
			key: String( file.id ),
			label: (
				<span>
					{ FILE_ICONS[ ext ] || <FileTextOutlined /> }
					<span style={ { marginLeft: 4 } }>
						{ file.original_filename }
					</span>
				</span>
			),
		} );
	} );

	// Default to first tab.
	const defaultKey = tabItems.length > 0 ? tabItems[ 0 ].key : null;
	const [ activeKey, setActiveKey ] = useState( defaultKey );

	/**
	 * Get the plugin's own viewer for a file.
	 *
	 * @param {Object} file File object.
	 * @return {JSX.Element} Viewer.
	 */
	const getOwnViewer = ( file ) => {
		const ext = file.file_extension?.toLowerCase() || '';

		if ( ext === 'pdf' ) {
			return <PdfViewer url={ file.download_url } />;
		}

		if ( ext === 'docx' ) {
			return <DocxViewer url={ file.download_url } />;
		}

		if ( ext === 'pptx' ) {
			return <PptxViewer url={ file.download_url } />;
		}

		if ( [ 'jpg', 'jpeg', 'png', 'gif' ].includes( ext ) ) {
			return (
				<ImageViewer
					url={ file.download_url }
					alt={ file.original_filename }
				/>
			);
		}

		if ( ext === 'rtf' ) {
			return <RtfViewer url={ file.download_url } />;
		}

		if ( ext === 'odt' ) {
			return <OdtViewer url={ file.download_url } />;
		}

		if ( ext === 'txt' ) {
			return <TextViewer url={ file.download_url } />;
		}

		// Unsupported file type - show download button.
		return (
			<div
				style={ {
					padding: 40,
					textAlign: 'center',
				} }
			>
				<p>
					{ __(
						'Preview not available for this file type.',
						'pressprimer-assignment'
					) }
				</p>
				<Button
					type="primary"
					icon={ <DownloadOutlined /> }
					href={ appendNonce(
						appendQueryParam( file.download_url, 'download=1' ),
						restNonce
					) }
					target="_blank"
					rel="noopener noreferrer"
				>
					{ __( 'Download File', 'pressprimer-assignment' ) }
				</Button>
			</div>
		);
	};

	/**
	 * Get the viewer for a file: an add-on's, or the plugin's own.
	 *
	 * Assignment School swaps in viewers that show annotations. If one
	 * crashes, the plugin's own viewer takes over.
	 *
	 * @param {Object} file File object.
	 * @return {JSX.Element} Viewer.
	 */
	const getViewer = ( file ) => {
		const Override = getLegacyViewer(
			surface,
			file.file_extension?.toLowerCase() || ''
		);
		const ownViewer = getOwnViewer( file );

		return Override ? (
			<PanelBoundary resetKey={ file.id } fallback={ ownViewer }>
				<Override file={ file } />
			</PanelBoundary>
		) : (
			ownViewer
		);
	};

	const TextOverride = getLegacyTextViewer( surface );
	const ownTextViewer = (
		<TextContentViewer content={ textContent } wordCount={ wordCount } />
	);

	// Get current file object for the download button.
	const currentFile =
		activeKey && activeKey !== 'text-content'
			? files.find( ( f ) => String( f.id ) === activeKey )
			: null;

	// No files and no text content.
	if ( tabItems.length === 0 ) {
		return (
			<div className="ppa-document-panel">
				<Empty
					description={ __(
						'No files submitted',
						'pressprimer-assignment'
					) }
					image={ Empty.PRESENTED_IMAGE_SIMPLE }
				/>
			</div>
		);
	}

	return (
		<div className="ppa-document-panel">
			{ /* File tabs (only show if more than one item) */ }
			{ tabItems.length > 1 && (
				<Tabs
					activeKey={ activeKey }
					onChange={ setActiveKey }
					items={ tabItems }
					size="small"
					style={ { marginBottom: 0 } }
					tabBarStyle={ { paddingLeft: 12, paddingRight: 12 } }
				/>
			) }

			{ /* File header with download, quality badge, and re-extract */ }
			{ currentFile && (
				<div
					className="ppa-document-header"
					style={ {
						display: 'flex',
						justifyContent: 'space-between',
						alignItems: 'center',
						padding: '8px 12px',
						borderBottom: '1px solid #f0f0f0',
						background: '#fafafa',
						flexWrap: 'wrap',
						gap: 8,
					} }
				>
					<span
						style={ {
							fontWeight: 500,
							fontSize: 13,
							display: 'flex',
							alignItems: 'center',
							gap: 8,
							flexWrap: 'wrap',
							minWidth: 0,
						} }
					>
						<span
							style={ {
								overflow: 'hidden',
								textOverflow: 'ellipsis',
								whiteSpace: 'nowrap',
								maxWidth: '100%',
							} }
						>
							{ currentFile.original_filename }
						</span>
						<span
							style={ {
								color: '#999',
								fontWeight: 400,
							} }
						>
							{ currentFile.formatted_size || '' }
						</span>
						{ /* Extraction quality badge */ }
						{ currentFile.extraction_quality !== null &&
							currentFile.extraction_quality !== undefined && (
								<Tooltip
									title={
										( currentFile.extraction_method
											? currentFile.extraction_method
											: '' ) +
										( currentFile.extraction_error
											? ' — ' +
											  currentFile.extraction_error
											: '' )
									}
								>
									<Tag
										color={
											QUALITY_CONFIG[
												currentFile.extraction_quality
											]?.color || 'default'
										}
										style={ {
											fontSize: 11,
											lineHeight: '18px',
											marginLeft: 0,
										} }
									>
										{ __(
											'Text:',
											'pressprimer-assignment'
										) }{ ' ' }
										{ QUALITY_CONFIG[
											currentFile.extraction_quality
										]?.label ||
											__(
												'Unknown',
												'pressprimer-assignment'
											) }
									</Tag>
								</Tooltip>
							) }
						{ currentFile.extraction_quality === null && (
							<Tag
								color="default"
								style={ {
									fontSize: 11,
									lineHeight: '18px',
									marginLeft: 0,
								} }
							>
								{ __(
									'Text: Unknown',
									'pressprimer-assignment'
								) }
							</Tag>
						) }
					</span>
					<span
						style={ {
							display: 'flex',
							gap: 8,
							alignItems: 'center',
						} }
					>
						{ canReExtract && (
							<Button
								icon={ <ReloadOutlined /> }
								size="small"
								loading={ reExtracting === currentFile.id }
								onClick={ async () => {
									setReExtracting( currentFile.id );
									try {
										const result = await apiFetch( {
											path: `/ppa/v1/files/${ currentFile.id }/re-extract`,
											method: 'POST',
										} );
										message.success(
											__(
												'Text re-extracted.',
												'pressprimer-assignment'
											)
										);
										if ( onFileUpdate ) {
											onFileUpdate(
												currentFile.id,
												result
											);
										}
									} catch ( error ) {
										message.error(
											error.message ||
												__(
													'Re-extraction failed.',
													'pressprimer-assignment'
												)
										);
									} finally {
										setReExtracting( null );
									}
								} }
							>
								{ __( 'Re-extract', 'pressprimer-assignment' ) }
							</Button>
						) }
						<Button
							icon={ <DownloadOutlined /> }
							href={ appendNonce(
								appendQueryParam(
									currentFile.download_url,
									'download=1'
								),
								restNonce
							) }
							target="_blank"
							rel="noopener noreferrer"
							size="small"
						>
							{ __( 'Download', 'pressprimer-assignment' ) }
						</Button>
					</span>
				</div>
			) }

			{ /* Toolbar notice slot (instructor surfaces only) */ }
			{ toolbarNotice && (
				<div
					style={ {
						padding: '6px 12px',
						borderBottom: '1px solid #f0f0f0',
					} }
				>
					{ toolbarNotice }
				</div>
			) }

			{ /* Document viewer area */ }
			<div
				className="ppa-document-viewer"
				style={ {
					minHeight: 400,
					background: '#fff',
					overflow: 'auto',
				} }
			>
				{ activeKey === 'text-content' &&
					( TextOverride ? (
						<PanelBoundary fallback={ ownTextViewer }>
							<TextOverride
								content={ textContent }
								wordCount={ wordCount }
							/>
						</PanelBoundary>
					) : (
						ownTextViewer
					) ) }
				{ activeKey !== 'text-content' &&
					currentFile &&
					getViewer( currentFile ) }
			</div>
		</div>
	);
};

export default DocumentPanel;
