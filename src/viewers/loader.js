/**
 * Document viewers' loader (handle ppa-viewers-loader)
 *
 * A page carries this small script, and PPA.viewers.load() brings the viewers.
 *
 * @package
 * @since 3.0.0
 */

import { createLoader } from '../shared/bundleLoader';

// The object is there already: ppa-registries comes first.
window.PPA.viewers.load = createLoader( 'viewers' );
