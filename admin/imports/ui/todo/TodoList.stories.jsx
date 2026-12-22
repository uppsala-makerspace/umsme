import React, { useState } from 'react';
import { TodoList } from './TodoList';
import { routineRows, taskRows } from './fixtures';

const Filtered = (args) => {
  const [filter, setFilter] = useState('current');
  return <TodoList {...args} filter={filter} onFilter={setFilter} />;
};

export default { title: 'Todo/TodoList', component: TodoList, render: (args) => <Filtered {...args} /> };

export const Routines = { args: { kind: 'routine', loading: false, rows: routineRows } };
export const Tasks = { args: { kind: 'task', loading: false, rows: taskRows } };
export const Empty = { args: { kind: 'task', loading: false, rows: [] } };
