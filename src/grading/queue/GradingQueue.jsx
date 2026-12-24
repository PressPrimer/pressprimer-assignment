/**
 * The grading queue on the front-end dashboard
 *
 * wp-admin has its own list. This one shows a page of submissions with the
 * filters it's given. To change them it goes through nav.queue(), and the host
 * mounts the queue again with the new ones, so its address keeps them.
 *
 * @package
 * @since 3.0.0
 */

import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';
import { Alert, Button, Empty, Table, Tag } from 'antd';
import { getErrorMessage } from '../../shared/utils/errorMessage';
import { followLink } from '../followLink';
import { GradingProvider } from '../GradingContext';
import { STATUS_CONFIG } from '../status';
import QueueFilters, { QUEUE_STATUSES } from './QueueFilters';
import '../screens.css';

const PER_PAGE = 20;

/** Ant Design's colors for the tones of a row's tags. */
const TAG_COLORS = { warning: 'warning', error: 'error', success: 'success' };

/**
 * What the queue before this one leaves for it, because changing a filter
 * mounts a new one: where the keyboard focus was, and what to show until the
 * new answers are there.
 */
const carried = { focus: null, assignments: null, site: null };

/**
 * Leave out what isn't set, so that filters compare and travel well.
 *
 * @param {Object} filters Filters.
 * @return {Object} Those that are set.
 */
const onlySet = ( filters = {} ) =>
	Object.fromEntries(
		Object.entries( filters ).filter(
			( [ , value ] ) => ! [ undefined, null, '' ].includes( value )
		)
	);

/**
 * Grading queue
 *
 * @param {Object}   props                     Component props.
 * @param {Object}   [props.queueContext]      The filters: { assignmentId, status, search, order, page, extra }.
 * @param {string}   [props.surface]           'dashboard'.
 * @param {Object}   props.nav                 Where the queue goes: grade, gradeUrl and queue.
 * @param {Function} [props.getPopupContainer] Returns the element popups belong in.
 * @param {Object}   [props.theme]             Ant Design's theme.
 * @param {Function} [props.onError]           Called with { status, code } when the queue can't be loaded.
 */
