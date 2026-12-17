/**
 * Grading Form Component
 *
 * The main grading interface that displays a split-panel layout
 * with the document viewer on the left and the grading form on the right.
 * Handles score input, feedback, save/return actions, keyboard shortcuts,
 * and auto-save.
 *
 * @package
 * @since 1.0.0
 */

import { useState, useEffect, useCallback, useRef } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import {
	Row,
	Col,
	Card,
	InputNumber,
	Button,
	Space,
	Spin,
	message,
	Tag,
	Tooltip,
	Typography,
	Divider,
	Alert,
} from 'antd';
import {
	LeftOutlined,
	RightOutlined,
	SaveOutlined,
	CheckCircleOutlined,
	CloseCircleOutlined,
	SendOutlined,
} from '@ant-design/icons';
import DocumentPanel from '../../shared/components/viewers/DocumentPanel';
import RichTextEditor from '../../shared/components/RichTextEditor';
import UpsellPrompt from '../../shared/components/UpsellPrompt';

const { Title, Text, Paragraph } = Typography;

// RubricPanel is registered globally by the Educator addon's rubric-builder bundle.
const RubricPanel = window.PPAERubricPanel || null;

// Educator addon localizes rubric data on the grading page.
const educatorGrading = window.pressprimerAssignmentEducatorGrading || null;

// AIGradingPanel is registered globally by the School addon's ai-grading bundle.
const AIGradingPanel = window.PPASAIGradingPanel || null;

// ProofreadingPanel is registered globally by the School addon's ai-grading bundle.
const ProofreadingPanel = window.PPASProofreadingPanel || null;

// PlagiarismPanel is registered globally by the Enterprise addon's
// plagiarism-grading bundle (ENT-004). Same cross-bundle pattern as
// PPAERubricPanel / PPASAIGradingPanel — keeps the free plugin free of
// direct addon imports.
const PlagiarismPanel = window.PPAEntPlagiarismPanel || null;

// School addon localizes provider configuration on the grading page.
const schoolGrading = window.pressprimerAssignmentSchoolGrading || null;

// Premium touchpoints for this surface, resolved server-side by the
// touchpoint registry (empty for non-admins or when the addons are active).
const gradingTouchpoints =
	window.pressprimerAssignmentGradingData?.touchpoints || {};

/**
 * Format lateness minutes as a human-readable duration.
 *
 * "2 days, 4 hours", "5 hours, 30 minutes", or "12 minutes" — the two
 * most significant non-zero units.
 *
 * @param {number} totalMinutes Lateness in minutes.
 * @return {string} Localized duration string.
 */
const formatLateness = ( totalMinutes ) => {
	const days = Math.floor( totalMinutes / 1440 );
	const hours = Math.floor( ( totalMinutes % 1440 ) / 60 );
	const minutes = totalMinutes % 60;

	const parts = [];

	if ( days > 0 ) {
		parts.push(
			sprintf(
				/* translators: %d: number of days */
				_n( '%d day', '%d days', days, 'pressprimer-assignment' ),
				days
			)
		);
	}
	if ( hours > 0 ) {
		parts.push(
			sprintf(
				/* translators: %d: number of hours */
				_n( '%d hour', '%d hours', hours, 'pressprimer-assignment' ),
				hours
			)
		);
	}
	if ( days === 0 && minutes > 0 ) {
		parts.push(
			sprintf(
				/* translators: %d: number of minutes */
				_n(
					'%d minute',
					'%d minutes',
					minutes,
					'pressprimer-assignment'
				),
				minutes
			)
		);
	}

	return parts.slice( 0, 2 ).join( ', ' );
};

/**
 * Navigate to a grading URL for a given submission ID.
 *
 * @param {number} id Submission ID.
 */
const navigateToSubmission = ( id ) => {
	const url = new URL( window.location.href );
	url.searchParams.set( 'submission', String( id ) );
	window.location.href = url.toString();
};

/**
 * Navigate back to the grading queue list.
 */
const navigateToList = () => {
	const adminUrl = window.pressprimerAssignmentGradingData?.adminUrl || '';
	window.location.href =
		adminUrl + 'admin.php?page=pressprimer-assignment-grading';
};

/**
 * GradingForm component
 *
 * @param {Object} props              Component props.
 * @param {number} props.submissionId Submission ID to load and grade.
 * @return {JSX.Element} Rendered component.
 */
