import React from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { DataList } from '../components/DataList';
import { dateColumn, linkColumn } from '../components/columns';
import { STATUS_LABELS, STATUS_COLORS, LEVEL_LABELS, ESTIMATE_LABELS } from './labels';
import { addPath, todoPath } from './paths';

// Which tasks the list shows: those still to be done or decided, those
// ended, or every one.
export const TASK_FILTERS = {
  current: ['draft', 'proposed', 'open', 'inProgress', 'toConfirm'],
  ended: ['done', 'closed'],
  all: null,
};

const statusColumn = {
  field: 'status',
  headerName: 'Step',
  width: 130,
  valueGetter: (value) => STATUS_LABELS[value] || value,
  renderCell: ({ row }) => <Chip size="small" label={STATUS_LABELS[row.status] || row.status} color={STATUS_COLORS[row.status] || 'default'} />,
};

/**
 * The routines (`kind` 'routine') or the tasks of Att göra, drafts too, as
 * rows from the method todo.list (common/server/todo/admin.js). The tasks
 * by `filter` (TASK_FILTERS), changed with `onFilter`.
 *
 * @param {{ kind: 'routine'|'task', loading: boolean, rows: object[], error?: string,
 *           filter?: string, onFilter?: (filter) => void }} props
 */
export const TodoList = ({ kind, loading, rows, error, filter = 'current', onFilter }) => {
  const routines = kind === 'routine';
  const statuses = routines ? null : TASK_FILTERS[filter];
  const shown = statuses ? rows.filter((r) => statuses.includes(r.status)) : rows;
  const columns = [
    linkColumn('name', 'Name', (r) => todoPath(kind, r._id), { flex: 1, minWidth: 220 }),
    statusColumn,
    { field: 'groupName', headerName: 'Responsible group', width: 200, valueGetter: (value) => value || '' },
    { field: 'workshopName', headerName: 'Shown at', width: 180, valueGetter: (value) => value || '' },
    { field: 'level', headerName: 'Level', width: 150, valueGetter: (value) => LEVEL_LABELS[value] || '' },
    { field: 'estimate', headerName: 'Estimate', width: 120, valueGetter: (value) => ESTIMATE_LABELS[value] || '' },
    ...(routines ? [] : [
      { field: 'routineName', headerName: 'Of routine', width: 180, valueGetter: (value) => value || '' },
      { field: 'choiceNames', headerName: 'For', width: 160, valueGetter: (value) => value || '' },
      { field: 'takenByName', headerName: 'Taken or done by', width: 180, valueGetter: (value, row) => row.takenByName || row.doneByName || '' },
      dateColumn('doneAt', 'Done'),
    ]),
    { field: 'createdByName', headerName: 'Written by', width: 170, valueGetter: (value) => value || '' },
    dateColumn('updatedAt', 'Changed'),
  ];
  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h4" component="h1">{routines ? 'Routines' : 'Tasks'}</Typography>
        <Button variant="contained" href={addPath(kind)}>{routines ? 'Add routine' : 'Add task'}</Button>
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {routines
          ? 'What needs doing again and again, for members to take or report done in the app (Att göra). Drafts and proposals are listed too.'
          : 'Each time something is done: of a routine, or on its own. A task of a routine takes what it leaves empty from the routine.'}
      </Typography>
      {!routines && (
        <ToggleButtonGroup size="small" exclusive value={filter} onChange={(e, next) => next && onFilter?.(next)} sx={{ mb: 2 }}>
          <ToggleButton value="current">Under way</ToggleButton>
          <ToggleButton value="ended">Done and closed</ToggleButton>
          <ToggleButton value="all">All</ToggleButton>
        </ToggleButtonGroup>
      )}
      {error && <Typography color="error" sx={{ mb: 2 }}>{error}</Typography>}
      <DataList
        rowHref={(r) => todoPath(kind, r._id)}
        rows={shown}
        columns={columns}
        loading={loading}
        empty={routines ? 'No routines yet.' : 'No tasks here.'}
        defaultSort={{ field: 'updatedAt', sort: 'desc' }}
      />
    </Box>
  );
};
