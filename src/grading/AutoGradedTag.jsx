/**
 * "Graded automatically", for a grade AI gave
 *
 * @package
 * @since 3.0.0
 */

import { __, sprintf } from '@wordpress/i18n';
import { Tag, Tooltip } from 'antd';
import { RobotOutlined } from '@ant-design/icons';

/**
 * Auto-graded tag
 *
 * @param {Object} props            Component props.
 * @param {Object} props.submission Submission.
 */
const AutoGradedTag = ( { submission } ) => {
	if ( 'ai' !== submission.graded_by ) {
		return null;
	}

	const { provider, model } = submission.ai_grading || {};
	const source = [ provider, model ].filter( Boolean ).join( ', ' );
	const tag = (
		<Tag
			className="ppa-auto-graded-tag"
			icon={ <RobotOutlined /> }
			tabIndex={ source ? 0 : undefined }
			style={ { margin: 0 } }
		>
			{ __( 'Graded automatically', 'pressprimer-assignment' ) }
		</Tag>
	);

	return source ? (
		<Tooltip
			trigger={ [ 'hover', 'focus' ] }
			title={ sprintf(
				/* translators: %s: AI provider and model */
				__( 'By AI: %s', 'pressprimer-assignment' ),
				source
			) }
		>
			{ tag }
		</Tooltip>
	) : (
		tag
	);
};

export default AutoGradedTag;
