import React, { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { DataList } from '../components/DataList';
import { ImageField } from '../components/ImageField';
import { MemberSelect } from '../components/MemberSelect';
import { FORM_WIDTH, PageTabs, TabPanel, TabToolbar } from '../components/PageTabs';
import { FormCard } from '../activities/FormCard';
import { native } from '../activities/SharedFields';
import { dateTime } from '../dates';
import { ESTIMATES, LEVELS, CONFIRMATIONS, RESULT_PHOTOS, SHARINGS } from '/imports/common/lib/todoRules';
import { todoMissing, choiceType, choicesKind, newChoice, moveItem, choiceLabel } from '/imports/common/lib/todoValues';
import {
  STATUS_LABELS, STATUS_COLORS, ESTIMATE_LABELS, LEVEL_LABELS, CONFIRMATION_LABELS, RESULT_PHOTO_LABELS, SHARING_LABELS,
  LOG_LABELS, ACTION_LABELS, ACTION_ORDER, NEEDS_COMMENT, NEEDS_GROUP, FIELD_LABELS, UNDERWAY_LABELS } from './labels';
import { listPath, todoPath, taskPath } from './paths';

const NOUN = { routine: 'routine', task: 'task' };
const missingText = (fields) => fields.map((f) => FIELD_LABELS[f] || f).join(', ');

/**
 * A routine's choices: all rooms or all free texts, never mixed, in the order they are offered;
 * a task of it is for one or more of them, picked when it is taken, done or
 * posted. A new one has no key: the server gives it one.
 */
const RoutineChoices = ({ choices, spaceOptions, onChange }) => {
  const set = (i, change) => onChange('choices', choices.map((c, j) => (j === i ? { ...c, ...change } : c)));
  const move = (i, by) => onChange('choices', moveItem(choices, i, by));
  const add = (type) => onChange('choices', [...choices, newChoice(type)]);
  // Rooms or free choices, as the first one is; either while there are none.
  const kind = choicesKind(choices);
  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Applies to (optional): rooms, such as each toilet, or free choices, such as each sewing machine, not both. Whoever takes, does or posts it picks which.
      </Typography>
      <Stack spacing={1}>
        {choices.map((c, i) => (
          <Stack key={c.key || `new-${i}`} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            {choiceType(c) === 'space' ? (
              <TextField size="small" select fullWidth slotProps={native} value={c.spaceId} aria-label={`Choice ${i + 1}`}
                onChange={(e) => set(i, { spaceId: e.target.value })}>
                <option value="">(Choose a room)</option>
                {spaceOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </TextField>
            ) : (
              <TextField size="small" fullWidth value={c.label} aria-label={`Choice ${i + 1}`} placeholder="For example Brother 1"
                onChange={(e) => set(i, { label: e.target.value })} />
            )}
            <IconButton aria-label={`Move choice ${i + 1} up`} size="small" disabled={i === 0} onClick={() => move(i, -1)}>↑</IconButton>
            <IconButton aria-label={`Move choice ${i + 1} down`} size="small" disabled={i === choices.length - 1} onClick={() => move(i, 1)}>↓</IconButton>
            <IconButton aria-label={`Remove choice ${i + 1}`} size="small" onClick={() => onChange('choices', choices.filter((_, j) => j !== i))}>✕</IconButton>
          </Stack>
        ))}
      </Stack>
      <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
        {kind !== 'text' && <Button size="small" onClick={() => add('space')}>Add room</Button>}
        {kind !== 'space' && <Button size="small" onClick={() => add('text')}>Add free choice</Button>}
      </Stack>
    </Box>
  );
};

/** A choice among fixed values, with "as the routine" on a task of one. */
const Choice = ({ label, field, options, labels, values, onChange, inherited, helperText, empty }) => (
  <TextField label={label} select fullWidth slotProps={native} value={values[field]} helperText={helperText}
    onChange={(e) => onChange(field, e.target.value)}>
    {inherited
      ? <option value="">{`(As the routine: ${labels[inherited[field]] || 'none'})`}</option>
      : empty && <option value="">{empty}</option>}
    {options.map((o) => <option key={o} value={o}>{labels[o]}</option>)}
  </TextField>
);

/** A choice among documents by id: groups, workshops, spaces, certificates. */
const IdChoice = ({ label, field, options, values, onChange, inherited, empty, helperText, disabled = false }) => {
  const nameOf = (id) => options.find((o) => o.value === id)?.label || id;
  return (
    <TextField label={label} select fullWidth slotProps={native} value={values[field]} helperText={helperText} disabled={disabled}
      onChange={(e) => onChange(field, e.target.value)}>
      <option value="">{inherited?.[field] ? `(As the routine: ${nameOf(inherited[field])})` : empty}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </TextField>
  );
};

/** The steps of the checklist, each a field, with one more to add. */
const Steps = ({ values, onChange, inherited }) => {
  const steps = values.checklist;
  const set = (next) => onChange('checklist', next.length ? next : ['']);
  const placeholderSteps = inherited?.checklist?.length && !steps.some((s) => s.trim()) ? inherited.checklist : null;
  return (
    <Box sx={{ mb: 2 }}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Steps (shown numbered, not ticked off){placeholderSteps ? `. As the routine: ${placeholderSteps.join(' · ')}` : ''}
      </Typography>
      <Stack spacing={1}>
        {steps.map((step, i) => (
          <Stack key={i} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography sx={{ width: 24, textAlign: 'right' }} color="text.secondary">{i + 1}.</Typography>
            <TextField size="small" fullWidth value={step} aria-label={`Step ${i + 1}`}
              onChange={(e) => set(steps.map((s, j) => (j === i ? e.target.value : s)))} />
            <IconButton aria-label={`Remove step ${i + 1}`} size="small" onClick={() => set(steps.filter((_, j) => j !== i))}>✕</IconButton>
          </Stack>
        ))}
      </Stack>
      <Button size="small" sx={{ mt: 1 }} onClick={() => set([...steps, ''])}>Add step</Button>
    </Box>
  );
};

/** A handling with what it asks for: a comment (which some must have) or a group. */
const ActionDialog = ({ action, groups, busy, onSubmit, onClose }) => {
  const [comment, setComment] = useState('');
  const [groupId, setGroupId] = useState('');
  if (!action) return null;
  const needsComment = NEEDS_COMMENT.includes(action);
  const needsGroup = NEEDS_GROUP.includes(action);
  const missing = (needsComment && !comment.trim()) || (needsGroup && !groupId);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <Box component="form" onSubmit={(e) => { e.preventDefault(); if (!missing) onSubmit({ comment: comment.trim() || null, ...(needsGroup ? { groupId } : {}) }); }}>
        <DialogTitle>{ACTION_LABELS[action]}</DialogTitle>
        <DialogContent>
          {needsGroup && (
            <TextField label="Group" select fullWidth required slotProps={native} sx={{ mt: 1, mb: 2 }} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <option value="">(Choose a group)</option>
              {groups.map((g) => <option key={g._id} value={g._id}>{g.name?.sv || g._id}</option>)}
            </TextField>
          )}
          <TextField label={needsComment ? 'Comment (required)' : 'Comment (optional)'} multiline minRows={2} fullWidth required={needsComment}
            sx={{ mt: needsGroup ? 0 : 1 }} value={comment} onChange={(e) => setComment(e.target.value)}
            helperText={action === 'return' ? 'What is missing: it goes back to the one who did it.' : 'Written in the log.'} />
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={busy || missing}>{ACTION_LABELS[action]}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};

/** The log, oldest first, with a box for a comment of one's own. */
const Log = ({ lines, canComment, busy, onComment }) => {
  const [comment, setComment] = useState('');
  return (
    <>
      <TabToolbar note="Every step, change and comment, oldest first. Lines are never removed." />
      {!lines.length && <Typography color="text.secondary" sx={{ mb: 2 }}>Nothing yet.</Typography>}
      <Box component="ol" sx={{ listStyle: 'none', p: 0, m: 0, mb: 3 }}>
        {lines.map((l) => (
          <Box component="li" key={l._id} sx={{ py: 1, borderBottom: 1, borderColor: 'divider' }}>
            <Typography variant="body2">
              <strong>{LOG_LABELS[l.type] || l.type}</strong>
              {l.type === 'assigned' && l.to ? `: ${l.to}` : ''}
              {l.type === 'edited' && l.fields?.length ? ` (${l.fields.join(', ')})` : ''}
              {l.choicesLeft?.length ? ` (not done: ${l.choicesLeft.map((n) => choiceLabel(n, 'sv')).join(', ')})` : ''}
              {l.type !== 'assigned' && STATUS_LABELS[l.to] && STATUS_LABELS[l.to] !== LOG_LABELS[l.type] ? ` → ${STATUS_LABELS[l.to]}` : ''}
              <Typography component="span" variant="body2" color="text.secondary">{` · ${l.memberName || 'Admin'} · ${dateTime(l.at)}`}</Typography>
            </Typography>
            {l.comment && <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>{l.comment}</Typography>}
            {l.imageUrl && <Box component="img" src={l.imageUrl} alt="Photo in the log" sx={{ mt: 1, maxWidth: 240, borderRadius: 1 }} />}
          </Box>
        ))}
      </Box>
      {canComment && (
        <Box component="form" onSubmit={(e) => { e.preventDefault(); onComment(comment.trim()); setComment(''); }}>
          <TextField label="Comment" multiline minRows={2} fullWidth value={comment} onChange={(e) => setComment(e.target.value)} sx={{ mb: 1 }} />
          <Button type="submit" variant="outlined" disabled={busy || !comment.trim()}>Add comment</Button>
        </Box>
      )}
    </>
  );
};

/**
 * Add a routine (`kind` 'routine') or a task of Att göra, or show and change
 * one in tabs: its details (saved with Save), its image, a routine's tasks,
 * and the log. Above the tabs, the group's handlings it allows now
 * (`detail.actions`): publish, approve, confirm and the rest. On a task of a
 * routine (`routine`) an empty field is the routine's, shown greyed.
 *
 * @param {{ kind: 'routine'|'task', isNew: boolean, doc?: object, routine?: object, detail?: object,
 *           values: object, onChange: (field, value) => void, onSave: (mode?: string) => void,
 *           busy?: boolean, error?: string, notice?: string,
 *           groups: Array<{ _id, name }>, areaOf: (groupId) => string|null,
 *           spaceOptions: Array<{ value, label }>, certificates?: Array<{ _id, name }>,
 *           contact?: { _id, name, mid }|null, onContact: (member|null) => void, searchMembers: (q) => Promise,
 *           uploading?: boolean, onUploadImage?: (file) => void, onRemoveImage?: () => void,
 *           onAct?: (action, payload) => void, onDelete?: () => void, tab?: string, onTab?: (tab) => void }} props
 *   `detail` is todo.detail's answer (common/server/todo/admin.js).
 */
export const TodoForm = ({
  kind, isNew, doc, routine = null, detail = null, values, onChange, onSave, busy = false, error, notice,
  groups, areaOf = () => null, spaceOptions, certificates = [], contact = null, onContact, searchMembers,
  uploading = false, onUploadImage, onRemoveImage, onAct, onDelete, tab = 'details', onTab,
}) => {
  const [confirming, setConfirming] = useState(false);
  const [action, setAction] = useState(null);
  const routines = kind === 'routine';
  const tabs = [['details', 'Details'], ['image', 'Image'], ...(routines ? [['tasks', 'Tasks']] : []), ['log', 'Log']];
  const shown = tabs.some(([t]) => t === tab) ? tab : 'details';
  const inherited = routine;
  const name = doc?.name || routine?.name || '';
  const groupOptions = groups.map((g) => ({ value: g._id, label: g.name?.sv || g._id }));
  const certificateOptions = certificates.map((c) => ({ value: c._id, label: c.name?.sv || c._id }));
  const missing = todoMissing(values, routine ? { ...routine, groupId: routine.groupId } : null);
  const handlings = ACTION_ORDER.filter((a) => detail?.actions?.includes(a));
  const deletable = !isNew && (!routines || detail?.taskCount === 0);
  const groupName = (id) => groupOptions.find((o) => o.value === id)?.label;

  const form = (
    <Box component="form" onSubmit={(e) => { e.preventDefault(); onSave(); }}>
      <FormCard title="What is to be done" kind={kind}>
        <Stack spacing={2} sx={{ mb: 2 }}>
          <TextField label="Name" required={!inherited} fullWidth value={values.name} placeholder={inherited?.name}
            slotProps={inherited?.name ? { inputLabel: { shrink: true } } : undefined} onChange={(e) => onChange('name', e.target.value)} />
          <TextField label="Instruction" required={!inherited} multiline minRows={3} fullWidth value={values.instruction} placeholder={inherited?.instruction}
            slotProps={inherited?.instruction ? { inputLabel: { shrink: true } } : undefined} onChange={(e) => onChange('instruction', e.target.value)} />
        </Stack>
        <Steps values={values} onChange={onChange} inherited={inherited} />
        <TextField label="What done means" multiline minRows={2} fullWidth sx={{ mb: 2 }} value={values.doneMeans} placeholder={inherited?.doneMeans}
          slotProps={inherited?.doneMeans ? { inputLabel: { shrink: true } } : undefined} onChange={(e) => onChange('doneMeans', e.target.value)}
          helperText="Needed to publish at the levels Experienced member and Self-reliant." />
      </FormCard>
      <FormCard title="Where and who" kind={kind}>
        <Stack spacing={2} sx={{ mb: 2 }}>
          {inherited ? (
            <TextField label="Responsible group" fullWidth disabled value={groupName(routine.groupId) || '(None)'} helperText="A task of a routine is the routine's group's." />
          ) : (
            <IdChoice label="Responsible group" field="groupId" options={groupOptions} values={values} onChange={onChange} empty="(None yet: the board assigns one)"
              helperText="Its members, and for an activity group the steering group above it, publish, confirm and close." />
          )}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField label="Shown at" fullWidth disabled value={areaOf(inherited ? routine.groupId : values.groupId) || '(None)'}
              helperText="The workshop, area of interest or course its group belongs to." />
            <IdChoice label="Space" field="spaceId" options={spaceOptions} values={values} onChange={onChange} inherited={inherited} empty="(None)" />
          </Stack>
          <MemberSelect label="Whom to ask" value={contact} onChange={onContact} search={searchMembers}
            helperText={inherited?.contactMemberId && !values.contactMemberId
              ? 'Empty: the routine\'s. Needed to publish at the level Self-reliant.'
              : 'Needed to publish at the level Self-reliant. Board and admin may choose anyone.'} />
          {routines && <RoutineChoices choices={values.choices || []} spaceOptions={spaceOptions} onChange={onChange} />}
        </Stack>
      </FormCard>
      <FormCard title="How" kind={kind}>
        <Stack spacing={2} sx={{ mb: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <Choice label="Estimate" field="estimate" options={ESTIMATES} labels={ESTIMATE_LABELS} values={values} onChange={onChange} inherited={inherited} empty="(Choose)" />
            <Choice label="Level" field="level" options={LEVELS} labels={LEVEL_LABELS} values={values} onChange={onChange} inherited={inherited} empty="(Choose)"
              helperText="Who it suits." />
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <Choice label="Confirmation" field="confirmation" options={CONFIRMATIONS} labels={CONFIRMATION_LABELS} values={values} onChange={onChange} inherited={inherited} />
            <Choice label="Photo of the result" field="resultPhoto" options={RESULT_PHOTOS} labels={RESULT_PHOTO_LABELS} values={values} onChange={onChange} inherited={inherited} />
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <Choice label="Working together" field="sharing" options={SHARINGS} labels={SHARING_LABELS} values={values} onChange={onChange} inherited={inherited}
              helperText="Whether others can help once someone has taken it." />
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <IdChoice label="Required certificate" field="requiredCertificateId" options={certificateOptions} values={values} onChange={onChange} inherited={inherited} empty="(None)" />
            <IdChoice label="Required group" field="requiredGroupId" options={groupOptions} values={values} onChange={onChange} inherited={inherited} empty="(None)"
              helperText="Only its active members may take it." />
          </Stack>
        </Stack>
      </FormCard>
      {missing.publish.length > 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {missing.save.length ? `To save at all it needs: ${missingText(missing.save)}. ` : ''}
          To publish it needs: {missingText(missing.publish)}.
        </Alert>
      )}
      <Stack direction="row" spacing={1}>
        {isNew ? (
          <>
            <Button variant="contained" disabled={busy || missing.publish.length > 0} onClick={() => onSave(routines ? 'publish' : 'post')}>
              {routines ? 'Publish' : 'Post open'}
            </Button>
            <Button variant="outlined" disabled={busy || missing.save.length > 0} onClick={() => onSave('draft')}>Save as draft</Button>
          </>
        ) : (
          <Button type="submit" variant="contained" disabled={busy || !detail?.actions?.includes('edit')}>Save</Button>
        )}
        <Button href={listPath(kind)}>{isNew ? 'Cancel' : 'Back'}</Button>
      </Stack>
    </Box>
  );

  const people = !isNew && [
    detail?.createdByName && `Written by ${detail.createdByName}, ${dateTime(doc.createdAt)}`,
    detail?.choiceNames?.length > 0 && `for ${detail.choiceNames.join(', ')}`,
    detail?.takenByName && `taken by ${detail.takenByName}`,
    detail?.helperNames?.length > 0 && `${doc.status === 'inProgress' ? 'helped by' : 'with'} ${detail.helperNames.join(', ')}`,
    detail?.doneByName && `done by ${detail.doneByName}${doc.doneAt ? `, ${dateTime(doc.doneAt)}` : ''}`,
  ].filter(Boolean).join(' · ');

  return (
    <Box>
      <Link href={listPath(kind)} underline="hover" variant="body2">← {routines ? 'Routines' : 'Tasks'}</Link>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mt: 0.5, mb: 1, flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="h4" component="h1">
          {isNew ? `Add ${NOUN[kind]}` : `${routines ? 'Routine' : 'Task'}: ${name}`}
          {doc && <Chip size="small" sx={{ ml: 1, verticalAlign: 'middle' }} color={STATUS_COLORS[doc.status] || 'default'} label={STATUS_LABELS[doc.status] || doc.status} />}
        </Typography>
        {deletable && <Button color="error" variant="outlined" onClick={() => setConfirming(true)}>Delete {NOUN[kind]}</Button>}
      </Stack>
      {people && <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{people}</Typography>}
      {routine && (
        <Typography variant="body2" sx={{ mb: 1 }}>
          Of the routine <Link href={todoPath('routine', routine._id)}>{routine.name}</Link>: what it leaves empty is the routine's.
        </Typography>
      )}
      {routines && !detail?.underway && detail?.choices?.some((c) => c.busy) && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {`${detail.choices.filter((c) => c.busy).length} of ${detail.choices.length} choices under way: `}
          {detail.choices.filter((c) => c.busy).map((c) => choiceLabel(c.label, 'sv')).join(', ')}.
        </Typography>
      )}
      {routines && detail?.underway && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {UNDERWAY_LABELS[detail.underway.status]}:
          {' '}members take or do that task, not the routine{detail.choices ? ' (it is for every choice)' : ''}, until it is done.
        </Typography>
      )}
      {handlings.length > 0 && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mb: 2, mt: 1 }}>
          {handlings.map((a) => (
            <Button key={a} variant={a === handlings[0] ? 'contained' : 'outlined'} disabled={busy} onClick={() => setAction(a)}>{ACTION_LABELS[a]}</Button>
          ))}
        </Stack>
      )}
      {isNew && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {routines
            ? 'A routine is something that needs doing again and again; members take it or report it done in the app. The image is added on its page once it exists.'
            : 'A task is something to do once. Posted open, any active member who holds what it requires may take it. The image is added on its page once it exists.'}
        </Typography>
      )}
      {!isNew && routines && !deletable && detail && (
        <Alert severity="info" sx={{ mb: 2 }}>This routine can not be deleted while it has tasks; archive it instead.</Alert>
      )}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}

      {isNew ? <Box sx={{ maxWidth: FORM_WIDTH }}>{form}</Box> : (
        <>
          <PageTabs
            tabs={tabs.map(([value, label]) => ({
              value, label, count: value === 'tasks' ? detail?.taskCount : value === 'log' ? detail?.log?.length : undefined,
            }))}
            value={shown} onChange={onTab} href={(t) => todoPath(kind, doc._id, t)} />
          <TabPanel value="details" shown={shown} label="Details" form>{form}</TabPanel>
          <TabPanel value="image" shown={shown} label="Image" form>
            <>
              <TabToolbar note={routines
                ? 'Shows what is to be done; its tasks show it too, unless they have one of their own.'
                : `Shows what is to be done.${routine && !detail?.ownImage ? ' This is the routine\'s; one uploaded here is the task\'s own.' : ''}`} />
              <ImageField src={detail?.imageUrl} alt={name} accept="image/jpeg,image/png,image/webp,image/heic"
                onUpload={onUploadImage} onRemove={routine && !detail?.ownImage ? undefined : onRemoveImage} uploading={uploading} />
            </>
          </TabPanel>
          {routines && (
            <TabPanel value="tasks" shown={shown} label="Tasks">
              <>
                <TabToolbar note={`The times it has been done or is being done, those under way first.${detail?.tasks?.more ? ` The first ${detail.tasks.rows.length} are shown.` : ''}`} />
                <DataList
                  rows={(detail?.tasks?.rows || []).map((r) => ({ ...r, _id: r.taskId }))}
                  columns={[
                    { field: 'status', headerName: 'Step', width: 140, valueGetter: (v) => STATUS_LABELS[v] || v,
                      renderCell: ({ row }) => <Link href={taskPath(row.taskId)}>{STATUS_LABELS[row.status] || row.status}</Link> },
                    { field: 'byName', headerName: 'By', flex: 1, valueGetter: (v) => v || '' },
                    { field: 'at', headerName: 'When', width: 170, valueGetter: (v) => (v ? new Date(v) : null), valueFormatter: (v) => (v ? dateTime(v) : '') },
                  ]}
                  rowHref={(r) => taskPath(r.taskId)}
                  empty="Not done yet."
                />
              </>
            </TabPanel>
          )}
          <TabPanel value="log" shown={shown} label="Log" form>
            <Log lines={detail?.log || []} canComment={!!detail?.actions?.includes('comment')} busy={busy}
              onComment={(comment) => onAct('comment', { comment })} />
          </TabPanel>
        </>
      )}

      <ActionDialog key={action || 'none'} action={action} groups={groups} busy={busy}
        onClose={() => setAction(null)} onSubmit={(payload) => { const a = action; setAction(null); onAct(a, payload); }} />
      <Dialog open={confirming} onClose={() => setConfirming(false)}>
        <DialogTitle>Delete this {NOUN[kind]}?</DialogTitle>
        <DialogContent><DialogContentText>“{name}” is deleted for good, with its log and photos.</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)}>Cancel</Button>
          <Button color="error" variant="contained" disabled={busy} onClick={() => { setConfirming(false); onDelete(); }}>Delete</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
