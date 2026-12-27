/**
 * Grading Form Component
 *
 * The main grading interface that displays a split-panel layout
 * with the document viewer on the left and the grading form on the right.
 * Handles the score or result, feedback, save/return actions, keyboard shortcuts,
 * and auto-save.
 *
 * @package
 * @since 1.0.0
 */

import {
	useState,
	useEffect,
	useCallback,
	useMemo,
	useRef,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import {
	Card,
	InputNumber,
	Button,
	Modal,
	Space,
	message,
	Tag,
	Tooltip,
	Typography,
	Divider,
	Alert,
	Avatar,
} from 'antd';
import {
	LeftOutlined,
	RightOutlined,
	SaveOutlined,
	EditOutlined,
	CheckCircleOutlined,
	CloseCircleOutlined,
	SendOutlined,
	ExpandOutlined,
	CompressOutlined,
} from '@ant-design/icons';
import { useAdjacent } from '../../grading/useAdjacent';
import { useGradingContext } from '../../grading/GradingContext';
import { emitGradeSaved } from '../../grading/events';
import GradingPanel from '../../grading/GradingPanel';
import GradingSlots from '../../grading/GradingSlots';
import { createGradeApi } from '../../grading/gradeApi';
import { getGradePreview, getRawScore } from '../../grading/gradePreview';
import { useGradingLayout } from '../../grading/layout';
import { getLegacyPanels } from '../../grading/legacyAddons';
import ResultPicker from '../../grading/ResultPicker';
import { findResult, getResultPreview, getScale } from '../../grading/results';
import { useHasSlot, useSlotHost } from '../../grading/slots';
import { STATUS_CONFIG } from '../../grading/status';
import AutoGradedTag from '../../grading/AutoGradedTag';
import SubmissionDocuments from '../../grading/SubmissionDocuments';
import { isField, useShortcuts } from '../../grading/useShortcuts';
import { useStickyTop } from '../../grading/useStickyTop';
import { PanelBoundary } from '../../shared/components/PanelBoundary';
import RichTextEditor from '../../shared/components/RichTextEditor';
import UpsellPrompt from '../../shared/components/UpsellPrompt';
import { useDirtyTracker } from '../../shared/utils/dirty';
import { getErrorMessage } from '../../shared/utils/errorMessage';
import { useRefState } from '../../shared/utils/useRefState';
import '../../grading/screens.css';

const { Title, Text, Paragraph } = Typography;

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
 * GradingForm component
 *
 * @param {Object}   props                 Component props.
 * @param {number}   props.submissionId    Submission ID.
 * @param {Object}   props.data            The screen's data.
 * @param {Function} props.onReload        Loads the screen again, as it was saved.
 * @param {Object}   [props.queueContext]  The queue's filters, for going back and to the next submission.
 * @param {Function} [props.onSaved]       Called with { submissionId, status, response } after a save.
 * @param {Function} [props.onDirtyChange] Called with true or false when unsaved changes appear or go.
 * @return {JSX.Element} Rendered component.
 */
const GradingForm = ( {
	submissionId,
	data,
	onReload,
	queueContext,
	onSaved,
	onDirtyChange,
} ) => {
	const { surface, nav } = useGradingContext();
	const { assignment, late_status: lateStatus } = data;
	// The results to choose from, or null for points.
	const scale = useMemo( () => getScale( assignment ), [ assignment ] );
	const {
		prev,
		next,
		reload: reloadAdjacent,
	} = useAdjacent(
		submissionId,
		assignment.id,
		queueContext,
		// The route doesn't know the queue's filters; the wp-admin page does.
		surface === 'admin' || ! queueContext ? data.queue : undefined
	);

	// Premium touchpoints, resolved by the server (empty for non-admins or
	// when the add-ons are active).
	const gradingTouchpoints = data.touchpoints || {};

	// Panels of 2.x add-ons, in wp-admin. A slot takes its panel's place.
	const legacy = useMemo( () => getLegacyPanels( surface ), [ surface ] );
	const hasSlot = useHasSlot();
	// Educator 2.x's rubrics only have points.
	const RubricPanel =
		! scale &&
		! hasSlot( 'grading.sidebar', 'educator-rubric' ) &&
		legacy.educator?.rubric &&
		legacy.RubricPanel;
	const AIGradingPanel =
		! hasSlot( 'grading.sidebar', 'school-ai-grading' ) &&
		legacy.AIGradingPanel;
	const ProofreadingPanel =
		! hasSlot( 'grading.document.after', 'school-proofreading' ) &&
		legacy.ProofreadingPanel;
	const PlagiarismPanel =
		! hasSlot( 'grading.sidebar', 'enterprise-plagiarism' ) &&
		legacy.PlagiarismPanel;
	const { educator: educatorGrading, school: schoolGrading } = legacy;

	const [ submission, setSubmission, getSubmission ] = useRefState(
		data.submission
	);
	const [ files, setFiles ] = useState( data.files );
	const [ saving, setSaving ] = useState( false );
	const [ hasChanges, setHasChanges ] = useState( false );
	const [ modal, modalHolder ] = Modal.useModal();
	const rootRef = useRef( null );
	const isDashboard = 'dashboard' === surface;
	const layout = useGradingLayout( isDashboard );
	useStickyTop( rootRef, surface );

	// Form state. grade() applies the late penalty on every save, so the
	// field takes the score before it.
	const [ score, setScore, getScore ] = useRefState( () =>
		getRawScore( data.submission )
	);
	const [ scoreWarning, setScoreWarning ] = useState( '' );
	const [ verdict, setVerdict, getVerdict ] = useRefState(
		() => findResult( scale, data.submission.verdict_key )?.key || null
	);
	// Results that add-ons suggest, by source.
	const [ suggestions, setSuggestions, getSuggestions ] = useRefState( {} );
	const resultPickerRef = useRef( null );
	const scoreRef = useRef( null );
	const [ feedback, setFeedback, getFeedback ] = useRefState(
		data.submission.feedback || ''
	);

	// Rubric grading state (Educator addon).
	const [ rubricScores, setRubricScores, getRubricScores ] = useRefState(
		[]
	);

	// Key counter to force RubricPanel remount when AI scores are applied.
	const [ rubricKey, setRubricKey ] = useState( 0 );

	// A returned grade is read-only until the grader chooses to change it.
	const [ isChanging, setIsChanging, getIsChanging ] = useRefState( false );
	const isReturned = submission.status === 'returned';
	const isReadOnly = isReturned && ! isChanging;
	const changeButtonRef = useRef( null );
	const wasChangingRef = useRef( false );

	const dirty = useDirtyTracker( ( isDirty ) => {
		setHasChanges( isDirty );
		onDirtyChange?.( isDirty );
	} );

	// Counts changes, so a save knows if there were more while it ran.
	const [ revision, setRevision, getRevision ] = useRefState( 0 );
	const markChanged = useCallback( () => {
		setRevision( getRevision() + 1 );
		dirty.markDirty();
	}, [ dirty, getRevision, setRevision ] );

	const feedbackEditorRef = useRef( null );

	/**
	 * Set the score as the grader's change.
	 *
	 * @param {number|null} value Score.
	 */
	const changeScore = useCallback(
		( value ) => {
			setScore( value );
			setScoreWarning(
				value !== null && ( value < 0 || value > assignment.max_points )
					? sprintf(
							/* translators: %d: maximum points */
							__(
								'Score must be between 0 and %d.',
								'pressprimer-assignment'
							),
							assignment.max_points
					  )
					: ''
			);
			markChanged();
		},
		[ assignment, markChanged, setScore ]
	);

	const changeVerdict = useCallback(
		( key ) => {
			setVerdict( key );
			markChanged();
		},
		[ markChanged, setVerdict ]
	);

	// Only the grader's choice is a change.
	const changeSuggestion = useCallback(
		( source, key ) => {
			const { [ source ]: current = null, ...others } = getSuggestions();

			if ( key !== current ) {
				setSuggestions(
					key ? { ...getSuggestions(), [ source ]: key } : others
				);
			}
		},
		[ getSuggestions, setSuggestions ]
	);

	const changeFeedback = useCallback(
		( html ) => {
			setFeedback( html );
			markChanged();
		},
		[ markChanged, setFeedback ]
	);

	// What add-ons can do with the grade. The same object every time.
	const grade = useMemo(
		() =>
			createGradeApi( {
				scale,
				getScore,
				changeScore,
				getVerdict,
				changeVerdict,
				changeSuggestion,
				getFeedback,
				changeFeedback,
				getSubmission,
				isLocked: () =>
					getSubmission().status === 'returned' && ! getIsChanging(),
				insertHtml: ( html, at ) =>
					feedbackEditorRef.current.insertAtCursor( html, at ),
			} ),
		[
			scale,
			getScore,
			changeScore,
			getVerdict,
			changeVerdict,
			changeSuggestion,
			getFeedback,
			changeFeedback,
			getSubmission,
			getIsChanging,
		]
	);
	const slotHost = useSlotHost( grade, markChanged );
	const slotProps = {
		host: slotHost,
		view: 'grade',
		data,
		submission,
		readOnly: isReadOnly,
	};
	const rubricService = slotHost.services.get( 'rubric' );
	const hasRubric = !! (
		RubricPanel ||
		( rubricService && rubricService.hasRubric !== false )
	);

	// Saving and returning never overlap, whatever starts them.
	const savingRef = useRef( false );

	// Active grading time tracking.
	const gradingTimeRef = useRef( {
		startedAt: null, // Timestamp when active tracking began.
		accumulated: 0, // Seconds accumulated since last save.
		isActive: true, // Whether the tab is visible/active.
	} );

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
	 * Save the grade, or save it and return it to the student.
	 *
	 * @param {boolean} isReturning Whether to return it.
	 * @return {boolean} Whether everything was saved.
	 */
	const submit = useCallback(
		async ( isReturning = false ) => {
			if ( savingRef.current ) {
				return false;
			}

			// The student already has this grade.
			const regrade = getSubmission().status === 'returned';
			const needsGrade = isReturning || regrade;

			// Without a score or a result, only the feedback is saved.
			const getStatus = () => {
				if ( needsGrade ) {
					return 'returned';
				}
				return ( scale ? getVerdict() : getScore() ) !== null
					? 'graded'
					: undefined;
			};
			const getContext = () => ( {
				submissionId,
				status: getStatus(),
				score: getScore(),
				verdict: getVerdict(),
				feedback: getFeedback(),
				regrade,
			} );
			let changedSlots = null;

			savingRef.current = true;
			setSaving( true );

			try {
				// These can still change the grade, or stop the save.
				await slotHost.beforeSave( getContext );

				const context = getContext();
				const {
					status,
					score: newScore,
					verdict: newVerdict,
					feedback: newFeedback,
				} = context;

				if ( scale && needsGrade && newVerdict === null ) {
					message.warning(
						regrade
							? __(
									'Choose a result before saving.',
									'pressprimer-assignment'
							  )
							: __(
									'Choose a result before returning.',
									'pressprimer-assignment'
							  )
					);
					resultPickerRef.current.focus();
					return false;
				}

				if ( ! scale && needsGrade && newScore === null ) {
					message.warning(
						regrade
							? __(
									'Please assign a score before saving.',
									'pressprimer-assignment'
							  )
							: __(
									'Please assign a score before returning.',
									'pressprimer-assignment'
							  )
					);
					return false;
				}

				// Prevent saving with an out-of-range score.
				if (
					newScore !== null &&
					( newScore < 0 || newScore > assignment.max_points )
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

				const extras = await slotHost.getExtras( context );
				const savedRevision = getRevision();
				changedSlots = slotHost.takeChanged();

				// Save rubric scores first if Educator 2.x provides them.
				if ( RubricPanel && getRubricScores().length > 0 ) {
					await apiFetch( {
						path: `/ppae/v1/submissions/${ submissionId }/rubric-scores`,
						method: 'PUT',
						data: { scores: getRubricScores() },
					} );
				}

				const response = await apiFetch( {
					path: `/ppa/v1/submissions/${ submissionId }`,
					method: 'PUT',
					data: {
						...( scale
							? { verdict: newVerdict }
							: { score: newScore } ),
						feedback: newFeedback,
						status,
						regrade: regrade || undefined,
						grading_time_seconds:
							getAndResetGradingTime() || undefined,
						extras,
					},
				} );

				if ( status ) {
					// The response has the score after any late penalty.
					setSubmission( {
						...getSubmission(),
						status,
						score: response.score,
						passed: response.passed,
						max_points_at_grading: response.max_points_at_grading,
						verdict_key: response.verdict_key,
						verdict_label: response.verdict_label,
						grade_display: response.grade_display,
						graded_by: response.graded_by,
						grader_name: response.grader_name,
						late_penalty: lateStatus
							? {
									...lateStatus,
									raw_score: newScore,
									deduction:
										Math.round(
											( newScore - response.score ) * 100
										) / 100,
									final_score: response.score,
							  }
							: null,
					} );
				}

				const failures = await slotHost.afterSave(
					{
						submissionId,
						status: getSubmission().status,
						response,
						regrade,
					},
					changedSlots
				);
				changedSlots = null;

				failures.forEach( ( { label, error } ) => {
					const text = sprintf(
						/* translators: %s: name of an add-on's panel */
						__(
							'Grade saved. %s couldn’t save its part.',
							'pressprimer-assignment'
						),
						label ||
							__( 'An add-on panel', 'pressprimer-assignment' )
					);
					message.error(
						error?.message ? `${ text } ${ error.message }` : text
					);
				} );

				// Returned work can't be changed, so nothing is left to save.
				if (
					isReturning ||
					( ! failures.length && savedRevision === getRevision() )
				) {
					dirty.markClean();
					setIsChanging( false );
				}

				emitGradeSaved( {
					submissionId,
					status: getSubmission().status,
					surface,
					regrade,
				} );
				onSaved?.( {
					submissionId,
					status: getSubmission().status,
					response,
				} );

				return ! failures.length;
			} catch ( saveError ) {
				if ( changedSlots ) {
					slotHost.keepChanged( changedSlots );
				}

				message.error(
					getErrorMessage(
						saveError || {},
						isReturning
							? __(
									'Failed to return submission.',
									'pressprimer-assignment'
							  )
							: __( 'Failed to save.', 'pressprimer-assignment' )
					)
				);
				return false;
			} finally {
				setSaving( false );
				savingRef.current = false;
			}
		},
		[
			submissionId,
			assignment,
			scale,
			lateStatus,
			surface,
			RubricPanel,
			slotHost,
			dirty,
			onSaved,
			getAndResetGradingTime,
			getFeedback,
			getRevision,
			getRubricScores,
			getScore,
			getSubmission,
			getVerdict,
			setIsChanging,
			setSubmission,
		]
	);

	/**
	 * Save the grade.
	 *
	 * @param {boolean} showMessage Whether to show a success message.
	 * @return {boolean} Whether the save succeeded.
	 */
	const saveGrade = useCallback(
		async ( showMessage = true ) => {
			const isRegrade = getSubmission().status === 'returned';

			// Nothing to tell the student.
			if ( isRegrade && ! dirty.isDirty() ) {
				return true;
			}

			const saved = await submit();

			if ( saved && showMessage ) {
				message.success(
					isRegrade
						? __( 'Grade updated.', 'pressprimer-assignment' )
						: __( 'Saved.', 'pressprimer-assignment' )
				);
			}
			return saved;
		},
		[ submit, dirty, getSubmission ]
	);

	/**
	 * Save the grade and return the submission to the student.
	 */
	const returnToStudent = async () => {
		if ( await submit( true ) ) {
			message.success(
				__( 'Returned to student.', 'pressprimer-assignment' )
			);
		}
	};

	/**
	 * Do something that drops unsaved changes, after asking if there are any.
	 *
	 * @param {Function} go     What to do.
	 * @param {string}   title  The question.
	 * @param {string}   okText The button that does it.
	 */
	const leave = async (
		go,
		title = __( 'Leave without saving?', 'pressprimer-assignment' ),
		okText = __( 'Leave', 'pressprimer-assignment' )
	) => {
		if (
			dirty.isDirty() &&
			! ( await modal.confirm( {
				title,
				content: __(
					'Your unsaved changes will be lost.',
					'pressprimer-assignment'
				),
				okText,
				okButtonProps: { danger: true },
				cancelText: __( 'Keep grading', 'pressprimer-assignment' ),
			} ) )
		) {
			return;
		}

		dirty.markClean();
		go();
	};

	// 2.x panels add plain text after the feedback.
	const insertLegacyFeedback = ( text ) =>
		grade.insertFeedback( text, { at: 'end' } );

	/**
	 * Apply School 2.x's AI suggestions.
	 *
	 * @param {Object}      suggestions                 Suggestions.
	 * @param {Object[]}    suggestions.criteria        For the rubric's criteria, if there is one.
	 * @param {string}      suggestions.overallFeedback Feedback, which replaces what's there.
	 * @param {number|null} suggestions.suggestedScore  Score without a rubric.
	 */
	const applyLegacySuggestions = ( {
		criteria,
		overallFeedback,
		suggestedScore,
	} ) => {
		if ( overallFeedback ) {
			changeFeedback( overallFeedback );
		}

		// Its other suggestions are in points.
		if ( scale ) {
			return;
		}

		if ( criteria?.length > 0 && rubricService ) {
			// Educator 3.0's rubric sets the score itself.
			rubricService.setScores( criteria );
		} else if ( criteria?.length > 0 && RubricPanel ) {
			const newScores = criteria.map( ( c ) => ( {
				criterion_id: c.criterion_id,
				level_id: c.suggested_level_id || null,
				points: c.suggested_points ?? null,
				feedback: c.feedback || '',
			} ) );
			const newIds = newScores.map( ( s ) => s.criterion_id );

			// Keep the grader's own scores for other criteria.
			setRubricScores( [
				...getRubricScores().filter(
					( s ) => ! newIds.includes( s.criterion_id )
				),
				...newScores,
			] );

			// Remount the panel, so it starts from these scores.
			setRubricKey( ( k ) => k + 1 );
			markChanged();

			const total = newScores.reduce(
				( sum, s ) => sum + ( s.points || 0 ),
				0
			);
			if ( total > 0 ) {
				changeScore( total );
			}
		} else if ( suggestedScore !== null && suggestedScore !== undefined ) {
			changeScore( suggestedScore );
		}
	};

	const goToQueue = () => leave( () => nav.queue( queueContext ) );
	const goToSubmission = ( id ) =>
		leave( () => nav.grade( id, { queueContext } ) );

	/**
	 * Lock a returned grade again, as it was.
	 */
	const cancelChange = () => {
		if ( ! dirty.isDirty() ) {
			setIsChanging( false );
			return;
		}

		// Add-ons' panels have changes of their own, so everything starts
		// again. 2.x panels read theirs from the wp-admin page.
		leave(
			() =>
				'admin' === surface
					? nav.grade( submissionId, { queueContext, replace: true } )
					: onReload(),
			__( 'Discard your changes?', 'pressprimer-assignment' ),
			__( 'Discard', 'pressprimer-assignment' )
		);
	};

	/**
	 * Save grade and navigate to next submission.
	 */
	const saveAndNext = async () => {
		if ( ! ( await saveGrade( false ) ) ) {
			return;
		}

		// Again, because someone else may have graded the next one.
		const result = await reloadAdjacent().catch( () => null );
		const nextId = result ? result.next : next;

		if ( nextId ) {
			goToSubmission( nextId );
		} else if ( result ) {
			message.info(
				__( 'No more submissions.', 'pressprimer-assignment' )
			);
		} else {
			message.warning(
				__(
					'The grade is saved, but the next submission couldn’t be found. Go back to the queue to continue.',
					'pressprimer-assignment'
				)
			);
		}
	};

	// "Change grade" and Cancel replace each other: keep the focus nearby.
	useEffect( () => {
		if ( wasChangingRef.current === isChanging ) {
			return;
		}

		wasChangingRef.current = isChanging;

		if ( ! isChanging ) {
			changeButtonRef.current?.focus();
		} else if ( scale ) {
			resultPickerRef.current.focus();
		} else {
			scoreRef.current.focus();
		}
	}, [ isChanging, scale ] );

	// Auto-save 30 seconds after the last change. Never a grade the student
	// already has: that would email them.
	useEffect( () => {
		if ( ! hasChanges || isReturned ) {
			return;
		}

		const timer = setTimeout( () => saveGrade( false ), 30000 );

		return () => clearTimeout( timer );
	}, [ hasChanges, isReturned, revision, saveGrade ] );

	// Ask before the page closes. The dashboard has its own guard.
	useEffect( () => {
		if ( ! hasChanges || surface !== 'admin' ) {
			return;
		}

		const askFirst = ( event ) => {
			if ( dirty.isDirty() ) {
				event.preventDefault();
				event.returnValue = true;
			}
		};

		window.addEventListener( 'beforeunload', askFirst );

		return () => window.removeEventListener( 'beforeunload', askFirst );
	}, [ hasChanges, surface, dirty ] );

	/**
	 * Handle a key pressed in the screen, or in the feedback editor.
	 *
	 * @param {Object} event Keyboard event.
	 */
	const handleKey = ( event ) => {
		const key = event.key?.toLowerCase();

		if ( event.ctrlKey || event.metaKey ) {
			// Save, or save and go to the next one.
			if ( key === 's' || key === 'enter' ) {
				event.preventDefault();
				if ( ! isReadOnly ) {
					( key === 's' ? saveGrade : saveAndNext )();
				}
			}
			return;
		}

		// Arrow keys choose among the results; the other keys aren't theirs.
		const isInPicker = !! event.target.closest?.( '.ppa-result-picker' );

		if ( event.altKey || ( isField( event.target ) && ! isInPicker ) ) {
			return;
		}

		if ( key === 'escape' ) {
			goToQueue();
		} else if ( key === 'j' && next ) {
			goToSubmission( next );
		} else if ( key === 'k' && prev ) {
			goToSubmission( prev );
		} else if ( ! isReadOnly && layout.grading && /^[0-9]$/.test( key ) ) {
			// Not while the grade is out of sight.
			if ( scale ) {
				const result = scale[ Number( key ) - 1 ];

				if ( result ) {
					grade.setVerdict( result.key );
				}
				if ( result && isInPicker ) {
					resultPickerRef.current.focus( result.key );
				}
				return;
			}

			// 1-9: 10 to 90 points. 0: the maximum.
			const quickScore = Number( key ) * 10 || assignment.max_points;

			if ( quickScore <= assignment.max_points ) {
				changeScore( quickScore );
			}
		}
	};

	useShortcuts( rootRef, handleKey );

	const preview = getGradePreview( {
		score,
		hasChanges,
		isReadOnly,
		submission,
		assignment,
		lateStatus,
	} );
	const toPercentage = ( points ) =>
		preview.isValid && preview.maxPoints > 0
			? Math.round( ( points / preview.maxPoints ) * 100 )
			: null;
	const percentage = toPercentage( score );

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
		<div
			className="ppa-grading-screen ppa-grading-interface"
			ref={ rootRef }
		>
			{ modalHolder }
			{ /* Header */ }
			<div className="ppa-grading-header">
				<div className="ppa-grading-header-left">
					<Button onClick={ goToQueue }>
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
					{ layout.focus && (
						<Text type="secondary">
							{ submission.student_name }
						</Text>
					) }
					{ isDashboard && STATUS_CONFIG[ submission.status ] && (
						<Tag
							color={ STATUS_CONFIG[ submission.status ].color }
							style={ { margin: 0 } }
						>
							{ STATUS_CONFIG[ submission.status ].label }
						</Tag>
					) }
					<AutoGradedTag submission={ submission } />
					<GradingSlots
						id="grading.header.actions"
						{ ...slotProps }
					/>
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
					<Space wrap>
						<Button
							onClick={ layout.toggleFocus }
							icon={
								layout.focus ? (
									<CompressOutlined />
								) : (
									<ExpandOutlined />
								)
							}
							size="small"
						>
							{ layout.focus
								? __(
										'Show grading panel',
										'pressprimer-assignment'
								  )
								: __(
										'Focus on document',
										'pressprimer-assignment'
								  ) }
						</Button>
						<Button
							disabled={ ! prev }
							onClick={ () => goToSubmission( prev ) }
							icon={ <LeftOutlined /> }
							size="small"
						>
							{ __( 'Prev', 'pressprimer-assignment' ) }
						</Button>
						<Button
							disabled={ ! next }
							onClick={ () => goToSubmission( next ) }
							size="small"
						>
							{ __( 'Next', 'pressprimer-assignment' ) }{ ' ' }
							<RightOutlined />
						</Button>
					</Space>
				</div>
			</div>

			{ /* Main Content - Split Panel */ }
			<div
				className={ `ppa-grading-main${
					layout.document && layout.grading ? ' is-split' : ''
				}` }
			>
				{ /* Document Panel (left) */ }
				<GradingPanel
					name="document"
					title={ __( 'Submission', 'pressprimer-assignment' ) }
					isCollapsible={ isDashboard }
					layout={ layout }
				>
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
						<SubmissionDocuments
							context="grading"
							submission={ submission }
							files={ files }
							onFilesChange={ setFiles }
							data={ data }
							services={ slotHost.viewerServices }
							readOnly={ isReadOnly }
							notice={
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
						/>

						<div className="ppa-grading-document-slots">
							<GradingSlots
								id="grading.document.after"
								{ ...slotProps }
							/>
						</div>

						{ /* Proofreading Panel (School 2.x) */ }
						{ ProofreadingPanel &&
							schoolGrading &&
							schoolGrading.aiCompatible !== false &&
							! isReadOnly && (
								<div style={ { padding: '0 16px 16px' } }>
									<PanelBoundary>
										<ProofreadingPanel
											submissionId={ submissionId }
											providerConfigured={
												!! schoolGrading.providerConfigured
											}
											onInsertFeedback={
												insertLegacyFeedback
											}
										/>
									</PanelBoundary>
								</div>
							) }
					</Card>
				</GradingPanel>

				{ /* Grading Panel (right) */ }
				<GradingPanel
					name="grading"
					title={ __( 'Grading', 'pressprimer-assignment' ) }
					isCollapsible={ isDashboard }
					layout={ layout }
				>
					<Card className="ppa-grading-form-card">
						{ /* Student Info */ }
						<div className="ppa-student-info">
							<Title level={ 5 } style={ { marginBottom: 4 } }>
								{ isDashboard && data.student.avatar_url && (
									<Avatar
										src={ data.student.avatar_url }
										alt=""
										style={ { marginInlineEnd: 8 } }
									/>
								) }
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
										style={ { marginInlineStart: 8 } }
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
									<Paragraph className="ppa-student-notes-text">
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
									className="ppa-grading-reference"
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
						{ ! hasRubric && (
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
											className="ppa-grading-reference"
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

						<GradingSlots
							id="grading.sidebar"
							before={ <Divider /> }
							{ ...slotProps }
						/>

						{ /* AI Grading Panel (School 2.x) */ }
						{ AIGradingPanel &&
							schoolGrading &&
							schoolGrading.aiCompatible !== false &&
							! isReadOnly && (
								<>
									<Divider />
									<PanelBoundary>
										<AIGradingPanel
											submissionId={ submissionId }
											hasRubric={ hasRubric }
											providerConfigured={
												!! schoolGrading.providerConfigured
											}
											aiAutoGrade={
												!! schoolGrading.aiAutoGrade
											}
											preloadedSuggestions={
												schoolGrading?.aiSuggestions ||
												null
											}
											onApplySuggestions={
												applyLegacySuggestions
											}
										/>
									</PanelBoundary>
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
						{ RubricPanel && (
							<>
								<Divider />
								<PanelBoundary>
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
											const previous = getScore();
											setScore( total );
											// The panel also reports its total once
											// on load, matching the saved grade.
											// Only a different total is an unsaved
											// change; marking the load as one made
											// the auto-save re-grade the submission.
											if (
												previous === null ||
												Math.abs( total - previous ) >
													0.001
											) {
												markChanged();
											}
										} }
										onScoresChange={ ( scores ) => {
											setRubricScores( scores );
											markChanged();
										} }
										disabled={ isReadOnly }
									/>
								</PanelBoundary>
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
								<PanelBoundary>
									<PlagiarismPanel
										submissionId={ submissionId }
										onInsertFeedback={
											insertLegacyFeedback
										}
									/>
								</PanelBoundary>
							</>
						) }

						<Divider />

						{ isChanging && (
							<Alert
								className="ppa-change-grade-notice"
								type="warning"
								showIcon
								message={
									data.regradeEmails
										? __(
												'The student already has this grade. Saving changes it and emails them.',
												'pressprimer-assignment'
										  )
										: __(
												'The student already has this grade. Saving changes it.',
												'pressprimer-assignment'
										  )
								}
							/>
						) }

						{ scale && (
							<ResultPicker
								ref={ resultPickerRef }
								scale={ scale }
								value={ verdict }
								onChange={ changeVerdict }
								suggestions={ suggestions }
								preview={ getResultPreview( {
									scale,
									verdict,
									hasChanges,
									isReadOnly,
									submission,
								} ) }
								disabled={ isReadOnly }
							/>
						) }

						{ /* Score Section */ }
						{ ! scale && (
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
								<Space align="center" wrap>
									<InputNumber
										id="ppa-score-input"
										ref={ scoreRef }
										value={ score }
										onChange={ changeScore }
										status={
											scoreWarning ? 'warning' : undefined
										}
										style={ { width: 120 } }
										size="large"
										disabled={ isReadOnly }
									/>
									<Text>
										/ { preview.maxPoints }{ ' ' }
										{ __(
											'points',
											'pressprimer-assignment'
										) }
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

								{ /* Late penalty itemization (2.2): the saved
							    breakdown after grading, or a live preview of
							    the deduction that will apply before it. */ }
								{ ( () => {
									const info = preview.late;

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

									if ( info.isSaved ) {
										breakdown = sprintf(
											/* translators: 1: raw score, 2: deduction, 3: final score */
											__(
												'Raw score %1$s − %2$s late deduction = %3$s final',
												'pressprimer-assignment'
											),
											info.raw_score,
											info.deduction,
											info.final_score
										);
									} else if ( preview.isValid ) {
										breakdown = sprintf(
											/* translators: 1: deduction preview, 2: final score preview */
											__(
												'Deduction preview: −%1$s → final %2$s (applied when the grade is saved)',
												'pressprimer-assignment'
											),
											info.deduction.toFixed( 2 ),
											info.final_score.toFixed( 2 )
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
														Number(
															info.late_minutes
														)
													)
												) }
												description={
													<>
														{ tierLabel }{ ' ' }
														{ basisLabel }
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
												shortcutKey = String(
													val / 10
												);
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
															changeScore( val );
														} }
														style={ {
															marginInlineEnd: 4,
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
								{ preview.isValid && (
									<div
										className="ppa-pass-preview"
										style={ { marginTop: 12 } }
									>
										{ preview.passed ? (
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
													toPercentage(
														preview.finalScore
													)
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
						) }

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
							<GradingSlots
								id="grading.feedback.tools"
								{ ...slotProps }
							/>
							<RichTextEditor
								id="ppa-feedback-input"
								value={ feedback }
								ref={ feedbackEditorRef }
								onChange={ changeFeedback }
								onKeyDown={ handleKey }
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
						{ isChanging && (
							<div className="ppa-grading-submit">
								<Space wrap>
									<Button
										type="primary"
										icon={ <SaveOutlined /> }
										loading={ saving }
										disabled={ ! hasChanges }
										onClick={ () => saveGrade() }
									>
										{ __(
											'Save changes',
											'pressprimer-assignment'
										) }
									</Button>
									<Button
										disabled={ saving }
										onClick={ cancelChange }
									>
										{ __(
											'Cancel',
											'pressprimer-assignment'
										) }
									</Button>
								</Space>
							</div>
						) }
						{ ! isReturned && (
							<div className="ppa-grading-submit">
								<Space wrap>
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
										disabled={
											saving ||
											( ! scale && ! preview.isValid )
										}
										className="ppa-btn-return"
									>
										{ __(
											'Save & Return to Student',
											'pressprimer-assignment'
										) }
									</Button>
								</Space>
							</div>
						) }
						{ isReadOnly && (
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
								<Button
									ref={ changeButtonRef }
									icon={ <EditOutlined /> }
									onClick={ () => setIsChanging( true ) }
								>
									{ __(
										'Change grade',
										'pressprimer-assignment'
									) }
								</Button>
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
								{ scale ? `1-${ scale.length }` : '1-9' }{ ' ' }
								{ scale
									? __(
											'choose a result',
											'pressprimer-assignment'
									  )
									: __(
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
				</GradingPanel>
			</div>
		</div>
	);
};

export default GradingForm;
