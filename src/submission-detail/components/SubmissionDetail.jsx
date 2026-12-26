/**
 * Submission Detail Component
 *
 * Displays a single submission's full details in a single-column layout
 * with document preview, read-only score/feedback, and admin actions.
 * Used on the Submissions admin page when action=view.
 *
 * @package
 * @since 1.0.0
 */

import { useState, useEffect, useMemo, useRef } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import {
	Card,
	Descriptions,
	Tag,
	Button,
	Space,
	Alert,
	Divider,
	Typography,
	Tooltip,
	Modal,
	message,
} from 'antd';
import {
	LeftOutlined,
	RightOutlined,
	CheckCircleOutlined,
	CloseCircleOutlined,
	EditOutlined,
	FormOutlined,
	DeleteOutlined,
	ExclamationCircleOutlined,
} from '@ant-design/icons';
import { emitSubmissionDeleted } from '../../grading/events';
import { followLink } from '../../grading/followLink';
import { useGradingContext } from '../../grading/GradingContext';
import GradingSlots from '../../grading/GradingSlots';
import { createReadOnlyGrade } from '../../grading/gradeApi';
import { findResult, getScale } from '../../grading/results';
import ResultTag from '../../grading/ResultTag';
import { useSlotHost } from '../../grading/slots';
import { STATUS_CONFIG } from '../../grading/status';
import AutoGradedTag from '../../grading/AutoGradedTag';
import SubmissionDocuments from '../../grading/SubmissionDocuments';
import SubmissionLoader from '../../grading/SubmissionLoader';
import { getErrorMessage } from '../../shared/utils/errorMessage';
import { formatGrade } from '../../shared/utils/grade';
import '../../grading/screens.css';

const { Title, Text, Paragraph } = Typography;

const noop = () => {};

/**
 * The loaded submission
 *
 * @param {Object}   props              Component props.
 * @param {number}   props.submissionId Submission ID.
 * @param {Object}   props.data         The screen's data.
 * @param {Function} [props.onDeleted]  Called with { submissionId } after it's deleted. Without it, nav.back() is.
 */
