/**
 * The grading queue on the front-end dashboard
 *
 * wp-admin has its own list. This one shows a page of submissions with the
 * filters it's given. To change them it goes through nav.queue().
 *
 * @package
 * @since 3.0.0
 */

import { useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';
import { Alert, Button, Empty, Table, Tag } from 'antd';
import { getErrorMessage } from '../../shared/utils/errorMessage';
import { followLink } from '../followLink';
import { STATUS_CONFIG } from '../status';

const PER_PAGE = 20;

/**
 * Grading queue
 *
 * @param {Object}   props                Component props.
 * @param {Object}   [props.queueContext] The filters: { assignmentId, status, search, order, page, extra }.
 * @param {Object}   props.nav            Where the queue goes: grade, gradeUrl and queue.
 * @param {Function} [props.onError]      Called with { status, code } when the queue can't be loaded.
 */
const GradingQueue = ( { queueContext = {}, nav, onError } ) => {
	const [ result, setResult ] = useState( null );
	const [ error, setError ] = useState( null );

	useEffect( () => {
		let isCurrent = true;

		apiFetch( {
			path: addQueryArgs( '/ppa/v1/grading-queue', {
				...queueContext.extra,
				assignment_id: queueContext.assignmentId,
				status: queueContext.status,
				search: queueContext.search,
				order: queueContext.order?.toUpperCase(),
				page: queueContext.page,
				per_page: PER_PAGE,
			} ),
		} ).then(
			( response ) => isCurrent && setResult( response ),
			( loadError ) => {
				if ( isCurrent ) {
					setError( loadError );
					onError?.( {
						status: loadError.data?.status || 0,
						code: loadError.code || '',
					} );
				}
			}
		);

		return () => {
			isCurrent = false;
		};
		// Once: other filters are a new screen.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	if ( error ) {
		return onError ? null : (
			<Alert
				type="error"
				showIcon
				message={ getErrorMessage(
					error,
					__(
						'The grading queue couldn’t be loaded.',
						'pressprimer-assignment'
					)
				) }
			/>
		);
	}

	const columns = [
		{
			title: __( 'Student', 'pressprimer-assignment' ),
			dataIndex: 'student_name',
		},
		{
			title: __( 'Assignment', 'pressprimer-assignment' ),
			dataIndex: 'assignment_title',
		},
		{
			title: __( 'Submitted', 'pressprimer-assignment' ),
			dataIndex: 'formatted_date',
		},
		{
			title: __( 'Attempt', 'pressprimer-assignment' ),
			dataIndex: 'submission_number',
		},
		{
			title: __( 'Status', 'pressprimer-assignment' ),
			dataIndex: 'status',
			render: ( status ) => (
				<Tag color={ STATUS_CONFIG[ status ]?.color }>
					{ STATUS_CONFIG[ status ]?.label || status }
				</Tag>
			),
		},
		{
			key: 'grade',
			title: (
				<span className="screen-reader-text">
					{ __( 'Actions', 'pressprimer-assignment' ) }
				</span>
			),
			render: ( { id, student_name: student } ) => (
				<Button
					type="link"
					href={ nav.gradeUrl( id, queueContext ) || undefined }
					onClick={ followLink( () =>
						nav.grade( id, { queueContext } )
					) }
					aria-label={ sprintf(
						/* translators: %s: student name or submission number */
						__( 'Grade %s', 'pressprimer-assignment' ),
						student
					) }
				>
					{ __( 'Grade', 'pressprimer-assignment' ) }
				</Button>
			),
		},
	];

	return (
		<div className="ppa-grading-queue">
			<Table
				rowKey="id"
				columns={ columns }
				dataSource={ result?.items }
				loading={ ! result }
				scroll={ { x: 'max-content' } }
				locale={ {
					emptyText: result ? (
						<Empty
							description={ __(
								'Nothing to grade.',
								'pressprimer-assignment'
							) }
						/>
					) : (
						' '
					),
				} }
				pagination={ {
					current: result?.page,
					total: result?.total,
					pageSize: PER_PAGE,
					showSizeChanger: false,
					hideOnSinglePage: true,
					onChange: ( page ) =>
						nav.queue( { ...queueContext, page } ),
				} }
			/>
		</div>
	);
};

export default GradingQueue;
