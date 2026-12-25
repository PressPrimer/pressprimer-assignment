/**
 * A result, colored by whether it passes
 *
 * @package
 * @since 3.0.0
 */

import { Tag } from 'antd';
import { CheckCircleOutlined, ClockCircleOutlined } from '@ant-design/icons';

/**
 * Result tag
 *
 * @param {Object}  props        Component props.
 * @param {string}  props.label  The result's label.
 * @param {boolean} props.passed Whether it passes.
 */
const ResultTag = ( { label, passed } ) => (
	<Tag
		className="ppa-result-tag"
		icon={ passed ? <CheckCircleOutlined /> : <ClockCircleOutlined /> }
		color={ passed ? 'success' : 'warning' }
	>
		{ label }
	</Tag>
);

export default ResultTag;
