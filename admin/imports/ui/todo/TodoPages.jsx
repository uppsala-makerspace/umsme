import React, { useEffect, useState } from 'react';
import Typography from '@mui/material/Typography';
import { useNavigate, useQueryParam } from '../navigation';
import { useEditor } from '../components/useEditor';
import { useChoices, memberNames, searchMembers } from '../groups/choices';
import { useCertificateList } from '../certificates/data';
import { todoValues } from '/imports/common/lib/todoValues';
import { groupWorkshopIds } from '/imports/common/lib/activityRules';
import { TodoList } from './TodoList';
import { TodoForm } from './TodoForm';
import {
  todoList, todoDetail, useTodoDoc, saveTodo, actOnTodo, removeTodo, uploadTodoImage, removeTodoImage,
} from './data';
import { listPath, todoPath } from './paths';

const Loading = () => <Typography color="text.secondary">Loading…</Typography>;

/** /routines and /tasks: `kind` from the route. */
export const TodoListPage = ({ kind }) => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useQueryParam('show');
  useEffect(() => {
    setLoading(true);
    todoList(kind).then((found) => { setRows(found); setError(null); }, (e) => setError(e.reason || e.message)).finally(() => setLoading(false));
  }, [kind]);
  return (
    <TodoList kind={kind} rows={rows} loading={loading} error={error}
      filter={filter || 'current'} onFilter={(next) => setFilter(next === 'current' ? '' : next)} />
  );
};

export const RoutineListPage = () => <TodoListPage kind="routine" />;
export const TaskListPage = () => <TodoListPage kind="task" />;

/** /routines/add and /tasks/add without an id, /routine/:_id and /task/:_id with one. */
const TodoEditPage = ({ kind, _id }) => {
  const navigate = useNavigate();
  const { loading, doc, routine } = useTodoDoc(kind, _id);
  const choices = useChoices();
  const { certificates } = useCertificateList();
  const { values, setField, loaded, run, busy, error, notice, setNotice } = useEditor({ doc, loading, toValues: (d) => todoValues(d) });
  const [tab, setTab] = useQueryParam('tab');
  const [uploading, setUploading] = useState(false);

  // What the page shows besides the fields, fetched again after every change.
  const [detail, setDetail] = useState(null);
  const version = doc?.updatedAt?.getTime();
  const reload = () => (_id ? todoDetail(kind, _id).then(setDetail, () => {}) : Promise.resolve());
  useEffect(() => { reload(); }, [kind, _id, version, doc?.status]);

  // Whom to ask, by name, for the field that picks a member.
  const [contact, setContact] = useState(null);
  useEffect(() => {
    const id = values.contactMemberId;
    if (!id) { setContact(null); return; }
    if (contact?._id === id) return;
    memberNames([id]).then((found) => setContact(found[0] || { _id: id, name: id }), () => {});
  }, [values.contactMemberId]);

  if (loading || choices.loading) return <Loading />;
  if (_id && !doc) return <Typography color="text.secondary">There is no such {kind}.</Typography>;

  // The area each group belongs to, which a routine or task is shown at.
  const areas = groupWorkshopIds(choices.groups, choices.workshops);
  const areaOf = (groupId) => choices.workshops.find((w) => w._id === areas[groupId])?.name?.sv || null;
  const common = {
    kind, values, onChange: setField, busy, error, notice, groups: choices.groups, certificates,
    areaOf, spaceOptions: choices.spaceOptions,
    contact, searchMembers,
    onContact: (member) => { setContact(member); setField('contactMemberId', member?._id || ''); },
  };
  if (!_id) {
    return <TodoForm isNew {...common} onSave={(mode) => run(() => saveTodo(kind, values, null, mode), { then: (id) => navigate(todoPath(kind, id)) })} />;
  }
  return (
    <TodoForm
      isNew={false} doc={doc} routine={routine} detail={detail} {...common}
      onSave={() => run(() => saveTodo(kind, values, loaded), { keep: 'all', then: () => { setNotice('Saved.'); reload(); } })}
      onAct={(action, payload) => run(() => actOnTodo(kind, _id, action, payload), { then: () => { reload(); if (action !== 'comment') setNotice('Done.'); } })}
      uploading={uploading}
      onUploadImage={(file) => { setUploading(true); run(() => uploadTodoImage(kind, _id, file), { then: reload }).finally(() => setUploading(false)); }}
      onRemoveImage={() => run(() => removeTodoImage(kind, _id), { then: reload })}
      onDelete={() => run(() => removeTodo(kind, _id), { then: () => navigate(listPath(kind)) })}
      tab={tab || 'details'} onTab={(next) => setTab(next === 'details' ? '' : next)}
    />
  );
};

export const RoutineEditPage = ({ _id }) => <TodoEditPage kind="routine" _id={_id} />;
export const TaskEditPage = ({ _id }) => <TodoEditPage kind="task" _id={_id} />;
