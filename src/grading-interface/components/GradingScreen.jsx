/**
 * Grading screen
 *
 * @package
 * @since 3.0.0
 */

import { __ } from '@wordpress/i18n';
import { Alert } from 'antd';
import SubmissionLoader from '../../grading/SubmissionLoader';
import GradingForm from './GradingForm';

/**
 * Grading screen
 *
 * @param {Object}   props                     Component props.
 * @param {number}   props.submissionId        Submission to grade. To show another, mount again.
 * @param {string}   [props.surface]           'admin' or 'dashboard'.
 * @param {Object}   props.nav                 Where the screen goes: queue, grade, detail, editAssignment, back and gradeUrl.
 * @param {Object}   [props.queueContext]      The queue's filters: { assignmentId, status, search, order, page, extra }. Without it, Prev and Next stay within the assignment.
 * @param {Object}   [props.data]              The screen's data. Fetched when it's missing.
 * @param {Function} [props.getPopupContainer] Returns the element popups belong in.
 * @param {Object}   [props.theme]             Ant Design's theme.
 * @param {Function} [props.onSaved]           Called with { submissionId, status, response } after a save.
 * @param {Function} [props.onError]           Called with { status, code } when the submission can't be loaded.
 * @param {Function} [props.onDirtyChange]     Called with true or false when unsaved changes appear or go.
 */
const GradingScreen = ( {
	submissionId,
	surface = 'admin',
	nav,
	queueContext,
	data,
	getPopupContainer,
	theme,
	onSaved,
	onError,
	onDirtyChange,
} ) => (
	<SubmissionLoader
		submissionId={ submissionId }
		view="grade"
		surface={ surface }
		nav={ nav }
		data={ data }
		getPopupContainer={ getPopupContainer }
		theme={ theme }
		onError={ onError }
	>
		{ ( loaded, reload ) =>
			loaded.assignment ? (
				<GradingForm
					submissionId={ submissionId }
					data={ loaded }
					onReload={ reload }
					queueContext={ queueContext }
					onSaved={ onSaved }
					onDirtyChange={ onDirtyChange }
				/>
			) : (
				<Alert
					message={ __(
						'This submission’s assignment no longer exists.',
						'pressprimer-assignment'
					) }
					type="error"
					showIcon
				/>
			)
		}
	</SubmissionLoader>
);

export default GradingScreen;
