/**
 * One add-on slot in the editor
 *
 * @package
 * @since 3.0.0
 */

import { useMemo } from '@wordpress/element';
import { useEditorContext } from '../EditorContext';
import { useSlotRelease } from '../slots';
import { PanelBoundary } from '../../shared/components/PanelBoundary';

/**
 * Editor slot
 *
 * @param {Object} props     Component props.
 * @param {Object} props.def Slot definition, from useVisibleSlots().
 */
const EditorSlot = ( { def } ) => {
	const { data, surface, nav, entityId, slotHost, getPopupContainer, theme } =
		useEditorContext();
	const { Component } = def;

	useSlotRelease( slotHost, def );

	const slotProps = useMemo(
		() => ( {
			...slotHost.getApi( def ),
			data,
			surface,
			nav,
			entityId,
			isNew: ! entityId,
			getPopupContainer,
			theme,
		} ),
		[
			slotHost,
			def,
			data,
			surface,
			nav,
			entityId,
			getPopupContainer,
			theme,
		]
	);

	return (
		<div className="ppa-editor-slot" data-slot={ def.id }>
			<PanelBoundary onCrash={ () => slotHost.release( def ) }>
				<Component { ...slotProps } />
			</PanelBoundary>
		</div>
	);
};

export default EditorSlot;
