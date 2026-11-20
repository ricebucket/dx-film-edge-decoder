/* The sources page, written once per language: the header's controls, and triple-clicks on a short line that copy no line break. */
(function () {
  'use strict';
  globalThis.DX.ui.bindHeader({ page: 'sources' });
  // A triple-click on a short line, such as a title, copies it without the line break after it.
  globalThis.DX.dom.trimTripleClicks();
})();
