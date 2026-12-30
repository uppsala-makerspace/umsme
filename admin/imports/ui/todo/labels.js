/**
 * Admin's words for Att göra (common/lib/todoRules.js): steps, estimates,
 * levels, the log's lines and the handlings. Pure, for the stories too.
 */

export const STATUS_LABELS = {
  draft: 'Draft',
  proposed: 'Proposed',
  published: 'Published',
  archived: 'Archived',
  open: 'Open',
  inProgress: 'In progress',
  toConfirm: 'To confirm',
  done: 'Done',
  closed: 'Closed',
};

// The colour of a step's chip: what asks for someone's attention in orange.
export const STATUS_COLORS = {
  draft: 'default', proposed: 'warning', published: 'success', archived: 'default',
  open: 'info', inProgress: 'primary', toConfirm: 'warning', done: 'success', closed: 'default',
};

export const ESTIMATE_LABELS = {
  '5m': '5 minutes', '15m': '15 minutes', '30m': '30 minutes', '1h': '1 hour', '2h': '2 hours',
  halfDay: 'Half a day', day: 'A day', days: 'Several days',
};

// Who it suits, as the app's Nybörjare, Van medlem, Självgående.
export const LEVEL_LABELS = { anyone: 'Beginner', experienced: 'Experienced member', own: 'Self-reliant' };

// Where a routine's task under way is, by its step.
export const UNDERWAY_LABELS = { open: 'A task of it is posted', inProgress: 'A task of it is being worked on', toConfirm: 'A task of it waits to be confirmed' };

export const CONFIRMATION_LABELS = { none: 'None: done is done', after: 'Afterwards, by the group' };

export const RESULT_PHOTO_LABELS = { none: 'None', optional: 'Optional', required: 'Required' };

// Whether others may help the one who took it.
export const SHARING_LABELS = { single: 'One person does it', shared: 'Several can help each other' };

// What a log line says happened.
export const LOG_LABELS = {
  created: 'Created', proposed: 'Proposed', assigned: 'Assigned to a group', approved: 'Approved', rejected: 'Rejected',
  published: 'Published', took: 'Taken', helped: 'Helping', left: 'Stopped helping', done: 'Done', completed: 'Completed', released: 'Released',
  confirmed: 'Confirmed', returned: 'Returned to complete', closed: 'Closed', withdrawn: 'Withdrawn',
  archived: 'Archived', restored: 'Restored', edited: 'Edited', comment: 'Comment',
};

// The group's handlings admin offers, in the order of the buttons; `comment`
// is the log's own box. `needsComment` must say why, `needsGroup` asks which.
export const ACTION_LABELS = {
  publish: 'Publish', approve: 'Approve', confirm: 'Confirm', return: 'Return to complete', assign: 'Assign to a group',
  reject: 'Reject', close: 'Close', archive: 'Archive', restore: 'Restore',
};
export const ACTION_ORDER = Object.keys(ACTION_LABELS);
export { COMMENT_REQUIRED as NEEDS_COMMENT } from '/imports/common/lib/todoRules';
export const NEEDS_GROUP = ['assign'];

// What each field is called, for what is missing.
export const FIELD_LABELS = {
  name: 'name', instruction: 'instruction', estimate: 'estimate', level: 'level', groupId: 'responsible group',
  checklist: 'steps', doneMeans: 'what done means', contactMemberId: 'whom to ask', choices: 'applies to',
};
