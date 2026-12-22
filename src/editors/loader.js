/**
 * Assignment editor loader (handle ppa-editors-loader)
 *
 * A page carries this small script, and PPA.editors.load() brings the editor.
 *
 * @package
 * @since 3.0.0
 */

import { createLoader } from '../shared/bundleLoader';

// The object is there already: ppa-registries comes first.
window.PPA.editors.load = createLoader( 'editors' );
