/**
 * The learner's submissions: a table, or cards where the dashboard is narrow
 *
 * @package
 * @since 3.0.0
 */

// The roles look redundant, but as cards the table's parts aren't shown as a
// table, and some browsers then drop them.
/* eslint-disable jsx-a11y/no-redundant-roles, jsx-a11y/no-interactive-element-to-noninteractive-role */

import { createElement, Fragment } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import type { SubmissionItem, SubmissionStatus } from '../types';

/**
 * Get the name of a status.
 *
 * @param status Status.
 * @return Name.
 */
export function getStatusLabel( status: SubmissionStatus ): string {
	switch ( status ) {
		case 'returned':
			return __( 'Returned', 'pressprimer-assignment' );
		case 'grading':
			return __( 'Being graded', 'pressprimer-assignment' );
		default:
			return __( 'Submitted', 'pressprimer-assignment' );
	}
}

export default function SubmissionList( {
	items,
	label,
}: {
	items: SubmissionItem[];
	/** What the table holds, for screen readers. */
	label: string;
} ) {
	const columns = {
		assignment: __( 'Assignment', 'pressprimer-assignment' ),
		submitted: __( 'Submitted', 'pressprimer-assignment' ),
		status: __( 'Status', 'pressprimer-assignment' ),
		grade: __( 'Grade', 'pressprimer-assignment' ),
	};

	return (
		<table
			className="ppa-shell-submissions"
			role="table"
			aria-label={ label }
		>
			<thead role="rowgroup">
				<tr role="row">
					{ Object.values( columns ).map( ( column ) => (
						<th key={ column } role="columnheader" scope="col">
							{ column }
						</th>
					) ) }
				</tr>
			</thead>
			<tbody role="rowgroup">
				{ items.map( ( item ) => (
					<tr key={ item.id } role="row">
						<td role="cell" className="ppa-shell-submission-title">
							<a href={ `#/my-submissions/${ item.id }` }>
								<bdi>{ item.assignment_title }</bdi>
							</a>
							<span className="ppa-shell-submission-attempt">
								{ sprintf(
									/* translators: %d: number of the attempt, 1 for the first submission */
									__(
										'Attempt %d',
										'pressprimer-assignment'
									),
									item.submission_number
								) }
							</span>
						</td>
						<td role="cell" data-label={ columns.submitted }>
							{ item.submitted_display }
						</td>
						<td role="cell" data-label={ columns.status }>
							<span
								className={ `ppa-status-badge ppa-status-${ item.status }` }
							>
								{ getStatusLabel( item.status ) }
							</span>
						</td>
						<td
							role="cell"
							data-label={ columns.grade }
							className={
								item.grade ? undefined : 'ppa-shell-no-grade'
							}
						>
							{ item.grade ? (
								// Without this, '85 / 100' reads '100 / 85' right to left.
								<bdi>{ item.grade.grade_display }</bdi>
							) : (
								<>
									<span aria-hidden="true">–</span>
									<span className="screen-reader-text">
										{ __(
											'No grade yet',
											'pressprimer-assignment'
										) }
									</span>
								</>
							) }
						</td>
					</tr>
				) ) }
			</tbody>
		</table>
	);
}
