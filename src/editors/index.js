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

import { getSlotRegistry } from '../assignment-editor/slots';
import { setUpMessages } from '../shared/mountScreen';
import { mount } from './mount';
import '../assignment-editor/dashboard.css';
import '../shared/components/RichTextEditor.dashboard.css';

setUpMessages();
getSlotRegistry();

Object.assign( window.PPA.editors, { version: 1, mount } );