const GradingQueue = ( {
	queueContext,
	surface = 'dashboard',
	nav,
	getPopupContainer,
	theme,
	onError,
} ) => {
	const [ result, setResult ] = useState( null );
	const [ error, setError ] = useState( null );
	const [ assignments, setAssignments ] = useState( carried.assignments );
	const [ site, setSite ] = useState( carried.site );
	const rootRef = useRef( null );

	// An address can hold anything.
	const filters = useMemo( () => {
		const { assignmentId, status, search, order, page, extra } =
			queueContext || {};

		return onlySet( {
			assignmentId: Number( assignmentId ) || undefined,
			status: QUEUE_STATUSES.includes( status ) ? status : undefined,
			search: search?.trim(),
			order: 'desc' === order?.toLowerCase() ? 'desc' : undefined,
			page: Number( page ) > 1 ? Math.floor( page ) : undefined,
			extra: onlySet( extra ),
		} );
	}, [ queueContext ] );

	useEffect( () => {
		let isCurrent = true;

		const load = ( page ) =>
			apiFetch( {
				path: addQueryArgs( '/ppa/v1/grading-queue', {
					...filters.extra,
					assignment_id: filters.assignmentId,
					status: filters.status,
					search: filters.search,
					order: filters.order?.toUpperCase(),
					page,
					per_page: PER_PAGE,
				} ),
			} );

		load( filters.page )
			// The page is gone once its last submissions are returned.
			.then( ( response ) =>
				response.pages > 0 && response.page > response.pages
					? load( response.pages )
					: response
			)
			.then(
				( response ) => {
					if ( isCurrent ) {
						carried.site = response.site;
						setSite( response.site );
						setResult( response );
					}
				},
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

		apiFetch( { path: '/ppa/v1/grading-queue/assignments' } ).then(
			( response ) => {
				if ( isCurrent ) {
					carried.assignments = response;
					setAssignments( response );
				}
			},
			// The queue works without this filter's choices.
			() => isCurrent && setAssignments( ( known ) => known || [] )
		);

		return () => {
			isCurrent = false;
		};
		// Once: other filters are a new screen.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	// Keep the keyboard focus where it was.
	useEffect( () => {
		const { focus } = carried;

		carried.focus = null;
		// Not from long ago: the host may not have mounted another queue then.
		if ( focus && Date.now() - focus.at < 3000 ) {
			const area = rootRef.current?.querySelector(
				`[data-queue-focus="${ focus.name }"]`
			);
			( area?.querySelector( 'input' ) || area )?.focus( {
				preventScroll: 'results' !== focus.name,
			} );
		}
	}, [] );

	const context = useMemo(
		() => ( {
			surface,
			nav,
			site,
			restNonce: apiFetch.nonceMiddleware?.nonce || '',
			getPopupContainer,
			theme,
		} ),
		[ surface, nav, site, getPopupContainer, theme ]
	);

	/**
	 * Show the queue with other filters.
	 *
	 * @param {Object} changes Filters to change. The page starts over without one.
	 * @param {string} focus   What gets the focus then: 'assignment', 'status', 'search' or 'results'.
	 */
	const change = ( changes, focus ) => {
		const next = onlySet( { ...filters, page: undefined, ...changes } );

		if ( JSON.stringify( next ) !== JSON.stringify( filters ) ) {
			carried.focus = { name: focus, at: Date.now() };
			nav.queue( next );
		}
	};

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

	const isFiltered = !! (
		filters.assignmentId ||
		filters.status ||
		filters.search ||
		Object.keys( filters.extra ).length
	);
	const clear = () =>
		change(
			{
				assignmentId: undefined,
				status: undefined,
				search: undefined,
				extra: {},
			},
			'results'
		);

	const columns = [
		{
			title: __( 'Student', 'pressprimer-assignment' ),
			dataIndex: 'student_name',
			render: ( name ) => <div className="ppa-queue-text">{ name }</div>,
		},
		{
			title: __( 'Assignment', 'pressprimer-assignment' ),
			dataIndex: 'assignment_title',
			render: ( title ) => (
				<div className="ppa-queue-text">{ title }</div>
			),
		},
		{
			title: __( 'Submitted', 'pressprimer-assignment' ),
			dataIndex: 'formatted_date',
			sorter: true,
			sortOrder: 'desc' === filters.order ? 'descend' : 'ascend',
			sortDirections: [ 'ascend', 'descend', 'ascend' ],
			showSorterTooltip: false,
		},
		{
			title: __( 'Attempt', 'pressprimer-assignment' ),
			dataIndex: 'submission_number',
		},
		{
			title: __( 'Status', 'pressprimer-assignment' ),
			dataIndex: 'status',
			render: ( status, { tags } ) => (
				<>
					<Tag color={ STATUS_CONFIG[ status ]?.color }>
						{ STATUS_CONFIG[ status ]?.label || status }
					</Tag>
					{ tags?.map( ( { key, label, tone } ) => (
						<Tag key={ key } color={ TAG_COLORS[ tone ] }>
							{ label }
						</Tag>
					) ) }
				</>
			),
		},
		{
			key: 'grade',
			fixed: 'right',
			title: (
				<span className="screen-reader-text">
					{ __( 'Actions', 'pressprimer-assignment' ) }
				</span>
			),
			render: ( { id, student_name: student } ) => (
				<Button
					type="link"
					href={ nav.gradeUrl( id, filters ) || undefined }
					onClick={ followLink( () =>
						nav.grade( id, { queueContext: filters } )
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

	const empty = isFiltered ? (
		<Empty
			description={ __(
				'No submissions match these filters.',
				'pressprimer-assignment'
			) }
		>
			<Button onClick={ clear }>
				{ __( 'Clear filters', 'pressprimer-assignment' ) }
			</Button>
		</Empty>
	) : (
		<Empty
			description={ __( 'Nothing to grade.', 'pressprimer-assignment' ) }
		/>
	);

	return (
		<GradingProvider value={ context }>
			<div
				className="ppa-grading-screen ppa-grading-queue"
				ref={ rootRef }
			>
				<QueueFilters
					filters={ filters }
					assignments={ assignments }
					onChange={ change }
					onClear={ isFiltered ? clear : null }
				/>
				<div
					className="ppa-queue-results"
					data-queue-focus="results"
					role="region"
					aria-label={ __(
						'Submissions to grade',
						'pressprimer-assignment'
					) }
					aria-busy={ ! result }
					tabIndex={ -1 }
				>
					<Table
						rowKey="id"
						columns={ columns }
						dataSource={ result?.items }
						loading={ ! result }
						scroll={ { x: 'max-content' } }
						locale={ { emptyText: result ? empty : ' ' } }
						pagination={ {
							current: result?.page,
							total: result?.total,
							pageSize: PER_PAGE,
							showSizeChanger: false,
							hideOnSinglePage: true,
						} }
						onChange={ ( { current }, _, { order }, { action } ) =>
							'sort' === action
								? change(
										{
											order:
												'descend' === order
													? 'desc'
													: undefined,
										},
										'results'
								  )
								: change(
										{
											page:
												current > 1
													? current
													: undefined,
										},
										'results'
								  )
						}
					/>
				</div>
			</div>
		</GradingProvider>
	);
};

export default GradingQueue;
