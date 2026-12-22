/**
 * Assignment editor for other pages (handle ppa-editors)
 *
 * PPA.editors.load() adds it when it's first needed. wp-admin's editor page
 * has its own entry, src/assignment-editor/index.js. Don't split this one into
 * chunks: its translations are applied once, for the whole file.
 *
 * @package
 * @since 3.0.0
 */

import { ConfigProvider, message } from 'antd';
import { getSlotRegistry } from '../assignment-editor/slots';
import { getTheme } from '../shell/theme';
import { mount } from './mount';
import '../assignment-editor/dashboard.css';
import '../shared/components/RichTextEditor.dashboard.css';

// Messages are outside the editor, so they need the theme too.
ConfigProvider.config( {
	holderRender: ( children ) => (
		<ConfigProvider theme={ getTheme() }>{ children }</ConfigProvider>
	),
} );

message.config( {
	top: 50,
	duration: 10,
	maxCount: 3,
} );

getSlotRegistry();

Object.assign( window.PPA.editors, { version: 1, mount } );
