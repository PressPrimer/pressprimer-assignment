/**
 * Image Viewer Component
 *
 * Displays image files (JPG, PNG, GIF) with zoom controls.
 * Fetches the image via the download URL as a blob and
 * creates an object URL for rendering.
 *
 * @package
 * @since 1.0.0
 */

import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	FullscreenOutlined,
	ZoomInOutlined,
	ZoomOutOutlined,
} from '@ant-design/icons';
import LoadError from './LoadError';
import { Button, Loading, Toolbar } from './ui';
import { useFileContent } from './useFileContent';

/**
 * Zoom limits and step.
 */
const DEFAULT_SCALE = 1.0;
const MIN_SCALE = 0.25;
const MAX_SCALE = 4.0;
const ZOOM_STEP = 0.25;

const convert = ( response ) => response.blob();

/**
 * ImageViewer component
 *
 * @param {Object}   props           Viewer props.
 * @param {Object}   props.file      File.
 * @param {Function} props.fetchFile Fetches the file.
 * @param {Function} props.fileUrl   Gets an address for a link to the file.
 * @return {JSX.Element} Rendered component.
 */
const ImageViewer = ( { file, fetchFile, fileUrl } ) => {
	const { content, error } = useFileContent( fetchFile, convert );
	const [ objectUrl, setObjectUrl ] = useState( null );
	const [ size, setSize ] = useState( null );
	const [ showError, setShowError ] = useState( null );
	const [ scale, setScale ] = useState( DEFAULT_SCALE );

	useEffect( () => {
		if ( ! content ) {
			return undefined;
		}

		const url = URL.createObjectURL( content );
		setObjectUrl( url );

		return () => URL.revokeObjectURL( url );
	}, [ content ] );

	if ( error || showError ) {
		return (
			<LoadError
				title={ __(
					'Could not preview file',
					'pressprimer-assignment'
				) }
				error={ error || showError }
				fileUrl={ fileUrl }
			/>
		);
	}

	return (
		<div className="ppa-image-viewer">
			<Toolbar info={ size && `${ size.width } × ${ size.height }` }>
				<Button
					icon={ <ZoomOutOutlined /> }
					title={ __( 'Zoom out', 'pressprimer-assignment' ) }
					onClick={ () => setScale( scale - ZOOM_STEP ) }
					disabled={ scale <= MIN_SCALE }
				/>
				<Button onClick={ () => setScale( DEFAULT_SCALE ) }>
					{ Math.round( scale * 100 ) }%
				</Button>
				<Button
					icon={ <ZoomInOutlined /> }
					title={ __( 'Zoom in', 'pressprimer-assignment' ) }
					onClick={ () => setScale( scale + ZOOM_STEP ) }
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
			<div className="ppa-viewer-stage ppa-viewer-stage-image">
				{ ! size && (
					<Loading
						label={ __(
							'Loading image…',
							'pressprimer-assignment'
						) }
					/>
				) }
				{ objectUrl && (
					<img
						src={ objectUrl }
						alt={ file.original_filename }
						hidden={ ! size }
						onLoad={ ( { target } ) =>
							setSize( {
								width: target.naturalWidth,
								height: target.naturalHeight,
							} )
						}
						onError={ () =>
							setShowError(
								new Error(
									__(
										'Failed to display image.',
										'pressprimer-assignment'
									)
								)
							)
						}
						style={ { transform: `scale(${ scale })` } }
					/>
				) }
			</div>
		</div>
	);
};

export default ImageViewer;
