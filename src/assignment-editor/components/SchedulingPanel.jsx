/**
 * Scheduling Panel Component
 *
 * The assignment editor's Scheduling tab: the assignment-wide due date
 * and late policy, followed by any addon scheduling sections. The
 * Educator addon renders its per-student overrides panel here, so the
 * whole deadline story reads top to bottom — assignment default, then
 * individual exceptions.
 *
 * @package
 * @since 2.2.0
 */

import UpsellPrompt from '../../shared/components/UpsellPrompt';
import { useEditorContext } from '../EditorContext';
import { getLegacySchedulingPanels } from '../legacyAddons';
import { useVisibleSlots } from '../slots';
import AddonPanel from './AddonPanel';
import EditorSlot from './EditorSlot';
import LatePolicyCard from './LatePolicyCard';

/**
 * Scheduling Panel
 *
 * @param {Object} props      Component props.
 * @param {Object} props.form Ant Design form instance.
 * @return {JSX.Element} The scheduling panel.
 */
const SchedulingPanel = ( { form } ) => {
	const editor = useEditorContext();
	const { data, surface } = editor;
	const cardSlots = useVisibleSlots( 'assignment.scheduling.card', editor );
	const touchpoint = data.touchpoints[ 'scheduling-tab' ];

	return (
		<div className="ppa-editor-scheduling-panel">
			{ /* Due Date & Late Policy (2.2) */ }
			<LatePolicyCard form={ form } />

			{ /* Per-student overrides touchpoint — where the Educator
			    overrides panel lives once active. Server-gated. */ }
			{ touchpoint && <UpsellPrompt touchpoint={ touchpoint } /> }

			{ cardSlots.map( ( def ) => (
				<div key={ def.uid } style={ { marginBottom: 24 } }>
					<EditorSlot def={ def } />
				</div>
			) ) }

			{ /* Addon scheduling panels — registered via the
			    window.PPAEditorSchedulingAddons array so addons can
			    inject their own scheduling sections without coupling.
			    Each entry is a React component rendered with no
			    props; the addon reads context (e.g., assignmentId)
			    from window.pressprimerAssignmentEditorData. */ }
			{ getLegacySchedulingPanels( surface ).map( ( Panel, index ) => (
				<AddonPanel
					key={ `ppa-addon-scheduling-${ index }` }
					savesItself
				>
					<Panel />
				</AddonPanel>
			) ) }
		</div>
	);
};

export default SchedulingPanel;
