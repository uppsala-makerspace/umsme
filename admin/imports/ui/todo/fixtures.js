// What the stories show: groups, a routine, tasks and their log.
export const groups = [
  { _id: 'g1', name: { sv: 'Styrgrupp Trä' }, type: 'steering' },
  { _id: 'g2', name: { sv: 'Sugansvariga' }, type: 'responsibility', parentGroupId: 'g1' },
];
// The area each group belongs to: both are the wood workshop's.
export const areaOf = (groupId) => (groupId ? 'Träverkstaden' : null);
export const spaceOptions = [{ value: 's1', label: 'Träverkstaden (Floor 1)' }];
export const certificates = [{ _id: 'c1', name: { sv: 'Bandsåg' } }];
const at = (d, h) => new Date(2026, 11, d, h, 0);

export const routine = {
  _id: 'r1', status: 'published', name: 'Tömma spånsugen', instruction: 'Säcken under spånsugen byts när den är full.',
  checklist: ['Stäng av sugen', 'Byt säck', 'Kör sugen en minut'], groupId: 'g2', spaceId: 's1',
  estimate: '15m', level: 'anyone', confirmation: 'none', resultPhoto: 'optional',
  createdByMemberId: 'm1', createdAt: at(1, 10), updatedAt: at(3, 12),
};
export const task = {
  _id: 't1', status: 'toConfirm', routineId: 'r1', groupId: 'g2', confirmation: 'after',
  createdByMemberId: 'm2', doneByMemberId: 'm2', doneAt: at(18, 15), createdAt: at(18, 9), updatedAt: at(18, 15),
};
export const ownTask = {
  _id: 't2', status: 'proposed', name: 'Laga hyllan vid ingången', instruction: 'Hyllplanet har lossnat.',
  estimate: '30m', level: 'experienced', confirmation: 'none', resultPhoto: 'none', createdByMemberId: 'm3', createdAt: at(19, 20), updatedAt: at(19, 20),
};

export const routineRows = [
  { _id: 'r1', status: 'published', name: 'Tömma spånsugen', groupName: 'Sugansvariga', workshopName: 'Träverkstaden', level: 'anyone', estimate: '15m', createdByName: 'Alice Andersson', updatedAt: at(3, 12) },
  { _id: 'r2', status: 'draft', name: 'Olja hyvelbordet', groupName: null, workshopName: null, level: 'experienced', estimate: '30m', createdByName: 'Bertil Berg', updatedAt: at(10, 9) },
  { _id: 'r3', status: 'archived', name: 'Vattna växterna', groupName: 'Styrgrupp Trä', level: 'anyone', estimate: '5m', createdByName: 'Alice Andersson', updatedAt: at(2, 9) },
];
export const taskRows = [
  { _id: 't1', status: 'toConfirm', name: 'Tömma spånsugen', routineName: 'Tömma spånsugen', groupName: 'Sugansvariga', level: 'anyone', estimate: '15m', doneByName: 'Bertil Berg', doneAt: at(18, 15), createdByName: 'Bertil Berg', updatedAt: at(18, 15) },
  { _id: 't2', status: 'proposed', name: 'Laga hyllan vid ingången', level: 'experienced', estimate: '30m', createdByName: 'Cecilia Ek', updatedAt: at(19, 20) },
  { _id: 't3', status: 'done', name: 'Tömma spånsugen', routineName: 'Tömma spånsugen', groupName: 'Sugansvariga', level: 'anyone', estimate: '15m', doneByName: 'Alice Andersson', doneAt: at(12, 11), createdByName: 'Alice Andersson', updatedAt: at(12, 11) },
];

export const routineDetail = {
  actions: ['edit', 'archive', 'comment'], underway: { taskId: 't1', status: 'inProgress' }, createdByName: 'Alice Andersson', contactName: null, imageUrl: null, taskCount: 2,
  tasks: { rows: [{ taskId: 't1', status: 'toConfirm', byName: 'Bertil Berg', at: at(18, 15) }, { taskId: 't3', status: 'done', byName: 'Alice Andersson', at: at(12, 11) }], more: false },
  log: [
    { _id: 'l1', type: 'published', at: at(1, 10), memberName: 'Alice Andersson', to: 'published', fields: [] },
    { _id: 'l2', type: 'edited', at: at(3, 12), memberName: 'Alice Andersson', fields: ['checklist'] },
  ],
};
export const taskDetail = {
  actions: ['edit', 'confirm', 'return', 'comment'], createdByName: 'Bertil Berg', takenByName: null, doneByName: 'Bertil Berg', contactName: null,
  imageUrl: null, ownImage: false,
  log: [
    { _id: 'l3', type: 'took', at: at(18, 9), memberName: 'Bertil Berg', to: 'inProgress', fields: [] },
    { _id: 'l4', type: 'completed', at: at(18, 15), memberName: 'Bertil Berg', to: 'toConfirm', comment: 'Bytte säck, den gamla står vid dörren.', fields: [] },
  ],
};
