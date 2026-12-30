import React, { useState } from 'react';
import { fn } from 'storybook/test';
import { TodoForm } from './TodoForm';
import { todoValues } from '/imports/common/lib/todoValues';
import { groups, areaOf, spaceOptions, certificates, routine, task, ownTask, routineDetail, taskDetail } from './fixtures';

/** Keeps the values and the tab, as the page does. */
const Editable = ({ values: initial, initialTab = 'details', ...props }) => {
  const [current, setCurrent] = useState(initial);
  const [tab, setTab] = useState(initialTab);
  return <TodoForm {...props} values={current} onChange={(field, value) => setCurrent((v) => ({ ...v, [field]: value }))} tab={tab} onTab={setTab} />;
};

export default {
  title: 'Todo/TodoForm',
  component: TodoForm,
  render: (args) => <Editable {...args} />,
  args: {
    kind: 'routine', isNew: false, doc: routine, detail: routineDetail, values: todoValues(routine),
    groups, areaOf, spaceOptions, certificates, searchMembers: async () => [],
    onContact: fn(), onSave: fn(), onAct: fn(), onDelete: fn(), onUploadImage: fn(), onRemoveImage: fn(),
  },
};

export const Routine = {};
export const RoutineTasks = { args: { initialTab: 'tasks' } };
// Free choices: two of three under way.
const withChoices = { ...routine, choices: [{ key: 'c1', label: 'Brother 2' }, { key: 'c2', label: 'Brother 1' }, { key: 'c3', label: 'Husqvarna' }] };
export const RoutineWithChoices = {
  args: {
    doc: withChoices, values: todoValues(withChoices),
    detail: {
      ...routineDetail, underway: null,
      choices: [
        { key: 'c1', label: 'Brother 2', busy: { taskId: 't1', status: 'inProgress' } },
        { key: 'c2', label: 'Brother 1', busy: { taskId: 't2', status: 'open' } },
        { key: 'c3', label: 'Husqvarna', busy: null },
      ],
    },
  },
};
export const RoutineLog = { args: { initialTab: 'log' } };
export const NewRoutine = { args: { isNew: true, doc: undefined, detail: null, values: todoValues(null) } };
export const TaskOfRoutineToConfirm = { args: { kind: 'task', doc: task, routine, detail: taskDetail, values: todoValues(task) } };
export const TaskLog = { args: { kind: 'task', doc: task, routine, detail: taskDetail, values: todoValues(task), initialTab: 'log' } };
export const ProposalWithoutGroup = {
  args: { kind: 'task', doc: ownTask, detail: { ...taskDetail, actions: ['edit', 'reject', 'assign', 'comment'], doneByName: null, createdByName: 'Cecilia Ek', log: [] }, values: todoValues(ownTask) },
};
export const NewTask = { args: { kind: 'task', isNew: true, doc: undefined, detail: null, values: todoValues(null) } };
