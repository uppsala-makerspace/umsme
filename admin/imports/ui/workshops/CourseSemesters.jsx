import React, { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { DataList } from '../components/DataList';
import { DateField } from '../components/DateField';
import { MemberSelect } from '../components/MemberSelect';
import { TabPart, TabToolbar } from '../components/PageTabs';
import { memberPath } from '../members/paths';

const native = { select: { native: true }, inputLabel: { shrink: true } };
const FEES = { paid: ['Paid', 'success'], unpaid: ['Not paid', 'warning'], waived: ['Fee waived', 'default'] };
const isoDay = (date) => (date ? new Date(date).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) : '');
const emptyValues = { nameSv: '', nameEn: '', start: '', end: '', storeItemId: '', enrolmentOpen: true };
const valuesOf = (s) => ({
  nameSv: s.name?.sv || '', nameEn: s.name?.en || '', start: isoDay(s.start), end: isoDay(s.end),
  storeItemId: s.storeItemId || '', enrolmentOpen: !!s.enrolmentOpen,
});

/**
 * A course's semesters (common/server/courses/), latest first: adding and
 * changing one (its days, the store item its fee is paid with, none for a free
 * one, and whether it takes enrolments), and each one's participants, with
 * who pays, whether their fee is paid or waived and how often they came;
 * adding one, removing one, waiving a fee.
 *
 * @param {{ data: { semesters, storeItems }|null, rosters: Object<string, Array>, busy?: boolean, error?: string,
 *           search: (q) => Promise<object[]>, on: { save, remove, open, add, removeEnrolment, waive } }} props
 *   `rosters` by semester id, as courses.roster returns them, for those opened.
 */
export const CourseSemesters = ({ data, rosters = {}, busy = false, error, search, on }) => {
  const [editing, setEditing] = useState(null); // { _id|null, values }
  const [adding, setAdding] = useState(null);
  if (!data) return <Typography color="text.secondary">Loading…</Typography>;
  const { semesters, storeItems } = data;
  const set = (field) => (e) => {
    const value = e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e;
    setEditing((ed) => ({ ...ed, values: { ...ed.values, [field]: value } }));
  };
  const form = editing && (
    <Box sx={{ p: 2, mb: 2, border: 1, borderColor: 'divider', borderRadius: 1, maxWidth: 700 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
        <TextField label="Name (Swedish)" fullWidth value={editing.values.nameSv} onChange={set('nameSv')} />
        <TextField label="Name (English)" fullWidth value={editing.values.nameEn} onChange={set('nameEn')} />
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
        <DateField label="First day" value={editing.values.start} onChange={set('start')} />
        <DateField label="Last day" value={editing.values.end} onChange={set('end')} />
      </Stack>
      <TextField select fullWidth label="Web shop item" slotProps={native} value={editing.values.storeItemId} onChange={set('storeItemId')}
        helperText="The semester's fee is paid with it, per participant. None: the semester is free." sx={{ mb: 1 }}>
        <option value="">(Free)</option>
        {storeItems.map((i) => <option key={i._id} value={i._id}>{i.name?.sv || i.code}{typeof i.price === 'number' ? ` (${i.price} kr)` : ''}</option>)}
      </TextField>
      <FormControlLabel control={<Checkbox checked={editing.values.enrolmentOpen} onChange={set('enrolmentOpen')} />} label="Takes enrolments" />
      <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
        <Button variant="contained" disabled={busy || !editing.values.nameSv.trim() || !editing.values.start || !editing.values.end}
          onClick={() => on.save(editing._id, editing.values).then((ok) => ok !== false && setEditing(null))}>Save</Button>
        <Button onClick={() => setEditing(null)}>Cancel</Button>
        {editing._id && <Button color="error" disabled={busy} onClick={() => on.remove(editing._id).then((ok) => ok !== false && setEditing(null))}>Remove semester</Button>}
      </Stack>
    </Box>
  );
  const columns = (semester) => [
    { field: 'name', headerName: 'Participant', flex: 1, minWidth: 180, renderCell: ({ row }) => <a href={memberPath(row.memberId)}>{row.name}</a> },
    { field: 'payerName', headerName: 'Enrolled by', flex: 1, minWidth: 160 },
    {
      field: 'fee', headerName: 'Fee', width: 130,
      renderCell: ({ value }) => (FEES[value] ? <Chip size="small" color={FEES[value][1]} variant="outlined" label={FEES[value][0]} /> : 'free'),
    },
    { field: 'attended', headerName: 'Came', width: 100, valueGetter: (value, row) => `${row.attended} of ${row.eventsSoFar}` },
    {
      field: 'actions', headerName: '', width: 230, sortable: false, filterable: false,
      renderCell: ({ row }) => (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', height: '100%' }}>
          {(row.fee === 'unpaid' || row.fee === 'waived') && (
            <Button size="small" disabled={busy} onClick={() => on.waive(semester._id, row._id, row.fee === 'unpaid')}>{row.fee === 'unpaid' ? 'Waive fee' : 'Undo waive'}</Button>
          )}
          <Button size="small" color="error" disabled={busy} onClick={() => on.removeEnrolment(semester._id, row._id)}>Remove</Button>
        </Stack>
      ),
    },
  ];
  return (
    <Box>
      <TabToolbar note="Members enrol in a semester as a whole, and pay its fee apart, in the web shop.">
        {!editing && <Button size="small" variant="outlined" onClick={() => setEditing({ _id: null, values: emptyValues })}>Add semester</Button>}
      </TabToolbar>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {editing && !editing._id && form}
      {semesters.length === 0 && !editing && <Typography color="text.secondary">No semesters yet.</Typography>}
      {semesters.map((s) => (
        <TabPart key={s._id}
          title={`${s.name?.sv} · ${isoDay(s.start)} – ${isoDay(s.end)}${s.enrolmentOpen ? '' : ' · closed'}`}
          count={rosters[s._id] ? rosters[s._id].length : undefined}
          actions={<>
            <Button size="small" onClick={() => setEditing({ _id: s._id, values: valuesOf(s) })}>Edit</Button>
            {!rosters[s._id] && <Button size="small" onClick={() => on.open(s._id)}>Participants</Button>}
          </>}>
          {editing?._id === s._id && form}
          {rosters[s._id] && (
            <>
              <DataList rows={rosters[s._id]} columns={columns(s)} empty="Nobody is enrolled." />
              <Box sx={{ mt: 1, maxWidth: 480 }}>
                <MemberSelect label="Add a participant" value={adding?.semesterId === s._id ? adding.member : null} search={search}
                  onChange={(member) => { if (member) on.add(s._id, member._id); setAdding(null); }} />
              </Box>
            </>
          )}
        </TabPart>
      ))}
    </Box>
  );
};
