/**
 * One of the learner's submissions, `#/my-submissions/{id}`
 *
 * @package
 * @since 3.0.0
 */

import {
	createElement,
	Fragment,
	useEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useApi } from '../api';
import FileList from '../components/FileList';
import Section from '../components/Section';
import { NotLoaded, Skeleton, State } from '../components/states';
import SubmissionList, { getStatusLabel } from '../components/SubmissionList';
import SubmittedDocument from '../components/SubmittedDocument';
import type { ScreenProps, SubmissionDetails, SubmissionGrade } from '../types';

interface SubmissionViewProps extends ScreenProps {
	id: number;
	/** Route of the list the learner came from. */
	listRoute: string;
	/** Whether the learner came from elsewhere on this screen. */
	moved: boolean;
}

export default function SubmissionView( {
	id,
	listRoute,
	moved,
	announce,
	theme,
	getPopupContainer,
}: SubmissionViewProps ) {
	const { data, error, retry } = useApi< SubmissionDetails >(
		`/ppa/v1/my-submissions/${ id }`
	);
	const heading = useRef< HTMLHeadingElement >( null );
	const title = data?.assignment_title;

	useEffect( () => {
		if ( title && moved ) {
			heading.current?.focus();
			announce( title );
		}
	}, [ title, moved, announce ] );

	useEffect( () => {
		if ( ! title ) {
			return;
		}

		const screenTitle = document.title;
		const newTitle = sprintf(
			/* translators: 1: assignment title, 2: dashboard screen and site name. For the browser tab. */
			__( '%1$s – %2$s', 'pressprimer-assignment' ),
			title,
			screenTitle
		);
		document.title = newTitle;

		return () => {
			// Unless something else has set it since.
			if ( document.title === newTitle ) {
				document.title = screenTitle;
			}
		};
	}, [ title ] );

	const backLabel = __( 'Back to My Submissions', 'pressprimer-assignment' );

	if ( error?.data?.status === 404 ) {
		return (
			<State
				role="alert"
				message={ __(
					'This submission isn’t available.',
					'pressprimer-assignment'
				) }
			>
				<a
					className="ppa-button ppa-button-secondary"
					href={ `#/${ listRoute }` }
				>
					{ backLabel }
				</a>
			</State>
		);
	}

	return (
		<>
			<p className="ppa-shell-back">
				<a href={ `#/${ listRoute }` }>{ backLabel }</a>
			</p>
			{ error && <NotLoaded onRetry={ retry } /> }
			{ ! error && ! data && <Skeleton /> }
			{ data && (
				<>
					<div className="ppa-shell-section-header">
						<h2
							ref={ heading }
							className="ppa-shell-section-title"
							tabIndex={ -1 }
						>
							<bdi>{ data.assignment_title }</bdi>
						</h2>
						{ data.assignment_url && (
							<div className="ppa-shell-section-actions">
								<a href={ data.assignment_url }>
									{ __(
										'Open assignment',
										'pressprimer-assignment'
									) }
								</a>
							</div>
						) }
					</div>
					<Summary submission={ data } />
					{ data.grade && <Grade grade={ data.grade } /> }
					<Resubmit submission={ data } />
					<Work
						submission={ data }
						theme={ theme }
						getPopupContainer={ getPopupContainer }
					/>
					{ data.previous.length > 0 && (
						<Section
							id="previous"
							title={ __(
								'Previous attempts',
								'pressprimer-assignment'
							) }
						>
							<SubmissionList
								items={ data.previous }
								label={ __(
									'Previous attempts',
									'pressprimer-assignment'
								) }
							/>
						</Section>
					) }
				</>
			) }
		</>
	);
}

function Summary( { submission }: { submission: SubmissionDetails } ) {
	return (
		<ul className="ppa-shell-summary">
			<li>
				<span
					className={ `ppa-status-badge ppa-status-${ submission.status }` }
				>
					{ getStatusLabel( submission.status ) }
				</span>
			</li>
			<li>
				{ sprintf(
					/* translators: %d: number of the attempt, 1 for the first submission */
					__( 'Attempt %d', 'pressprimer-assignment' ),
					submission.submission_number
				) }
			</li>
			<li>
				{ sprintf(
					/* translators: %s: date and time */
					__( 'Submitted %s', 'pressprimer-assignment' ),
					submission.submitted_display
				) }
			</li>
			{ submission.is_late && (
				<li>
					<span className="ppa-status-badge ppa-status-grading">
						{ __( 'Late', 'pressprimer-assignment' ) }
					</span>
				</li>
			) }
		</ul>
	);
}

function getGradeClass( grade: SubmissionGrade ): string {
	if ( grade.passed ) {
		return 'ppa-grade-passed';
	}

	// A result such as "Not yet" isn't a failure.
	return grade.is_result ? 'ppa-grade-not-yet' : 'ppa-grade-failed';
}

function getGradedBy( grade: SubmissionGrade ): string {
	if ( grade.graded_by === 'ai' ) {
		return sprintf(
			/* translators: %s: date the submission was graded */
			__( 'Graded automatically on %s', 'pressprimer-assignment' ),
			grade.graded_display
		);
	}

	if ( grade.grader_name ) {
		return sprintf(
			/* translators: %1$s: grader's display name, %2$s: date the submission was graded */
			__( 'Graded by %1$s on %2$s', 'pressprimer-assignment' ),
			grade.grader_name,
			grade.graded_display
		);
	}

	return sprintf(
		/* translators: %s: date the submission was graded */
		__( 'Graded on %s', 'pressprimer-assignment' ),
		grade.graded_display
	);
}

