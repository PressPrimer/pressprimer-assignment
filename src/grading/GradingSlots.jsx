/**
 * The add-on panels in one place on a grading screen
 *
 * @package
 * @since 3.0.0
 */

import { Fragment, useMemo } from '@wordpress/element';
import { PanelBoundary } from '../shared/components/PanelBoundary';
import { useGradingContext } from './GradingContext';
import { useSlotRelease, useVisibleSlots } from './slots';

/**
 * One panel
 *
 * @param {Object} props        Component props.
 * @param {Object} props.def    Slot definition.
 * @param {Object} props.host   Slot host.
 * @param {Object} props.screen What every panel gets from the screen.
 */
const GradingSlot = ( { def, host, screen } ) => {
	const { Component } = def;

	useSlotRelease( host, def );

	return (
		<div className="ppa-grading-slot" data-slot={ def.id }>
			<PanelBoundary onCrash={ () => host.release( def ) }>
				<Component { ...screen } { ...host.getApi( def ) } />
			</PanelBoundary>
		</div>
	);
};

/**
 * Grading slots
 *
 * @param {Object}  props            Component props.
 * @param {string}  props.id         Slot ID.
 * @param {Object}  props.host       Slot host.
 * @param {string}  props.view       'grade' or 'detail'.
 * @param {Object}  props.data       The screen's data, as it loaded.
 * @param {Object}  props.submission Submission, as it is now.
 * @param {boolean} props.readOnly   Whether panels must not offer changes.
 * @param {*}       [props.before]   What goes before each panel, such as a divider.
 */
const GradingSlots = ( {
	id,
	host,
	view,
	data,
	submission,
	readOnly,
	before = null,
} ) => {
	const { surface, nav, getPopupContainer, theme, restNonce } =
		useGradingContext();
	const screen = useMemo(
		() => ( {
			submissionId: submission.id,
			submission,
			assignment: data.assignment,
			view,
			surface,
			nav,
			readOnly,
			data,
			getPopupContainer,
			theme,
			restNonce,
		} ),
		[
			submission,
			data,
			view,
			surface,
			nav,
			readOnly,
			getPopupContainer,
			theme,
			restNonce,
		]
	);

	return useVisibleSlots( id, screen ).map( ( def ) => (
		<Fragment key={ def.uid }>
			{ before }
			<GradingSlot def={ def } host={ host } screen={ screen } />
		</Fragment>
	) );
};

export default GradingSlots;
