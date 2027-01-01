// Modules are auto-discovered by tools/server.mjs: any src/modules/<id>/index.js is loaded.
// You normally do NOT need to edit this file.

// Loaded even when ?modules=... restricts the set (disable with ?nocore or ?exclude=<id>).
export const CORE_MODULES = ['rendering'];

// Used only when served by a plain static server without /__modules. Entries whose folder is absent are skipped.
export const FALLBACK_MODULES = [
  'rendering', 'terrain', 'terrain-grounds', 'castle', 'water', 'water-physics', 'water-magic',
  'interiors', 'interiors-halls', 'interiors-enchanted', 'characters', 'characters-creatures',
  'gameplay', 'gameplay-audio', 'gameplay-cinema', 'gameplay-letter', 'gameplay-voice', 'gameplay-touch',
];
