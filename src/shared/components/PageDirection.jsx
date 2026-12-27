/**
 * Gives a wp-admin screen's Ant Design components the page's text direction
 *
 * @package
 * @since 3.0.0
 */

import { ConfigProvider } from 'antd';

/**
 * Page Direction Component
 *
 * @param {Object}      props          Component props.
 * @param {JSX.Element} props.children The screen.
 * @return {JSX.Element} Rendered component.
 */
const PageDirection = ( { children } ) => (
	<ConfigProvider direction={ 'rtl' === document.dir ? 'rtl' : 'ltr' }>
		{ children }
	</ConfigProvider>
);

export default PageDirection;
