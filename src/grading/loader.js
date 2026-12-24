/**
 * Grading screens' loader (handle ppa-grading-loader)
 *
 * A page carries this small script, and PPA.grading.load() brings the screens.
 *
 * @package
 * @since 3.0.0
 */

import { createLoader } from '../shared/bundleLoader';

// The object is there already: ppa-registries comes first.
window.PPA.grading.load = createLoader( 'grading' );
