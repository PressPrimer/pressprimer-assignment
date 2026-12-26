/**
 * My Submissions screen
 *
 * `#/my-submissions/list/{status}/{assignment}/{page}` is the list, with 'all'
 * for no filter, and `#/my-submissions/{id}` a submission. See SubmissionView.
 *
 * @package
 * @since 3.0.0
 */

import {
	createElement,
	Fragment,
	useEffect,
	useId,
	useRef,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import type { ReactNode } from 'react';
import { useApi } from '../api';
import { NotLoaded, Skeleton, State } from '../components/states';
import SubmissionList, { getStatusLabel } from '../components/SubmissionList';
import type { ScreenProps, SubmissionPage, SubmissionStatus } from '../types';
import SubmissionView from './SubmissionView';

const STATUSES: SubmissionStatus[] = [ 'submitted', 'grading', 'returned' ];

interface Filters {
	/** Empty for all. */
	status: SubmissionStatus | '';
	/** 0 for all. */
	assignment: number;
	page: number;
}

/**
 * Read a number from the address.
 *
 * @param part Part of the route.
 * @return The number, or 0 for anything else.
 */
function readNumber( part?: string ): number {
	return part && /^\d{1,9}$/.test( part ) ? Number( part ) : 0;
}

function readFilters( [ , status, assignment, page ]: string[] ): Filters {
	return {
		status: STATUSES.find( ( value ) => value === status ) ?? '',
		assignment: readNumber( assignment ),
		page: readNumber( page ) || 1,
	};
}

function getRoute( { status, assignment, page }: Filters ): string {
	return status || assignment || page > 1
		? `my-submissions/list/${ status || 'all' }/${
				assignment || 'all'
		  }/${ page }`
		: 'my-submissions';
}

function getPath( { status, assignment, page }: Filters ): string {
	const query = new URLSearchParams( { page: String( page ) } );

	if ( status ) {
		query.set( 'status', status );
	}
	if ( assignment ) {
		query.set( 'assignment_id', String( assignment ) );
	}

	return `/ppa/v1/my-submissions?${ query }`;
}

/** Where "Back to My Submissions" goes: the list as it was last shown. */
let lastListRoute = 'my-submissions';

export default function MySubmissions( props: ScreenProps ) {
	const id = readNumber( props.route.subPath[ 0 ] );
	const firstId = useRef( id );
	const hasMoved = useRef( false );
	hasMoved.current = hasMoved.current || id !== firstId.current;

	// A new one for each submission, so nothing stays from the last.
	return id ? (
		<SubmissionView
			key={ id }
			{ ...props }
			id={ id }
			listRoute={ lastListRoute }
			moved={ hasMoved.current }
		/>
	) : (
		<List { ...props } moved={ hasMoved.current } />
	);
}

function List( {
	route,
	navigate,
	announce,
	moved,
}: ScreenProps & { moved: boolean } ) {
	const filters = readFilters( route.subPath );
	const { status, assignment, page } = filters;
	const { data, failed, loading, retry } = useApi< SubmissionPage >(
		getPath( filters )
	);
	const results = useRef< HTMLDivElement >( null );
	// What was last shown. Null until something is.
	const last = useRef< Filters | null >( null );

	const go = ( changes: Partial< Filters >, replace = false ) =>
		navigate( getRoute( { ...filters, page: 1, ...changes } ), {
			replace,
		} );

	// An old address: its page or assignment has gone.
	const isStale =
		!! data &&
		! loading &&
		( ( data.total_pages > 0 && page > data.total_pages ) ||
			( assignment > 0 &&
				! data.assignments.some( ( { id } ) => id === assignment ) ) );

	useEffect( () => {
		if ( isStale && data ) {
			go(
				data.total_pages > 0
					? { page: data.total_pages }
					: { assignment: 0 },
				true
			);
		}
	} );

	// Say what changed. After Previous or Next, also go to the new page's start.
	useEffect( () => {
		if ( ! data || loading || isStale ) {
			return;
		}

		if ( last.current ) {
			const message = sprintf(
				/* translators: %d: number of submissions */
				_n(
					'%d submission',
					'%d submissions',
					data.total,
					'pressprimer-assignment'
				),
				data.total
			);

			// A changed filter goes to the first page too, but keeps the focus.
			if (
				page !== last.current.page &&
				status === last.current.status &&
				assignment === last.current.assignment
			) {
				results.current?.focus();
			}

			announce(
				data.total_pages > 1
					? `${ message }. ${ getPageLabel( page, data ) }`
					: message
			);
		}

		// Back from a submission, whose link had the focus.
		if ( ! last.current && moved ) {
			results.current?.focus();
			announce( __( 'My Submissions', 'pressprimer-assignment' ) );
		}

		last.current = { status, assignment, page };
		lastListRoute = getRoute( last.current );
	}, [ data, loading, isStale, status, assignment, page, announce, moved ] );

	if ( failed && ! loading ) {
		return <NotLoaded onRetry={ retry } />;
	}

	if ( ! data || isStale ) {
		return <Skeleton />;
	}

	if ( data.assignments.length === 0 ) {
		return (
			<State
				message={ __(
					'You haven’t submitted any assignments yet.',
					'pressprimer-assignment'
				) }
			/>
		);
	}

	return (
		<>
			<div className="ppa-shell-filters">
				<Filter
					label={ __( 'Status', 'pressprimer-assignment' ) }
					value={ status }
					onChange={ ( value ) =>
						go( { status: value as Filters[ 'status' ] } )
					}
				>
					<option value="">
						{ __( 'All', 'pressprimer-assignment' ) }
					</option>
					{ STATUSES.map( ( value ) => (
						<option key={ value } value={ value }>
							{ getStatusLabel( value ) }
						</option>
					) ) }
				</Filter>
				<Filter
					label={ __( 'Assignment', 'pressprimer-assignment' ) }
					value={ assignment || '' }
					onChange={ ( value ) =>
						go( { assignment: Number( value ) } )
					}
				>
					<option value="">
						{ __( 'All assignments', 'pressprimer-assignment' ) }
					</option>
					{ data.assignments.map( ( { id, title } ) => (
						<option key={ id } value={ id }>
							{ title }
						</option>
					) ) }
				</Filter>
			</div>
			<div
				ref={ results }
				className="ppa-shell-results"
				tabIndex={ -1 }
				aria-busy={ loading }
			>
				{ data.items.length > 0 ? (
					<SubmissionList
						items={ data.items }
						label={ __(
							'My Submissions',
							'pressprimer-assignment'
						) }
					/>
				) : (
					<State
						message={ __(
							'No submissions match these filters.',
							'pressprimer-assignment'
						) }
					/>
				) }
			</div>
			{ data.total_pages > 1 && (
				<nav
					className="ppa-shell-pages"
					aria-label={ __( 'Pages', 'pressprimer-assignment' ) }
				>
					<button
						type="button"
						className="ppa-button ppa-button-secondary"
						disabled={ page <= 1 }
						onClick={ () => go( { page: page - 1 } ) }
					>
						{ __( 'Previous', 'pressprimer-assignment' ) }
					</button>
					<span>{ getPageLabel( page, data ) }</span>
					<button
						type="button"
						className="ppa-button ppa-button-secondary"
						disabled={ page >= data.total_pages }
						onClick={ () => go( { page: page + 1 } ) }
					>
						{ __( 'Next', 'pressprimer-assignment' ) }
					</button>
				</nav>
			) }
		</>
	);
}

function getPageLabel( page: number, data: SubmissionPage ): string {
	return sprintf(
		/* translators: 1: page number, 2: number of pages */
		__( 'Page %1$d of %2$d', 'pressprimer-assignment' ),
		page,
		data.total_pages
	);
}

function Filter( {
	label,
	value,
	onChange,
	children,
}: {
	label: string;
	value: string | number;
	onChange: ( value: string ) => void;
	children: ReactNode;
} ) {
	const id = useId();

	return (
		<div className="ppa-shell-field">
			<label htmlFor={ id }>{ label }</label>
			<select
				id={ id }
				value={ value }
				onChange={ ( event ) => onChange( event.target.value ) }
			>
				{ children }
			</select>
		</div>
	);
}
