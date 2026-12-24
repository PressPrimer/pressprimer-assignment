/**
 * The filters above the dashboard's grading queue
 *
 * @package
 * @since 3.0.0
 */

import { __, sprintf } from '@wordpress/i18n';
import { Button, Input, Select } from 'antd';
import { PanelBoundary } from '../../shared/components/PanelBoundary';
import { useGradingContext } from '../GradingContext';
import { useVisibleSlots } from '../slots';
import { STATUS_CONFIG } from '../status';

/** Returned work isn't in the queue. */
export const QUEUE_STATUSES = [ 'submitted', 'grading', 'graded' ];

/**
 * Add-ons' filters, in the 'grading.queue.filters' slot
 *
 * @param {Object}   props          Component props.
 * @param {Object}   props.filters  The queue's filters.
 * @param {Function} props.onChange Changes them.
 */
const AddonFilters = ( { filters, onChange } ) => {
	const { surface, nav, getPopupContainer, theme, restNonce } =
		useGradingContext();
	const context = { view: 'queue', surface, queueContext: filters };

	return useVisibleSlots( 'grading.queue.filters', context ).map( ( def ) => (
		<div
			key={ def.uid }
			className="ppa-queue-filter ppa-grading-slot"
			data-slot={ def.id }
			data-queue-focus={ def.id }
		>
			<PanelBoundary>
				<def.Component
					{ ...context }
					nav={ nav }
					getPopupContainer={ getPopupContainer }
					theme={ theme }
					restNonce={ restNonce }
					extra={ filters.extra }
					setExtra={ ( changes ) =>
						onChange(
							{
								extra: Object.fromEntries(
									Object.entries( {
										...filters.extra,
										...changes,
									} ).filter(
										( [ , value ] ) =>
											! [ undefined, null, '' ].includes(
												value
											)
									)
								),
							},
							def.id
						)
					}
				/>
			</PanelBoundary>
		</div>
	) );
};

/**
 * Queue filters
 *
 * @param {Object}        props             Component props.
 * @param {Object}        props.filters     The queue's filters.
 * @param {Object[]|null} props.assignments { id, title } to choose from. Null while they load.
 * @param {Function}      props.onChange    Gets the filters to change, and which control changed them.
 * @param {Function|null} props.onClear     Clears them. Null when none is set.
 */
const QueueFilters = ( { filters, assignments, onChange, onClear } ) => {
	const { site } = useGradingContext();
	const { assignmentId } = filters;
	const options = ( assignments || [] ).map( ( { id, title } ) => ( {
		value: id,
		label: title,
	} ) );

	// From an old address, or while the list loads.
	if ( assignmentId && ! options.some( ( o ) => o.value === assignmentId ) ) {
		options.unshift( {
			value: assignmentId,
			label: assignments
				? sprintf(
						/* translators: %d: assignment ID */
						__( 'Assignment #%d', 'pressprimer-assignment' ),
						assignmentId
				  )
				: __( 'Loading…', 'pressprimer-assignment' ),
		} );
	}

	return (
		<div
			className="ppa-queue-filters"
			role="search"
			aria-label={ __(
				'Filter the grading queue',
				'pressprimer-assignment'
			) }
		>
			<div className="ppa-queue-filter" data-queue-focus="assignment">
				<Select
					aria-label={ __( 'Assignment', 'pressprimer-assignment' ) }
					value={ assignmentId || 0 }
					options={ [
						{
							value: 0,
							label: __(
								'All assignments',
								'pressprimer-assignment'
							),
						},
						...options,
					] }
					loading={ ! assignments }
					showSearch
					optionFilterProp="label"
					popupMatchSelectWidth={ false }
					classNames={ { popup: { root: 'ppa-queue-menu' } } }
					onChange={ ( value ) =>
						onChange(
							{ assignmentId: value || undefined },
							'assignment'
						)
					}
				/>
			</div>
			<div
				className="ppa-queue-filter is-short"
				data-queue-focus="status"
			>
				<Select
					aria-label={ __( 'Status', 'pressprimer-assignment' ) }
					value={ filters.status || '' }
					options={ [
						{
							value: '',
							label: __(
								'All statuses',
								'pressprimer-assignment'
							),
						},
						...QUEUE_STATUSES.map( ( value ) => ( {
							value,
							label: STATUS_CONFIG[ value ].label,
						} ) ),
					] }
					onChange={ ( value ) =>
						onChange( { status: value || undefined }, 'status' )
					}
				/>
			</div>
			{ /* A slot's capability can't be checked without this. */ }
			{ site && (
				<AddonFilters filters={ filters } onChange={ onChange } />
			) }
			<div className="ppa-queue-filter" data-queue-focus="search">
				<Input.Search
					aria-label={ __(
						'Search students',
						'pressprimer-assignment'
					) }
					placeholder={ __(
						'Search students',
						'pressprimer-assignment'
					) }
					defaultValue={ filters.search }
					allowClear
					onSearch={ ( value ) =>
						onChange(
							{ search: value.trim() || undefined },
							'search'
						)
					}
				/>
			</div>
			{ onClear && (
				<Button type="link" onClick={ onClear }>
					{ __( 'Clear filters', 'pressprimer-assignment' ) }
				</Button>
			) }
		</div>
	);
};

export default QueueFilters;
