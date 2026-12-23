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

import { useState, useCallback, useMemo } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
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
} from 'antd';
import {
	LeftOutlined,
	RightOutlined,
	CheckCircleOutlined,
	CloseCircleOutlined,
	EditOutlined,
	DeleteOutlined,
	ExclamationCircleOutlined,
} from '@ant-design/icons';
import { followLink } from '../../grading/followLink';
import { useGradingContext } from '../../grading/GradingContext';
import GradingSlots from '../../grading/GradingSlots';
import { createReadOnlyGrade } from '../../grading/gradeApi';
import { useSlotHost } from '../../grading/slots';
import SubmissionLoader from '../../grading/SubmissionLoader';
import DocumentPanel from '../../shared/components/viewers/DocumentPanel';

const { Title, Text, Paragraph } = Typography;

/**
 * Status label mapping.
 */
const STATUS_CONFIG = {
	draft: { label: __( 'Draft', 'pressprimer-assignment' ), color: 'default' },
	submitted: {
		label: __( 'Submitted', 'pressprimer-assignment' ),
		color: 'blue',
	},
	grading: {
		label: __( 'Grading', 'pressprimer-assignment' ),
		color: 'orange',
	},
	graded: {
		label: __( 'Graded', 'pressprimer-assignment' ),
		color: 'purple',
	},
	returned: {
		label: __( 'Returned', 'pressprimer-assignment' ),
		color: 'green',
	},
};

const noop = () => {};

/**
 * The loaded submission
 *
 * @param {Object} props              Component props.
 * @param {number} props.submissionId Submission ID.
 * @param {Object} props.data         The screen's data.
 */
const Detail = ( { submissionId, data } ) => {
	const { nav } = useGradingContext();
	const { submission, assignment, siblings, adminUrl, deleteNonce } = data;
	const [ files, setFiles ] = useState( data.files );
	const slotHost = useSlotHost(
		useMemo( () => createReadOnlyGrade( submission ), [ submission ] ),
		noop
	);
	const editAssignmentUrl =
		assignment && nav.editAssignmentUrl?.( assignment.id );

	/**
	 * Handle delete submission.
	 */
	const handleDelete = useCallback( () => {
		Modal.confirm( {
			title: __( 'Delete this submission?', 'pressprimer-assignment' ),
			icon: <ExclamationCircleOutlined />,
			content: __(
				'This action cannot be undone. All submitted files will also be deleted.',
				'pressprimer-assignment'
			),
			okText: __( 'Delete', 'pressprimer-assignment' ),
			okType: 'danger',
			cancelText: __( 'Cancel', 'pressprimer-assignment' ),
			onOk() {
				window.location.href =
					adminUrl +
					'admin.php?page=pressprimer-assignment-submissions&action=delete&submission=' +
					submissionId +
					'&_wpnonce=' +
					deleteNonce;
			},
		} );
	}, [ submissionId, adminUrl, deleteNonce ] );

	const statusConfig = STATUS_CONFIG[ submission.status ] || {
		label: submission.status,
		color: 'default',
	};
	const canDelete =
		deleteNonce &&
		[ 'draft', 'submitted', 'grading' ].includes( submission.status );
	const score = submission.score;
	const feedback = submission.feedback || '';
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
		<div className="ppa-submission-detail">
			{ /* Header */ }
			<div
				style={ {
					display: 'flex',
					justifyContent: 'space-between',
					alignItems: 'center',
					marginBottom: 16,
				} }
			>
				<Button onClick={ () => nav.back() }>
					{ __(
						'\u2190 Back to Submissions',
						'pressprimer-assignment'
					) }
				</Button>

				<div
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
					<DocumentPanel
						files={ files }
						textContent={ submission.text_content }
						wordCount={ submission.word_count }
						/*
						 * Re-extract is an instructor-only recovery tool —
						 * it overwrites extracted_text in place. Allow it
						 * only on pre-grade statuses so we never silently
						 * change the text the grader actually read.
						 */
						canReExtract={
							submission.status === 'submitted' ||
							submission.status === 'grading'
						}
						onFileUpdate={ ( fileId, result ) => {
							setFiles( ( prev ) =>
								prev.map( ( f ) =>
									f.id === fileId
										? {
												...f,
												extraction_method:
													result.method,
												extraction_quality:
													result.quality,
												extraction_error: result.error,
										  }
										: f
								)
							);
						} }
					/>
				</Card>
			) }

			{ /* Score & Feedback */ }
			{ assignment && ( score !== null || feedback ) && (
				<Card
					title={ __( 'Score & Feedback', 'pressprimer-assignment' ) }
					style={ { marginBottom: 16 } }
				>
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
									{ score } / { effectiveMaxPoints }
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

					{ score !== null && feedback && <Divider /> }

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
			<Card title={ __( 'Actions', 'pressprimer-assignment' ) }>
				<Space>
					<Tooltip
						title={ __(
							'Open in the full grading interface with keyboard shortcuts and workflow tools',
							'pressprimer-assignment'
						) }
					>
						<Button
							type="primary"
							icon={ <EditOutlined /> }
							href={ nav.gradeUrl( submissionId ) }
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

					{ canDelete && (
						<Button
							danger
							icon={ <DeleteOutlined /> }
							onClick={ handleDelete }
						>
							{ __(
								'Delete Submission',
								'pressprimer-assignment'
							) }
						</Button>
					) }
				</Space>
			</Card>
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
 * @param {Function} [props.onError]           Called with { status, code } when the submission can't be loaded.
 */
const SubmissionDetail = ( {
	submissionId,
	surface = 'admin',
	nav,
	data,
	getPopupContainer,
	theme,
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
			<Detail submissionId={ submissionId } data={ loaded } />
		) }
	</SubmissionLoader>
);

export default SubmissionDetail;
