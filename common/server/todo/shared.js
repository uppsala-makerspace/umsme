import { Meteor } from 'meteor/meteor';
import { contactAllowed } from './fields';
import { manages } from './access';

/**
 * What routines.js and tasks.js share: their refusals, and the one guarded
 * write every change of a routine or a task goes through.
 */

export const refuse = (why = 'You may not do this') => { throw new Meteor.Error('not-allowed', why); };

export const missingError = (missing, what) => new Meteor.Error('incomplete', `${what}: ${missing.join(', ')}`, { missing });

/** Refused as changed by someone else: `what` is "routine" or "task". */
export const conflictError = (what) => new Meteor.Error('conflict', `Someone else changed this ${what}; reload it and try again`);

/**
 * Write to `doc` only if it is as it was read (its updatedAt, and `extra`
 * such as its status), with a new updatedAt; else refused as changed, so
 * that nothing is saved over or lost.
 */
export const guardedUpdate = async (collection, what, doc, modifier, extra = {}) => {
  const update = { ...modifier, $set: { ...modifier.$set, updatedAt: new Date() } };
  const n = await collection.updateAsync({ _id: doc._id, updatedAt: doc.updatedAt, ...extra }, update);
  if (!n) throw conflictError(what);
};

/** Move a routine or task to another status (guardedUpdate on its status too). */
export const moveTo = (collection, what, doc, to, $set = {}, $unset = {}) => guardedUpdate(
  collection, what, doc,
  { $set: { ...$set, status: to, statusChangedAt: new Date() }, ...(Object.keys($unset).length ? { $unset } : {}) },
  { status: doc.status },
);

/**
 * Whom to ask must be one of the responsible group's. Only those who manage
 * the group may name one, as only they may see its members: when the name
 * is new (not `before`'s, nor the routine's a task inherits), the actor must
 * manage the group.
 */
export const checkContact = async (doc, actor, before = null) => {
  const named = doc.contactMemberId && doc.contactMemberId !== before?.contactMemberId;
  if (named && !(await manages(actor, doc.groupId))) refuse('Only those who manage its group may name whom to ask');
  if (!(await contactAllowed(doc.contactMemberId, doc.groupId, actor))) {
    throw new Meteor.Error('bad-contact', 'Whom to ask must be a member of the responsible group');
  }
};

/** A field (the name) of the documents with these ids, by id. */
export const namesOf = async (collection, ids, field = 'name') => {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const docs = await collection.find({ _id: { $in: unique } }, { fields: { [field]: 1 } }).fetchAsync();
  return new Map(docs.map((d) => [d._id, d[field]]));
};

/** A routine's choice by name: a space's ({sv, en}, from `spaces` by id), a free one's text. */
export const choiceName = (choice, spaces) => (choice.spaceId ? spaces.get(choice.spaceId) || null : choice.label);
