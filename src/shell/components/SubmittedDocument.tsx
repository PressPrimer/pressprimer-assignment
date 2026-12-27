/**
 * A submission in the document viewers, with what add-ons show in it, such as
 * a teacher's annotations
 *
 * The viewers are large, so they load when the learner asks for them.
 *
 * @package
 * @since 3.0.0
 */

import {
	createElement,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import type {
	DocumentPanelComponent,
	ScreenProps,
	SubmissionDetails,
	ViewerFile,
} from '../types';
import ErrorBoundary from './ErrorBoundary';
import { Skeleton } from './states';

async function fetchFile( file: ViewerFile ): Promise< Response > {
	const response = await window.fetch( file.view_url, {
		credentials: 'same-origin',
	} );

	if ( ! response.ok ) {
		throw new Error( `HTTP ${ response.status }` );
	}

	return response;
}

// "Open in new tab" shows the file, so it isn't a download.
const getFileUrl = (
	file: ViewerFile,
	options?: { purpose?: string; disposition?: string }
) =>
	options?.purpose === 'download' && options.disposition !== 'inline'
		? file.download_url
		: file.view_url;

interface SubmittedDocumentProps
	extends Pick< ScreenProps, 'theme' | 'getPopupContainer' > {
	submission: SubmissionDetails;
	/** Called when the document shows. */
	onShow: () => void;
}

export default function SubmittedDocument( {
	submission,
	theme,
	getPopupContainer,
	onShow,
}: SubmittedDocumentProps ) {
	const [ status, setStatus ] = useState<
		'closed' | 'loading' | 'failed' | 'open'
	>( 'closed' );
	const Panel = useRef< DocumentPanelComponent | null >( null );
	const container = useRef< HTMLDivElement >( null );
	const isMounted = useRef( true );

	// The names the viewers use, as in the grading screen's data.
	const files = useMemo(
		() =>
			submission.files.map( ( file ) => ( {
				...file,
				original_filename: file.name,
				file_extension: file.extension,
				file_size: file.size,
				formatted_size: file.size_display,
			} ) ),
		[ submission ]
	);

	useEffect( () => {
		isMounted.current = true;

		return () => {
			isMounted.current = false;
		};
	}, [] );

	// The button had the focus, and has gone.
	useEffect( () => {
		if ( status === 'open' ) {
			container.current?.focus();
		}
	}, [ status ] );

	const show = async () => {
		setStatus( 'loading' );

		try {
			const viewers = await window.PPA!.viewers!.load();

			if ( isMounted.current ) {
				Panel.current = viewers.DocumentPanel;
				setStatus( 'open' );
				onShow();
			}
		} catch ( error ) {
			if ( isMounted.current ) {
				setStatus( 'failed' );
			}
		}
	};

	if ( status === 'open' && Panel.current ) {
		return (
			<div
				ref={ container }
				className="ppa-shell-document"
				role="group"
				aria-label={ __(
					'Submitted document',
					'pressprimer-assignment'
				) }
				tabIndex={ -1 }
			>
				<ErrorBoundary>
					<Panel.current
						context="learner"
						surface="dashboard"
						readOnly
						submissionId={ submission.id }
						files={ files }
						textContent={ submission.text?.content ?? null }
						wordCount={ submission.text?.word_count ?? null }
						data={ submission }
						fetchFile={ fetchFile }
						fileUrl={ getFileUrl }
						theme={ theme }
						getPopupContainer={ getPopupContainer }
					/>
				</ErrorBoundary>
			</div>
		);
	}

	return (
		<div className="ppa-shell-document-closed">
			{ status === 'failed' && (
				<p role="alert">
					{ __(
						'The document couldn’t load.',
						'pressprimer-assignment'
					) }
				</p>
			) }
			<button
				type="button"
				className="ppa-button ppa-button-secondary"
				aria-disabled={ status === 'loading' }
				onClick={ status === 'loading' ? undefined : show }
			>
				{ status === 'failed'
					? __( 'Try again', 'pressprimer-assignment' )
					: __( 'Show document', 'pressprimer-assignment' ) }
			</button>
			{ status === 'loading' && <Skeleton /> }
		</div>
	);
}