const Detail = ( { submissionId, data, onDeleted } ) => {
	const { surface, nav } = useGradingContext();
	const { submission, assignment, siblings, canDelete } = data;
	const [ modal, modalHolder ] = Modal.useModal();
	const [ files, setFiles ] = useState( data.files );
	const slotHost = useSlotHost(
		useMemo( () => createReadOnlyGrade( submission ), [ submission ] ),
		noop
	);
	const editAssignmentUrl =
		assignment && nav.editAssignmentUrl?.( assignment.id );

	const isShown = useRef( true );
	useEffect( () => {
		isShown.current = true;
		return () => {
			isShown.current = false;
		};
	}, [] );

	const deleteSubmission = async () => {
		try {
			await apiFetch( {
				path: `/ppa/v1/submissions/${ submissionId }`,
				method: 'DELETE',
			} );
		} catch ( error ) {
			// Someone else may have deleted it already.
			if ( 404 !== error?.data?.status ) {
				message.error(
					getErrorMessage(
						error || {},
						__(
							'Failed to delete the submission.',
							'pressprimer-assignment'
						)
					)
				);
				return;
			}
		}

		emitSubmissionDeleted( { submissionId, surface } );

		// wp-admin's list has its own message.
		if ( 'admin' !== surface ) {
			message.success(
				__( 'Submission deleted.', 'pressprimer-assignment' )
			);
		}

		// Not when the user has gone somewhere else meanwhile.
		if ( isShown.current ) {
			if ( onDeleted ) {
				onDeleted( { submissionId } );
			} else {
				nav.back();
			}
		}
	};

	const confirmDelete = () =>
		modal.confirm( {
			title: __( 'Delete this submission?', 'pressprimer-assignment' ),
			icon: <ExclamationCircleOutlined />,
			content: __(
				'This action cannot be undone. All submitted files will also be deleted.',
				'pressprimer-assignment'
			),
			okText: __( 'Delete', 'pressprimer-assignment' ),
			okType: 'danger',
			cancelText: __( 'Cancel', 'pressprimer-assignment' ),
			onOk: deleteSubmission,
		} );

	const statusConfig = STATUS_CONFIG[ submission.status ] || {
		label: submission.status,
		color: 'default',
	};
	const hasActions =
		'returned' !== submission.status || editAssignmentUrl || canDelete;
	const score = submission.score;
	const feedback = submission.feedback || '';
	const scale = getScale( assignment );
	const verdictKey = submission.verdict_key;
	const resultDescription = findResult( scale, verdictKey )?.description;
	const hasGrade = score !== null || !! verdictKey;
	// Prefer the max_points snapshot from grade time so historical
	// percentages stop sliding when an admin edits the assignment's
	// max_points after the fact. Pre-1.10 rows have a null snapshot
	// and fall back to the live assignment value.
	const effectiveMaxPoints =
		submission.max_points_at_grading !== null &&
		submission.max_points_at_grading !== undefined
			? submission.max_points_at_grading
			: assignment && assignment.max_points;
	// Use the result stored at grading time, which already reflects the
	// passing score and any add-on that adjusts it, rather than comparing
	// in the browser. Older rows without one fall back to the comparison.
	const passing =
		submission.passed !== null && submission.passed !== undefined
			? Boolean( submission.passed )
			: score !== null && assignment && score >= assignment.passing_score;
	const percentage =
		score !== null && effectiveMaxPoints > 0
			? Math.round( ( score / effectiveMaxPoints ) * 100 )
			: null;

	return (
		<div className="ppa-grading-screen ppa-submission-detail">
			{ modalHolder }
			{ /* Header */ }
			<div className="ppa-detail-header">
				<Button onClick={ () => nav.back() }>
					{ __(
						'\u2190 Back to Submissions',
						'pressprimer-assignment'
					) }
				</Button>

				<div
					className="ppa-detail-title"
					style={ {
						display: 'flex',
						alignItems: 'center',
						gap: 12,
					} }
				>
					<Title level={ 4 } style={ { margin: 0 } }>
						{ __( 'Submission Details', 'pressprimer-assignment' ) }
					</Title>
					<Tag color={ statusConfig.color }>
						{ statusConfig.label }
					</Tag>
				</div>

				<Space>
					<Button
						disabled={ ! siblings.prev }
						onClick={ () => nav.detail( siblings.prev ) }
						icon={ <LeftOutlined /> }
						size="small"
					>
						{ __( 'Prev', 'pressprimer-assignment' ) }
					</Button>
					<Button
						disabled={ ! siblings.next }
						onClick={ () => nav.detail( siblings.next ) }
						size="small"
					>
						{ __( 'Next', 'pressprimer-assignment' ) }{ ' ' }
						<RightOutlined />
					</Button>
				</Space>
			</div>

			{ /* Submission Info */ }
			<Card
				title={ __(
					'Submission Information',
					'pressprimer-assignment'
				) }
				style={ { marginBottom: 16 } }
			>
				<Descriptions column={ 2 } size="small" bordered>
					<Descriptions.Item
						label={ __( 'ID', 'pressprimer-assignment' ) }
					>
						{ submission.id }
					</Descriptions.Item>
					<Descriptions.Item
						label={ __( 'Assignment', 'pressprimer-assignment' ) }
					>
						{ editAssignmentUrl ? (
							<a
								href={ editAssignmentUrl }
								onClick={ followLink( () =>
									nav.editAssignment( assignment.id )
								) }
							>
								{ assignment.title }
							</a>
						) : (
							assignment?.title || '\u2014'
						) }
					</Descriptions.Item>
					<Descriptions.Item
						label={ __( 'Student', 'pressprimer-assignment' ) }
					>
						{ submission.student_name }
						{ submission.student_email && (
							<Text type="secondary" style={ { marginLeft: 8 } }>
								({ submission.student_email })
							</Text>
						) }
					</Descriptions.Item>
					<Descriptions.Item
						label={ __( 'Status', 'pressprimer-assignment' ) }
					>
						<Tag color={ statusConfig.color }>
							{ statusConfig.label }
						</Tag>
						<AutoGradedTag submission={ submission } />
					</Descriptions.Item>
					<Descriptions.Item
						label={ __( 'Submitted', 'pressprimer-assignment' ) }
					>
						{ submission.formatted_date || '\u2014' }
					</Descriptions.Item>
					{ submission.submission_number > 1 && (
						<Descriptions.Item
							label={ __(
								'Submission #',
								'pressprimer-assignment'
							) }
						>
							<Tag color="blue">
								{ sprintf(
									/* translators: %d: submission number */
									__( '#%d', 'pressprimer-assignment' ),
									submission.submission_number
								) }
							</Tag>
						</Descriptions.Item>
					) }
					{ submission.graded_at && (
						<Descriptions.Item
							label={ __( 'Graded', 'pressprimer-assignment' ) }
						>
							{ submission.formatted_graded_at ||
								submission.graded_at }
						</Descriptions.Item>
					) }
					{ submission.returned_at && (
						<Descriptions.Item
							label={ __( 'Returned', 'pressprimer-assignment' ) }
						>
							{ submission.formatted_returned_at ||
								submission.returned_at }
						</Descriptions.Item>
					) }
				</Descriptions>
			</Card>

			{ /* Student Notes */ }
			{ submission.student_notes && (
				<Card
					title={ __( 'Student Notes', 'pressprimer-assignment' ) }
					style={ { marginBottom: 16 } }
				>
					<Paragraph
						style={ {
							margin: 0,
							whiteSpace: 'pre-wrap',
						} }
					>
						{ submission.student_notes }
					</Paragraph>
				</Card>
			) }

			{ /* Auto-cleanup notice — files were pruned and nothing replaced them. */ }
			{ submission.cleanup_attachments_pruned_count > 0 &&
				files.length === 0 &&
				! submission.text_content && (
					<Alert
						type="info"
						showIcon
						style={ { marginBottom: 16 } }
						message={ __(
							'Submitted files removed by automated cleanup',
							'pressprimer-assignment'
						) }
						description={
							submission.cleanup_attachments_pruned_at_formatted
								? sprintf(
										/* translators: %s: date the files were removed */
										__(
											'The files attached to this submission were removed by the data cleanup tool on %s. The grade and feedback are preserved.',
											'pressprimer-assignment'
										),
										submission.cleanup_attachments_pruned_at_formatted
								  )
								: __(
										'The files attached to this submission were removed by the data cleanup tool. The grade and feedback are preserved.',
										'pressprimer-assignment'
								  )
						}
					/>
				) }

			{ /* Document Viewer */ }
			{ ( files.length > 0 || submission.text_content ) && (
				<Card
					title={
						submission.text_content
							? __(
									'Submitted Content',
									'pressprimer-assignment'
							  )
							: __( 'Submitted Files', 'pressprimer-assignment' )
					}
					style={ { marginBottom: 16 } }
					bodyStyle={ { padding: 0 } }
				>
					<SubmissionDocuments
						context="detail"
						submission={ submission }
						files={ files }
						onFilesChange={ setFiles }
						data={ data }
						services={ slotHost.viewerServices }
						readOnly
					/>
				</Card>
			) }

			{ /* Score & Feedback */ }
			{ assignment && ( hasGrade || feedback ) && (
				<Card
					title={
						scale
							? __(
									'Result & Feedback',
									'pressprimer-assignment'
							  )
							: __( 'Score & Feedback', 'pressprimer-assignment' )
					}
					style={ { marginBottom: 16 } }
				>
					{ /* Result */ }
					{ verdictKey && (
						<div className="ppa-detail-result">
							<div className="ppa-result-heading">
								{ __( 'Result', 'pressprimer-assignment' ) }
							</div>
							<ResultTag
								label={ formatGrade( submission ) }
								passed={ !! submission.passed }
							/>
							{ resultDescription && (
								<div className="ppa-result-description">
									{ resultDescription }
								</div>
							) }
						</div>
					) }

					{ /* Score */ }
					{ score !== null && (
						<div style={ { marginBottom: feedback ? 0 : 0 } }>
							<Text
								strong
								style={ {
									display: 'block',
									marginBottom: 8,
								} }
							>
								{ __( 'Score', 'pressprimer-assignment' ) }
							</Text>
							<Space align="center">
								<Text style={ { fontSize: 18 } }>
									{ formatGrade( submission ) }
								</Text>
								{ percentage !== null && (
									<Text type="secondary">
										({ percentage }%)
									</Text>
								) }
							</Space>

							{ /* Pass/Fail indicator */ }
							<div style={ { marginTop: 8 } }>
								{ passing ? (
									<Tag
										icon={ <CheckCircleOutlined /> }
										color="success"
									>
										{ __(
											'Passing',
											'pressprimer-assignment'
										) }
									</Tag>
								) : (
									<Tag
										icon={ <CloseCircleOutlined /> }
										color="error"
									>
										{ sprintf(
											/* translators: %s: required passing score in points */
											__(
												'Not Passing (requires %s pts)',
												'pressprimer-assignment'
											),
											String( assignment.passing_score )
										) }
									</Tag>
								) }
							</div>
						</div>
					) }

					{ hasGrade && feedback && <Divider /> }

					{ /* Feedback */ }
					{ feedback && (
						<div>
							<Text
								strong
								style={ {
									display: 'block',
									marginBottom: 8,
								} }
							>
								{ __( 'Feedback', 'pressprimer-assignment' ) }
							</Text>
							{ /*
							 * Feedback is authored in the grading interface's rich
							 * text editor and stored as HTML after wp_kses_post()
							 * sanitization on save, so it's safe to render here.
							 * Rendering as text would leave <p>/<strong>/etc.
							 * tags visible to the reader.
							 */ }
							<div
								className="ppa-feedback-rendered"
								style={ { margin: 0 } }
								// eslint-disable-next-line react/no-danger
								dangerouslySetInnerHTML={ {
									__html: feedback,
								} }
							/>
						</div>
					) }
				</Card>
			) }

			<div className="ppa-detail-slots">
				<GradingSlots
					id="detail.sidebar"
					host={ slotHost }
					view="detail"
					data={ data }
					submission={ submission }
					readOnly
				/>
			</div>

			{ /* Actions */ }
			{ hasActions && (
				<Card title={ __( 'Actions', 'pressprimer-assignment' ) }>
					<Space wrap>
						{ /* A returned grade can't be changed. */ }
						{ 'returned' !== submission.status && (
							<Tooltip
								title={ __(
									'Open in the full grading interface with keyboard shortcuts and workflow tools',
									'pressprimer-assignment'
								) }
							>
								<Button
									type="primary"
									icon={ <EditOutlined /> }
									href={
										nav.gradeUrl( submissionId ) ||
										undefined
									}
									onClick={ followLink( () =>
										nav.grade( submissionId )
									) }
								>
									{ __(
										'Open in Grading Interface',
										'pressprimer-assignment'
									) }
								</Button>
							</Tooltip>
						) }

						{ editAssignmentUrl && (
							<Button
								icon={ <FormOutlined /> }
								href={ editAssignmentUrl }
								onClick={ followLink( () =>
									nav.editAssignment( assignment.id )
								) }
							>
								{ __(
									'Edit Assignment',
									'pressprimer-assignment'
								) }
							</Button>
						) }

						{ canDelete && (
							<Button
								danger
								icon={ <DeleteOutlined /> }
								onClick={ confirmDelete }
							>
								{ __(
									'Delete Submission',
									'pressprimer-assignment'
								) }
							</Button>
						) }
					</Space>
				</Card>
			) }
		</div>
	);
};

