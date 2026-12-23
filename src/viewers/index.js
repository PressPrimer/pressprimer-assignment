/**
 * Document viewers for pages without the grading screen (handle ppa-viewers)
 *
 * PPA.viewers.load() adds it when it's first needed. The libraries that draw
 * documents aren't in it. See libraries.js.
 *
 * @package
 * @since 3.0.0
 */

import { publishViewers } from './api';

publishViewers();
