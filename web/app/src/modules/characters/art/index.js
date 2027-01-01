// Procedural character renderer for the NPC team. Implements the interface in ../contract.js.
//
//   parts.js / mesher.js   modular skinned mesh library (4 LODs), built once at init
//   head, hair, hats, body, wardrobe, costumes, props   geometry builders
//   looks.js / staff.js    appearance -> parts, palette and morphs
//   textures.js            GPU-baked cloth detail and face textures
//   shader.js              vertex pulling, morphs, 4-influence skinning, materials
//   anim.js / actions.js   gait and action generators
//   solver.js              IK, skirt chains, secondary motion
//   tables.js              finds the table or desk in front of a seated agent
//   renderer.js            culling, LOD, crossfades, cloth springs, submission
//
// Optional extras beyond the contract:
//   agent.tableHeight   metres above y of the table top in front of the agent (otherwise probed from colliders)
//   agent.atTable       bool, forces whether a seated agent rests its arms on a table
//   agent.animTime      seconds into the current anim (drives one-shots such as 'wake' and 'receive')
//   agent.gaitPhase     fixed 0..1 gait phase (debugging)
//   agent.tuck          [x, y, z, tilt]: asleep under bedding drawn elsewhere (../bedding.js). Only the head is drawn,
//                       pinned at that offset in metres from the agent origin. Supported when renderer.canTuck.
//   appearance.hairOverride / appearance.costume   force a named hair style or staff costume (debugging)
//   opts.probeTables = false, opts.sharePoses = false   disable table probing / shared distant poses
//   renderer.ready      promise resolved once textures are baked (nothing is drawn before that)
//   renderer.dispose()  releases GPU resources
//   setQuality(k) accepts 0..1.5. getHandPos returns the wand tip, or the glow centre of a held lantern.
import { createRenderer } from './renderer.js';

export async function createCharacterRenderer(ctx, opts = { capacity: 2400 }) {
  return createRenderer(ctx, opts || {});
}