// The server cleans all HTML here with wp_kses_post().
function Grade( { grade }: { grade: SubmissionGrade } ) {
	return (
		<Section
			id="grade"
			title={ __( 'Grade and feedback', 'pressprimer-assignment' ) }
		>
			<div
				className={ `ppa-grade-display${
					grade.passed === null ? '' : ' ' + getGradeClass( grade )
				}` }
			>
				{ /* Add-ons' headings below are h4, as on the assignment page. */ }
				<h3 className="screen-reader-text">
					{ __( 'Your Grade', 'pressprimer-assignment' ) }
				</h3>
				<div className="ppa-grade-score">
					<bdi>{ grade.grade_display }</bdi>
				</div>
				{ grade.description && (
					<div className="ppa-grade-description">
						{ grade.description }
					</div>
				) }
				{ ! grade.is_result && grade.passed !== null && (
					<div className="ppa-shell-passed">
						{ grade.passed
							? __( 'Passed', 'pressprimer-assignment' )
							: __( 'Did Not Pass', 'pressprimer-assignment' ) }
					</div>
				) }
			</div>
			{ grade.after_grade_html && (
				<div
					className="ppa-shell-after-grade"
					dangerouslySetInnerHTML={ {
						__html: grade.after_grade_html,
					} }
				/>
			) }
			{ grade.feedback && (
				<div className="ppa-feedback">
					<h3 className="ppa-feedback-heading">
						{ grade.graded_by === 'ai'
							? __( 'Feedback', 'pressprimer-assignment' )
							: __(
									'Instructor Feedback',
									'pressprimer-assignment'
							  ) }
					</h3>
					<div
						className="ppa-feedback-content"
						dangerouslySetInnerHTML={ { __html: grade.feedback } }
					/>
				</div>
			) }
			{ grade.graded_display && (
				<p className="ppa-form-hint">{ getGradedBy( grade ) }</p>
			) }
		</Section>
	);
}

function Resubmit( { submission }: { submission: SubmissionDetails } ) {
	const { allowed, remaining } = submission.resubmit;

	if ( ! allowed ) {
		return null;
	}

	return (
		<div className="ppa-shell-resubmit">
			<p>
				{ remaining === null
					? __(
							'You can submit this assignment again.',
							'pressprimer-assignment'
					  )
					: sprintf(
							/* translators: %d: number of times */
							_n(
								'You can submit this assignment %d more time.',
								'You can submit this assignment %d more times.',
								remaining,
								'pressprimer-assignment'
							),
							remaining
					  ) }{ ' ' }
				{ ! submission.assignment_url &&
					__(
						'Open the assignment from your course to submit again.',
						'pressprimer-assignment'
					) }
			</p>
			{ submission.assignment_url && (
				<a
					className="ppa-button ppa-button-primary"
					href={ submission.assignment_url }
				>
					{ __( 'Submit again', 'pressprimer-assignment' ) }
				</a>
			) }
		</div>
	);
}

function Work( {
	submission,
	theme,
	getPopupContainer,
}: { submission: SubmissionDetails } & Pick<
	ScreenProps,
	'theme' | 'getPopupContainer'
> ) {
	const [ documentShown, setDocumentShown ] = useState( false );
	const { text, files, files_removed: removed } = submission;

	return (
		<Section
			id="work"
			title={ __( 'Your submission', 'pressprimer-assignment' ) }
		>
			{ /* The document has the text too. */ }
			{ text && ! documentShown && (
				<>
					<div
						className="ppa-submitted-text-content"
						dangerouslySetInnerHTML={ { __html: text.html } }
					/>
					<p className="ppa-form-hint">
						{ sprintf(
							/* translators: %s: number of words */
							_n(
								'%s word',
								'%s words',
								text.word_count,
								'pressprimer-assignment'
							),
							text.word_count.toLocaleString()
						) }
					</p>
				</>
			) }
			{ files.length > 0 && <FileList files={ files } /> }
			{ removed && (
				<p className="ppa-form-hint">
					{ removed.date
						? sprintf(
								/* translators: %s: date the files were removed */
								__(
									'Files attached to this submission were removed by automated data cleanup on %s. Your grade and feedback are preserved.',
									'pressprimer-assignment'
								),
								removed.date
						  )
						: __(
								'Files attached to this submission were removed by automated data cleanup. Your grade and feedback are preserved.',
								'pressprimer-assignment'
						  ) }
				</p>
			) }
			{ submission.show_document && (
				<SubmittedDocument
					submission={ submission }
					theme={ theme }
					getPopupContainer={ getPopupContainer }
					onShow={ () => setDocumentShown( true ) }
				/>
			) }
			{ submission.student_notes && (
				<div className="ppa-feedback">
					<h3 className="ppa-feedback-heading">
						{ __( 'Your Notes', 'pressprimer-assignment' ) }
					</h3>
					<div className="ppa-feedback-content ppa-shell-notes">
						{ submission.student_notes }
					</div>
				</div>
			) }
		</Section>
	);
}
