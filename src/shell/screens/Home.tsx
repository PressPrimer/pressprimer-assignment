/**
 * Home screen
 *
 * Built into the dashboard's own script, so its translations cover it.
 *
 * @package
 * @since 3.0.0
 */

import { createElement, Fragment } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { fetchSummary, useApi } from '../api';
import ErrorBoundary from '../components/ErrorBoundary';
import Section from '../components/Section';
import { NotLoaded, Skeleton, State } from '../components/states';
import SubmissionList from '../components/SubmissionList';
import { getHomeCards, useRegistry } from '../registry';
import type { ScreenProps, SubmissionSummary } from '../types';

export default function Home( { user, navigate }: ScreenProps ) {
	useRegistry();
	const { data, failed, retry } = useApi< SubmissionSummary >(
		'/ppa/v1/my-submissions/summary',
		fetchSummary
	);
	const cards = getHomeCards();
	const returned = data?.returned_since ?? 0;
	const greeting = data?.recent.length
		? sprintf(
				/* translators: %s: the learner's name */
				__( 'Welcome back, %s.', 'pressprimer-assignment' ),
				user.name
		  )
		: sprintf(
				/* translators: %s: the learner's name */
				__( 'Welcome, %s.', 'pressprimer-assignment' ),
				user.name
		  );
	const title = __( 'Recent activity', 'pressprimer-assignment' );

	return (
		<>
			<p className="ppa-shell-greeting">
				{ ( data || failed ) && greeting }
			</p>
			{ returned > 0 && (
				<p className="ppa-shell-notice">
					{ sprintf(
						/* translators: %d: number of assignments */
						_n(
							'%d assignment was returned to you.',
							'%d assignments were returned to you.',
							returned,
							'pressprimer-assignment'
						),
						returned
					) }{ ' ' }
					<a href="#/my-submissions/list/returned/all/1">
						{ __( 'See returned work', 'pressprimer-assignment' ) }
					</a>
				</p>
			) }
			{ cards.length > 0 && (
				<div className="ppa-shell-cards">
					{ cards.map( ( { id, component: Card } ) => (
						<ErrorBoundary key={ id }>
							<Card user={ user } navigate={ navigate } />
						</ErrorBoundary>
					) ) }
				</div>
			) }
			<Section
				id="recent"
				title={ title }
				actions={
					!! data?.recent.length && (
						<a href="#/my-submissions">
							{ __( 'View all', 'pressprimer-assignment' ) }
						</a>
					)
				}
			>
				{ failed && <NotLoaded onRetry={ retry } /> }
				{ ! failed && ! data && <Skeleton /> }
				{ data && data.recent.length > 0 && (
					<SubmissionList items={ data.recent } label={ title } />
				) }
				{ data?.recent.length === 0 && (
					<State
						message={ __(
							'You haven’t submitted any assignments yet.',
							'pressprimer-assignment'
						) }
					/>
				) }
			</Section>
		</>
	);
}