const GradingForm = ( { submissionId } ) => {
	const [ submission, setSubmission ] = useState( null );
	const [ assignment, setAssignment ] = useState( null );
	const [ files, setFiles ] = useState( [] );
	const [ loading, setLoading ] = useState( true );
	const [ saving, setSaving ] = useState( false );
	const [ hasChanges, setHasChanges ] = useState( false );

	// Form state.
	const [ score, setScore ] = useState( null );
	const [ scoreWarning, setScoreWarning ] = useState( '' );
	const [ feedback, setFeedback ] = useState( '' );
	const [ currentStatus, setCurrentStatus ] = useState( '' );

	// Rubric grading state (Educator addon).
	const [ rubricScores, setRubricScores ] = useState( [] );

	// Key counter to force RubricPanel remount when AI scores are applied.
	const [ rubricKey, setRubricKey ] = useState( 0 );

	// Navigation state.
	const [ siblings, setSiblings ] = useState( { prev: null, next: null } );
	const [ lateStatus, setLateStatus ] = useState( null );

	// Ref for auto-save timer.
	const autoSaveTimerRef = useRef( null );

	// Ref to track if a save is in progress (for keyboard shortcut debouncing).
	const savingRef = useRef( false );

	// Active grading time tracking.
	const gradingTimeRef = useRef( {
		startedAt: null, // Timestamp when active tracking began.
		accumulated: 0, // Seconds accumulated since last save.
		isActive: true, // Whether the tab is visible/active.
	} );

	/**
	 * Load submission data from REST API.
	 */
	const loadSubmission = useCallback( async () => {
		setLoading( true );
		try {
			const data = await apiFetch( {
				path: `/ppa/v1/submissions/${ submissionId }`,
			} );

			setSubmission( data.submission );
			setAssignment( data.assignment );
			setFiles( data.files );
			// The score field takes the raw score: grade() applies the late
			// penalty on every save. The stored score is the final, so a
			// penalized grade loads its stored raw score instead — loading
			// the final would deduct the penalty a second time on re-save.
			const latePenalty = data.submission.late_penalty;
			setScore(
				latePenalty &&
					latePenalty.raw_score !== null &&
					latePenalty.raw_score !== undefined
					? parseFloat( latePenalty.raw_score )
					: data.submission.score
			);
			setFeedback( data.submission.feedback || '' );
			setCurrentStatus( data.submission.status );
			setSiblings( data.siblings );
			setLateStatus( data.late_status || null );
			setHasChanges( false );

			// Auto-set status to 'grading' if currently 'submitted'.
			if ( data.submission.status === 'submitted' ) {
				await apiFetch( {
					path: `/ppa/v1/submissions/${ submissionId }`,
					method: 'PUT',
					data: { status: 'grading' },
				} );
				setCurrentStatus( 'grading' );
			}
		} catch ( loadError ) {
			message.error(
				loadError.message ||
					__( 'Failed to load submission.', 'pressprimer-assignment' )
			);
		} finally {
			setLoading( false );
		}
	}, [ submissionId ] );

	useEffect( () => {
		loadSubmission();
	}, [ loadSubmission ] );

	/**
	 * Get elapsed active grading seconds since last reset and reset counter.
	 *
	 * @return {number} Elapsed seconds.
	 */
	const getAndResetGradingTime = useCallback( () => {
		const timer = gradingTimeRef.current;
		let elapsed = timer.accumulated;

		// Add time from current active session.
		if ( timer.isActive && timer.startedAt ) {
			elapsed += Math.round( ( Date.now() - timer.startedAt ) / 1000 );
		}

		// Reset for next interval.
		timer.accumulated = 0;
		timer.startedAt = timer.isActive ? Date.now() : null;

		return elapsed;
	}, [] );

	// Track active grading time via page visibility.
	useEffect( () => {
		const timer = gradingTimeRef.current;
		timer.startedAt = Date.now();
		timer.isActive = true;
		timer.accumulated = 0;

		const handleVisibility = () => {
			if ( document.hidden ) {
				// Tab hidden: accumulate elapsed time and pause.
				if ( timer.isActive && timer.startedAt ) {
					timer.accumulated += Math.round(
						( Date.now() - timer.startedAt ) / 1000
					);
				}
				timer.isActive = false;
				timer.startedAt = null;
			} else {
				// Tab visible: resume tracking.
				timer.isActive = true;
				timer.startedAt = Date.now();
			}
		};

		document.addEventListener( 'visibilitychange', handleVisibility );
		return () => {
			document.removeEventListener(
				'visibilitychange',
				handleVisibility
			);
		};
	}, [ submissionId ] );

	/**
	 * Save grade via REST API.
	 *
	 * @param {boolean} showMessage Whether to show a success message.
	 * @return {boolean} Whether the save succeeded.
	 */
	const saveGrade = useCallback(
		async ( showMessage = true ) => {
			if ( savingRef.current ) {
				return false;
			}

			// Prevent saving with an out-of-range score.
			if (
				score !== null &&
				assignment &&
				( score < 0 || score > assignment.max_points )
			) {
				message.warning(
					sprintf(
						/* translators: %d: maximum points */
						__(
							'Please enter a score between 0 and %d.',
							'pressprimer-assignment'
						),
						assignment.max_points
					)
				);
				return false;
			}

			savingRef.current = true;
			setSaving( true );

			const gradingTimeDelta = getAndResetGradingTime();

			try {
				// Save rubric scores first if Educator addon provides them.
				if ( rubricScores.length > 0 && educatorGrading?.rubric ) {
					await apiFetch( {
						path: `/ppae/v1/submissions/${ submissionId }/rubric-scores`,
						method: 'PUT',
						data: { scores: rubricScores },
					} );
				}

				await apiFetch( {
					path: `/ppa/v1/submissions/${ submissionId }`,
					method: 'PUT',
					data: {
						score,
						feedback,
						status: score !== null ? 'graded' : undefined,
						grading_time_seconds: gradingTimeDelta || undefined,
					},
				} );

				setHasChanges( false );
				if ( score !== null ) {
					setCurrentStatus( 'graded' );
				}
				if ( showMessage ) {
					message.success( __( 'Saved.', 'pressprimer-assignment' ) );
				}
				return true;
			} catch ( saveError ) {
				message.error(
					saveError.message ||
						__( 'Failed to save.', 'pressprimer-assignment' )
				);
				return false;
			} finally {
				setSaving( false );
				savingRef.current = false;
			}
		},
		[
			submissionId,
			score,
			feedback,
			assignment,
			getAndResetGradingTime,
			rubricScores,
		]
	);

	/**
	 * Save grade and navigate to next submission.
	 */
	const saveAndNext = useCallback( async () => {
		const saved = await saveGrade( false );
		if ( saved && siblings.next ) {
			navigateToSubmission( siblings.next );
		} else if ( saved ) {
			message.info(
				__( 'No more submissions.', 'pressprimer-assignment' )
			);
		}
	}, [ saveGrade, siblings.next ] );

	/**
	 * Save grade and return submission to student.
	 */
	const returnToStudent = useCallback( async () => {
		if ( score === null ) {
			message.warning(
				__(
					'Please assign a score before returning.',
					'pressprimer-assignment'
				)
			);
			return;
		}

		const gradingTimeDelta = getAndResetGradingTime();

		setSaving( true );
		try {
			// Save rubric scores first if Educator addon provides them.
			if ( rubricScores.length > 0 && educatorGrading?.rubric ) {
				await apiFetch( {
					path: `/ppae/v1/submissions/${ submissionId }/rubric-scores`,
					method: 'PUT',
					data: { scores: rubricScores },
				} );
			}

			await apiFetch( {
				path: `/ppa/v1/submissions/${ submissionId }`,
				method: 'PUT',
				data: {
					score,
					feedback,
					status: 'returned',
					grading_time_seconds: gradingTimeDelta || undefined,
				},
			} );

			message.success(
				__( 'Returned to student.', 'pressprimer-assignment' )
			);
			setCurrentStatus( 'returned' );
			setHasChanges( false );
		} catch ( returnError ) {
			message.error(
				returnError.message ||
					__(
						'Failed to return submission.',
						'pressprimer-assignment'
					)
			);
		} finally {
			setSaving( false );
		}
	}, [
		submissionId,
		score,
		feedback,
		getAndResetGradingTime,
		rubricScores,
	] );

	// Auto-save every 30 seconds when there are unsaved changes.
	useEffect( () => {
		if ( ! hasChanges || currentStatus === 'returned' ) {
			return;
		}

		autoSaveTimerRef.current = setTimeout( () => {
			saveGrade( false );
		}, 30000 );

		return () => {
			if ( autoSaveTimerRef.current ) {
				clearTimeout( autoSaveTimerRef.current );
			}
		};
	}, [ hasChanges, currentStatus, saveGrade ] );

	// Keyboard shortcuts using native event listener (matches Quiz pattern).
	useEffect( () => {
		const handleKeyDown = ( e ) => {
			// Don't trigger shortcuts when typing in form fields.
			const tag = e.target.tagName;
			const isInput =
				tag === 'INPUT' ||
				tag === 'TEXTAREA' ||
				tag === 'SELECT' ||
				e.target.isContentEditable;

			const isReadOnly = currentStatus === 'returned';

			// Ctrl/Cmd + S: Save.
			if ( ( e.ctrlKey || e.metaKey ) && e.key === 's' ) {
				e.preventDefault();
				if ( ! isReadOnly ) {
					saveGrade();
				}
				return;
			}

			// Ctrl/Cmd + Enter: Save and next.
			if ( ( e.ctrlKey || e.metaKey ) && e.key === 'Enter' ) {
				e.preventDefault();
				if ( ! isReadOnly ) {
					saveAndNext();
				}
				return;
			}

			// Escape: Back to list.
			if ( e.key === 'Escape' ) {
				navigateToList();
				return;
			}

			// Don't process remaining shortcuts if user is in a form field.
			if ( isInput ) {
				return;
			}

			// J: Next submission.
			if ( e.key === 'j' || e.key === 'J' ) {
				if ( siblings.next ) {
					navigateToSubmission( siblings.next );
				}
				return;
			}

			// K: Previous submission.
			if ( e.key === 'k' || e.key === 'K' ) {
				if ( siblings.prev ) {
					navigateToSubmission( siblings.prev );
				}
				return;
			}

			// 0-9: Quick score (only when not read-only and not in input).
			if ( ! isReadOnly && assignment && /^[0-9]$/.test( e.key ) ) {
				const digit = parseInt( e.key, 10 );
				const quickScore =
					digit === 0 ? assignment.max_points : digit * 10;

				if ( quickScore <= assignment.max_points ) {
					setScore( quickScore );
					setHasChanges( true );
				}
			}
		};

		document.addEventListener( 'keydown', handleKeyDown );
		return () => {
			document.removeEventListener( 'keydown', handleKeyDown );
		};
	}, [ currentStatus, siblings, assignment, saveGrade, saveAndNext ] );

	if ( loading ) {
		return (
			<div
				style={ {
					display: 'flex',
					justifyContent: 'center',
					alignItems: 'center',
					minHeight: 400,
				} }
			>
				<Spin size="large" />
			</div>
		);
	}

	if ( ! submission || ! assignment ) {
		return (
			<Alert
				message={ __(
					'Submission not found.',
					'pressprimer-assignment'
				) }
				type="error"
				showIcon
			/>
		);
	}

	const isReadOnly = currentStatus === 'returned';
	const scoreIsValid =
		score !== null && score >= 0 && score <= assignment.max_points;
	const passing = scoreIsValid && score >= assignment.passing_score;
	const percentage =
		scoreIsValid && assignment.max_points > 0
			? Math.round( ( score / assignment.max_points ) * 100 )
			: null;

	// Generate quick score values (multiples of 10 up to max_points).
	const quickScoreValues = [];
	for ( let v = 10; v <= assignment.max_points; v += 10 ) {
		quickScoreValues.push( v );
	}
	// Add max_points if it's not already a multiple of 10.
	if (
		assignment.max_points % 10 !== 0 &&
		! quickScoreValues.includes( assignment.max_points )
	) {
		quickScoreValues.push( assignment.max_points );
	}

	return (
		<div className="ppa-grading-interface">
			{ /* Header */ }
			<div className="ppa-grading-header">
				<div className="ppa-grading-header-left">
					<Button onClick={ navigateToList }>
						{ __( '← Back to Queue', 'pressprimer-assignment' ) }
					</Button>
				</div>

				<div className="ppa-grading-header-center">
					<Title
						level={ 4 }
						style={ {
							margin: 0,
							textAlign: 'center',
						} }
					>
						{ assignment.title }
					</Title>
				</div>

				<div className="ppa-grading-header-right">
					{ hasChanges && (
						<Text type="secondary" style={ { fontSize: 12 } }>
							{ __(
								'Unsaved changes',
								'pressprimer-assignment'
							) }
						</Text>
					) }
					<Space>
						<Button
							disabled={ ! siblings.prev }
							onClick={ () =>
								navigateToSubmission( siblings.prev )
							}
							icon={ <LeftOutlined /> }
							size="small"
						>
							{ __( 'Prev', 'pressprimer-assignment' ) }
						</Button>
						<Button
							disabled={ ! siblings.next }
							onClick={ () =>
								navigateToSubmission( siblings.next )
							}
							size="small"
						>
							{ __( 'Next', 'pressprimer-assignment' ) }{ ' ' }
							<RightOutlined />
						</Button>
					</Space>
				</div>
			</div>

			{ /* Main Content - Split Panel */ }
			<Row gutter={ 16 } className="ppa-grading-main">
				{ /* Document Panel (left) */ }
				<Col span={ 14 }>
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
					<Card
						className="ppa-grading-document-card"
						bodyStyle={ { padding: 0 } }
					>
						<DocumentPanel
							files={ files }
							textContent={ submission.text_content }
							wordCount={ submission.word_count }
							toolbarNotice={
								gradingTouchpoints[ 'viewer-toolbar' ] ? (
									<UpsellPrompt
										touchpoint={
											gradingTouchpoints[
												'viewer-toolbar'
											]
										}
										compact
									/>
								) : null
							}
							/*
							 * Allow Re-extract only on pre-grade statuses.
							 * Once the submission is graded or returned the
							 * grade was based on the text that existed at
							 * that moment, and re-running extraction would
							 * silently change the historical record.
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
													extraction_error:
														result.error,
											  }
											: f
									)
								);
							} }
						/>

						{ /* Proofreading Panel (School addon) */ }
						{ ProofreadingPanel &&
							schoolGrading &&
							schoolGrading.aiCompatible !== false &&
							! isReadOnly && (
								<div style={ { padding: '0 16px 16px' } }>
									<ProofreadingPanel
										submissionId={ submissionId }
										providerConfigured={
											!! schoolGrading.providerConfigured
										}
										onInsertFeedback={ ( text ) => {
											setFeedback( ( prev ) =>
												prev ? prev + '\n' + text : text
											);
											setHasChanges( true );
										} }
									/>
								</div>
							) }
					</Card>
				</Col>

				{ /* Grading Panel (right) */ }
				<Col span={ 10 }>
					<Card className="ppa-grading-form-card">
						{ /* Student Info */ }
						<div className="ppa-student-info">
							<Title level={ 5 } style={ { marginBottom: 4 } }>
								{ submission.student_name }
							</Title>
							<Text type="secondary">
								{ submission.student_email }
							</Text>
							<div
								className="ppa-submission-meta"
								style={ { marginTop: 8 } }
							>
								<Text type="secondary">
									{ __(
										'Submitted:',
										'pressprimer-assignment'
									) }{ ' ' }
									{ submission.formatted_date }
								</Text>
								{ submission.submission_number > 1 && (
									<Tag
										style={ { marginLeft: 8 } }
										color="blue"
									>
										{ sprintf(
											/* translators: %d: submission number */
											__(
												'Resubmission #%d',
												'pressprimer-assignment'
											),
											submission.submission_number
										) }
									</Tag>
								) }
							</div>
						</div>

						{ /* Student Notes */ }
						{ submission.student_notes && (
							<>
								<Divider />
								<div className="ppa-student-notes">
									<Text strong>
										{ __(
											'Student Notes:',
											'pressprimer-assignment'
										) }
									</Text>
									<Paragraph
										style={ {
											marginTop: 4,
											marginBottom: 0,
											padding: '8px 12px',
											background: '#f6f7f7',
											borderRadius: 4,
											whiteSpace: 'pre-wrap',
										} }
									>
										{ submission.student_notes }
									</Paragraph>
								</div>
							</>
						) }

						{ /* Assignment Instructions */ }
						<Divider />
						<div className="ppa-reference-section">
							<Text
								strong
								style={ { display: 'block', marginBottom: 8 } }
							>
								{ __(
									'Assignment Instructions',
									'pressprimer-assignment'
								) }
							</Text>
							{ assignment.instructions ? (
								<div
									style={ {
										padding: '12px 16px',
										background: '#f6f7f7',
										borderRadius: 4,
										lineHeight: 1.6,
									} }
									dangerouslySetInnerHTML={ {
										__html: assignment.instructions,
									} }
								/>
							) : (
								<Text
									type="secondary"
									italic
									style={ { fontSize: 13 } }
								>
									{ __(
										'No instructions provided.',
										'pressprimer-assignment'
									) }
								</Text>
							) }
						</div>

						{ /* Grading Guidelines (hidden when a rubric is active) */ }
						{ ! ( RubricPanel && educatorGrading?.rubric ) && (
							<>
								<Divider />
								<div className="ppa-reference-section">
									<Text
										strong
										style={ {
											display: 'block',
											marginBottom: 8,
										} }
									>
										{ __(
											'Grading Guidelines',
											'pressprimer-assignment'
										) }
									</Text>
									{ assignment.grading_guidelines ? (
										<div
											style={ {
												padding: '12px 16px',
												background: '#f6f7f7',
												borderRadius: 4,
												lineHeight: 1.6,
											} }
											dangerouslySetInnerHTML={ {
												__html: assignment.grading_guidelines,
											} }
										/>
									) : (
										<Text
											type="secondary"
											italic
											style={ { fontSize: 13 } }
										>
											{ __(
												'No grading guidelines provided.',
												'pressprimer-assignment'
											) }
										</Text>
									) }
								</div>
							</>
						) }

						{ /* AI Grading Panel (School addon) */ }
						{ AIGradingPanel &&
							schoolGrading &&
							schoolGrading.aiCompatible !== false &&
							! isReadOnly && (
								<>
									<Divider />
									<AIGradingPanel
										submissionId={ submissionId }
										hasRubric={
											!! (
												RubricPanel &&
												educatorGrading?.rubric
											)
										}
										providerConfigured={
											!! schoolGrading.providerConfigured
										}
										aiAutoGrade={
											!! schoolGrading.aiAutoGrade
										}
										preloadedSuggestions={
											schoolGrading?.aiSuggestions || null
										}
										onApplySuggestions={ ( {
											criteria,
											overallFeedback,
											suggestedScore,
										} ) => {
											// Apply overall feedback.
											if ( overallFeedback ) {
												setFeedback( overallFeedback );
												setHasChanges( true );
											}

											// Apply per-criterion scores to
											// the rubric panel (if present).
											if (
												criteria &&
												criteria.length > 0 &&
												educatorGrading?.rubric
											) {
												const newScores = criteria.map(
													( c ) => {
														const pts =
															c.suggested_points !==
															undefined
																? c.suggested_points
																: null;
														return {
															criterion_id:
																c.criterion_id,
															level_id:
																c.suggested_level_id ||
																null,
															points: pts,
															feedback:
																c.feedback ||
																'',
														};
													}
												);

												setRubricScores( ( prev ) => {
													// Merge AI suggestions with
													// any existing manual scores.
													const merged = [ ...prev ];
													newScores.forEach(
														( ns ) => {
															const idx =
																merged.findIndex(
																	( m ) =>
																		m.criterion_id ===
																		ns.criterion_id
																);
															if ( idx >= 0 ) {
																merged[ idx ] =
																	ns;
															} else {
																merged.push(
																	ns
																);
															}
														}
													);
													return merged;
												} );

												// Force RubricPanel remount so
												// it re-initializes with the
												// AI-applied scores.
												setRubricKey( ( k ) => k + 1 );
												setHasChanges( true );

												// Sum points for score field.
												const totalFromAI =
													newScores.reduce(
														( sum, s ) =>
															sum +
															( s.points || 0 ),
														0
													);
												if ( totalFromAI > 0 ) {
													setScore( totalFromAI );
												}
											} else if (
												suggestedScore !== null &&
												suggestedScore !== undefined
											) {
												// Non-rubric mode: apply
												// the suggested overall score.
												setScore( suggestedScore );
												setHasChanges( true );
											}
										} }
									/>
								</>
							) }

						{ /* Rubric touchpoint — where the rubric panel lives
						    once Educator is active. Server-gated: present
						    only for admins with Educator inactive. */ }
						{ gradingTouchpoints[ 'rubric-panel' ] && (
							<>
								<Divider />
								<UpsellPrompt
									touchpoint={
										gradingTouchpoints[ 'rubric-panel' ]
									}
								/>
							</>
						) }

						{ /* Rubric Panel (Educator addon) */ }
						{ RubricPanel && educatorGrading?.rubric && (
							<>
								<Divider />
								<RubricPanel
									key={ rubricKey }
									rubricData={ educatorGrading.rubric }
									existingScores={
										rubricScores.length > 0
											? rubricScores
											: educatorGrading.existing_scores ||
											  []
									}
									onTotalChange={ ( total ) => {
										setScore( total );
										// The panel also reports its total once
										// on load, matching the saved grade.
										// Only a different total is an unsaved
										// change; marking the load as one made
										// the auto-save re-grade the submission.
										if (
											score === null ||
											score === undefined ||
											Math.abs( total - score ) > 0.001
										) {
											setHasChanges( true );
										}
									} }
									onScoresChange={ ( scores ) => {
										setRubricScores( scores );
										setHasChanges( true );
									} }
									disabled={ isReadOnly }
								/>
							</>
						) }

						{ /* Detection touchpoint — where the plagiarism panel
						    lives once Enterprise is active. Server-gated. */ }
						{ gradingTouchpoints[ 'plagiarism-panel' ] && (
							<>
								<Divider />
								<UpsellPrompt
									touchpoint={
										gradingTouchpoints[ 'plagiarism-panel' ]
									}
								/>
							</>
						) }

						{ /* Plagiarism Panel (Enterprise addon) */ }
						{ PlagiarismPanel && ! isReadOnly && (
							<>
								<Divider />
								<PlagiarismPanel
									submissionId={ submissionId }
									onInsertFeedback={ ( text ) => {
										setFeedback( ( prev ) =>
											prev ? prev + '\n\n' + text : text
										);
										setHasChanges( true );
									} }
								/>
							</>
						) }

						<Divider />

						{ /* Score Section */ }
						<div className="ppa-score-section">
							<label
								htmlFor="ppa-score-input"
								style={ {
									display: 'block',
									fontWeight: 600,
									marginBottom: 8,
								} }
							>
								{ __( 'Score', 'pressprimer-assignment' ) }
							</label>
							<Space align="center">
								<InputNumber
									id="ppa-score-input"
									value={ score }
									onChange={ ( val ) => {
										setScore( val );
										setHasChanges( true );
										if ( val === null || val === '' ) {
											setScoreWarning( '' );
										} else if (
											val < 0 ||
											val > assignment.max_points
										) {
											setScoreWarning(
												sprintf(
													/* translators: %d: maximum points */
													__(
														'Score must be between 0 and %d.',
														'pressprimer-assignment'
													),
													assignment.max_points
												)
											);
										} else {
											setScoreWarning( '' );
										}
									} }
									status={
										scoreWarning ? 'warning' : undefined
									}
									style={ { width: 120 } }
									size="large"
									disabled={ isReadOnly }
								/>
								<Text>
									/ { assignment.max_points }{ ' ' }
									{ __( 'points', 'pressprimer-assignment' ) }
								</Text>
								{ percentage !== null && (
									<Text type="secondary">
										({ percentage }%)
									</Text>
								) }
							</Space>
							{ scoreWarning && (
								<div style={ { marginTop: 4 } }>
									<Text
										type="warning"
										style={ {
											color: '#faad14',
											fontSize: 13,
										} }
									>
										{ scoreWarning }
									</Text>
								</div>
							) }

							{ /* Late penalty itemization (2.2): the stored
							    breakdown after grading, or a live preview of
							    the deduction that will apply before it. */ }
							{ ( () => {
								const stored = submission.late_penalty;
								const info = stored || lateStatus;

								if ( ! info ) {
									return null;
								}

								const tierLabel = sprintf(
									/* translators: %1$s: penalty percentage */
									__(
										'Late penalty: −%1$s%%',
										'pressprimer-assignment'
									),
									info.penalty_percent
								);

								const basisLabel =
									info.basis === 'raw_score'
										? __(
												'of the earned score',
												'pressprimer-assignment'
										  )
										: __(
												'of the maximum points',
												'pressprimer-assignment'
										  );

								let breakdown = null;

								if ( stored ) {
									breakdown = sprintf(
										/* translators: 1: raw score, 2: deduction, 3: final score */
										__(
											'Raw score %1$s − %2$s late deduction = %3$s final',
											'pressprimer-assignment'
										),
										stored.raw_score,
										stored.deduction,
										stored.final_score
									);
								} else if (
									score !== null &&
									score !== undefined
								) {
									const pct =
										parseFloat( info.penalty_percent ) || 0;
									const base =
										info.basis === 'raw_score'
											? score
											: assignment.max_points;
									const deduction = Math.min(
										Math.round( base * pct ) / 100,
										score
									);
									breakdown = sprintf(
										/* translators: 1: deduction preview, 2: final score preview */
										__(
											'Deduction preview: −%1$s → final %2$s (applied when the grade is saved)',
											'pressprimer-assignment'
										),
										deduction.toFixed( 2 ),
										( score - deduction ).toFixed( 2 )
									);
								} else {
									breakdown = __(
										'The deduction is applied automatically when the grade is saved.',
										'pressprimer-assignment'
									);
								}

								return (
									<div style={ { marginTop: 12 } }>
										<Alert
											type="warning"
											showIcon
											message={ sprintf(
												/* translators: %s: duration like "2 days, 4 hours" */
												__(
													'Submitted %s late',
													'pressprimer-assignment'
												),
												formatLateness(
													Number( info.late_minutes )
												)
											) }
											description={
												<>
													{ tierLabel } { basisLabel }
													<br />
													{ breakdown }
												</>
											}
										/>
									</div>
								);
							} )() }

							{ /* Quick Score Buttons */ }
							{ ! isReadOnly && (
								<div
									className="ppa-quick-scores"
									style={ { marginTop: 8 } }
								>
									{ quickScoreValues.map( ( val ) => {
										let shortcutKey = '';
										if (
											val === assignment.max_points &&
											val === 100
										) {
											shortcutKey = '0';
										} else if ( val <= 90 ) {
											shortcutKey = String( val / 10 );
										}
										return (
											<Tooltip
												key={ val }
												title={
													shortcutKey
														? sprintf(
																/* translators: %s: keyboard key */
																__(
																	'Press %s',
																	'pressprimer-assignment'
																),
																shortcutKey
														  )
														: undefined
												}
											>
												<Button
													size="small"
													type={
														score === val
															? 'primary'
															: 'default'
													}
													onClick={ () => {
														setScore( val );
														setHasChanges( true );
													} }
													style={ {
														marginRight: 4,
														marginBottom: 4,
													} }
												>
													{ val }
												</Button>
											</Tooltip>
										);
									} ) }
								</div>
							) }

							{ /* Pass/Fail Preview */ }
							{ scoreIsValid && (
								<div
									className="ppa-pass-preview"
									style={ { marginTop: 12 } }
								>
									{ passing ? (
										<Tag
											icon={ <CheckCircleOutlined /> }
											color="success"
										>
											{ sprintf(
												/* translators: %1$d: score percentage */
												__(
													'Passing (%1$d%%)',
													'pressprimer-assignment'
												),
												percentage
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
												String(
													assignment.passing_score
												)
											) }
										</Tag>
									) }
								</div>
							) }
						</div>

						<Divider />

						{ /* Feedback */ }
						<div className="ppa-feedback-section">
							<label
								htmlFor="ppa-feedback-input"
								style={ {
									display: 'block',
									fontWeight: 600,
									marginBottom: 8,
								} }
							>
								{ __( 'Feedback', 'pressprimer-assignment' ) }
							</label>
							<RichTextEditor
								id="ppa-feedback-input"
								value={ feedback }
								onChange={ ( html ) => {
									setFeedback( html );
									setHasChanges( true );
								} }
								placeholder={ __(
									'Enter feedback for the student…',
									'pressprimer-assignment'
								) }
								disabled={ isReadOnly }
								rows={ 8 }
							/>
						</div>

						<Divider />

						{ /* Bottom Actions */ }
						{ ! isReadOnly ? (
							<div className="ppa-grading-submit">
								<Space>
									<Button
										type="primary"
										icon={ <SaveOutlined /> }
										loading={ saving }
										onClick={ () => saveGrade() }
									>
										{ __(
											'Save',
											'pressprimer-assignment'
										) }
									</Button>
									<Button
										type="primary"
										icon={ <SendOutlined /> }
										onClick={ returnToStudent }
										disabled={ ! scoreIsValid }
										className="ppa-btn-return"
									>
										{ __(
											'Save & Return to Student',
											'pressprimer-assignment'
										) }
									</Button>
								</Space>
							</div>
						) : (
							<div className="ppa-returned-notice">
								<Tag
									color="green"
									icon={ <CheckCircleOutlined /> }
								>
									{ __(
										'This submission has been returned to the student.',
										'pressprimer-assignment'
									) }
								</Tag>
							</div>
						) }

						{ /* Keyboard Shortcuts Help */ }
						<div
							className="ppa-shortcuts-help"
							style={ {
								marginTop: 16,
								fontSize: 12,
								color: '#787c82',
							} }
						>
							<Text type="secondary" style={ { fontSize: 12 } }>
								{ __( 'Shortcuts:', 'pressprimer-assignment' ) }{ ' ' }
								J/K{ ' ' }
								{ __( 'navigate', 'pressprimer-assignment' ) },{ ' ' }
								1-9{ ' ' }
								{ __(
									'quick score',
									'pressprimer-assignment'
								) }
								, Ctrl+S{ ' ' }
								{ __( 'save', 'pressprimer-assignment' ) },{ ' ' }
								Ctrl+Enter{ ' ' }
								{ __(
									'save & next',
									'pressprimer-assignment'
								) }
								, Esc{ ' ' }
								{ __( 'close', 'pressprimer-assignment' ) }
							</Text>
						</div>
					</Card>
				</Col>
			</Row>
		</div>
	);
};

export default GradingForm;
