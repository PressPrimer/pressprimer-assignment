/**
 * Grading queue, grading screen and submission detail for other pages (handle
 * ppa-grading-app)
 *
 * PPA.grading.load() adds it when it's first needed. wp-admin's pages have
 * their own entries, src/grading-interface and src/submission-detail. Don't
 * split this one into chunks: its translations are applied once, for the whole
 * file.
 *
 * @package
 * @since 3.0.0
 */

import { setUpMessages } from '../shared/mountScreen';
import { publishViewers } from '../viewers/api';
import { mount } from './mount';
import { getGradingRegistry } from './slots';
import '../shared/components/RichTextEditor.dashboard.css';

setUpMessages();
getGradingRegistry();
publishViewers();

Object.assign( window.PPA.grading, { version: 1, mount } );
