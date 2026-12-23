/**
 * The submission's text and files on the grading and detail screens
 *
 * @package
 * @since 3.0.0
 */

import { useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { message } from 'antd';
import DocumentPanel from '../viewers/DocumentPanel';
import { createFileAccess } from '../viewers/fileAccess';
import { useGradingContext } from './GradingContext';

/**
 * Submission documents
 *
 * @param {Object}   props               Component props.
 * @param {string}   props.context       'grading' or 'detail'.
 * @param {Object}   props.submission    Submission, as it is now.
 * @param {Object[]} props.files         Its files.
 * @param {Function} props.onFilesChange Sets them, like a state setter.
 * @param {Object}   props.data          The screen's data, as it loaded.
 * @param {Object}   props.services      The slot host's services.
 * @param {boolean}  props.readOnly      Whether viewers must not offer changes.
 * @param {*}        [props.notice]      What goes above the document.
 */
const SubmissionDocuments = ( {
	context,
	submission,
	files,
	onFilesChange,
	data,
	services,
	readOnly,
	notice,
} ) => {
	const { surface, restNonce, getPopupContainer, theme } =
		useGradingContext();
	const { fetchFile, fileUrl } = useMemo(
		() => createFileAccess( restNonce ),
		[ restNonce ]
	);

	const reExtract = async ( file ) => {
		try {
			const result = await apiFetch( {
				path: `/ppa/v1/files/${ file.id }/re-extract`,
				method: 'POST',
			} );
			onFilesChange( ( previous ) =>
				previous.map( ( other ) =>
					other.id === file.id
						? {
								...other,
								extraction_method: result.method,
								extraction_quality: result.quality,
								extraction_error: result.error,
						  }
						: other
				)
			);
			message.success(
				__( 'Text re-extracted.', 'pressprimer-assignment' )
			);
		} catch ( error ) {
			message.error(
				error.message ||
					__( 'Re-extraction failed.', 'pressprimer-assignment' )
			);
		}
	};

	return (
		<DocumentPanel
			files={ files }
			textContent={ submission.text_content }
			wordCount={ submission.word_count }
			context={ context }
			surface={ surface }
			submissionId={ submission.id }
			fetchFile={ fetchFile }
			fileUrl={ fileUrl }
			readOnly={ readOnly }
			data={ data }
			services={ services }
			getPopupContainer={ getPopupContainer }
			theme={ theme }
			// A grade is about the text as it was, so after grading it stays.
			onReExtract={
				[ 'submitted', 'grading' ].includes( submission.status )
					? reExtract
					: null
			}
			toolbarNotice={ notice }
		/>
	);
};

export default SubmissionDocuments;
