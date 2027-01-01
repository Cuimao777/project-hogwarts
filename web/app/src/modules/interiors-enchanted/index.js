// Enchanted interiors: living portraits, suits of armour and the Room of Requirement.
import { computeLayout } from './layout.js';

const IMPL = './main.js'; // implementation entry, relative to this folder

export function publicSlots(L) {
  const portraits = L.portraits.map((s) => ({ id: s.id, room: s.room, pos: s.pos.slice(), normal: s.normal.slice(), width: s.width, height: s.height, yaw: s.yaw, kind: 'portrait', anchor: 'center' }));
  const armour = L.armour.map((s) => ({ id: s.id, room: s.room, pos: s.pos.slice(), normal: s.normal.slice(), width: s.width, height: s.height, yaw: s.yaw, kind: 'armour', anchor: 'base',
    base: s.pos.slice(), center: [s.pos[0], s.pos[1] + s.height / 2, s.pos[2]], wallPos: s.wallPos.slice(), depth: 1.0 }));
  const Q = L.requirement;
  const requirement = [
    { id: 'ror_door', room: Q.room, pos: [Q.door.pos[0], Q.door.pos[1] + 2.4, Q.door.pos[2]], normal: Q.door.normal.slice(), width: 4.4, height: 4.8, kind: 'door', anchor: 'center' },
    { id: 'ror_tapestry', room: Q.room, pos: Q.tapestry.pos.slice(), normal: Q.tapestry.normal.slice(), width: Q.tapestry.width + 0.4, height: Q.tapestry.height + 0.4, kind: 'tapestry', anchor: 'center' },
  ];
  return { portraits, armour, requirement };
}

export function makeModule(id, impl) {
  return {
    id, order: 35, alwaysUpdate: true,
    async init(ctx) {
      ctx.gpu.claimLabels?.(id, 'ench.', 'ench_', 'rorPortal');
      const L = computeLayout(ctx.plan), S = publicSlots(L);
      const forms = ctx.plan.requirement.forms.slice();
      // Services exist before any heavy work so that later modules can query slots.
      const api = {
        portraits: ctx.services.provide('portraits', { slots: () => S.portraits, list: () => [], get: () => null, agitate: () => 0 }),
        armour: ctx.services.provide('armour', { slots: () => S.armour, list: () => [], salute: () => 0 }),
        requirement: ctx.services.provide('requirement', { open: () => null, close: () => false, forms, current: null, inside: false, slots: () => S.requirement, door: L.requirement.door, tapestry: L.requirement.tapestry }),
      };
      this.impl = null;
      if (!impl) return;
      try {
        const mod = await import(impl);
        this.impl = await mod.create(ctx, L, api);
      } catch (e) { ctx.error(e); }
    },
    start(ctx) { try { this.impl?.start?.(); } catch (e) { ctx.error(e); } },
    update(dt, ctx) { this.impl?.update?.(dt); },
    lateUpdate(dt, ctx) { this.impl?.lateUpdate?.(dt); },
  };
}

export default makeModule('interiors-enchanted', IMPL);