/**
 * Submission detail screen
 *
 * @param {Object}   props                     Component props.
 * @param {number}   props.submissionId        Submission to show. To show another, mount again.
 * @param {string}   [props.surface]           'admin' or 'dashboard'.
 * @param {Object}   props.nav                 Where the screen goes: grade, detail, editAssignment, back and gradeUrl.
 * @param {Object}   [props.data]              The screen's data. Fetched when it's missing.
 * @param {Function} [props.getPopupContainer] Returns the element popups belong in.
 * @param {Object}   [props.theme]             Ant Design's theme.
 * @param {Function} [props.onDeleted]         Called with { submissionId } after it's deleted. Without it, nav.back() is.
 * @param {Function} [props.onError]           Called with { status, code } when the submission can't be loaded.
 */
const SubmissionDetail = ( {
	submissionId,
	surface = 'admin',
	nav,
	data,
	getPopupContainer,
	theme,
	onDeleted,
	onError,
} ) => (
	<SubmissionLoader
		submissionId={ submissionId }
		view="detail"
		surface={ surface }
		nav={ nav }
		data={ data }
		getPopupContainer={ getPopupContainer }
		theme={ theme }
		onError={ onError }
	>
		{ ( loaded ) => (
			<Detail
				submissionId={ submissionId }
				data={ loaded }
				onDeleted={ onDeleted }
			/>
		) }
	</SubmissionLoader>
);

export default SubmissionDetail;
