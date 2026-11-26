import React, { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { DateField } from '../components/DateField';
import { ClockField } from '../components/ClockField';
import { ImageField } from '../components/ImageField';
import { FORM_WIDTH, PageTabs, TabPanel, TabToolbar } from '../components/PageTabs';
import { memberPath } from '../members/paths';
import { dateTime } from '../dates';
import { SharedFields, native } from './SharedFields';
import { RegistrationFields } from './RegistrationFields';
import { FormCard } from './FormCard';
import { HostsField } from './HostsField';
import { VisibilityFields } from './VisibilityFields';
import { StatusChip } from './eventColumns';
import { activityPath, eventPath } from './paths';
import { eventName } from '/imports/common/lib/activityValues';

const TABS = [['details', 'Details'], ['participants', 'Participants'], ['image', 'Image']];

/**
 * Add an event, or show and edit one in tabs: its details (saved with Save)
 * and its image. An event of an activity takes what it leaves empty from the
 * activity (`activity`), which the fields show greyed; a free-standing one
 * has its own name and group.
 *
 * @param {{ isNew: boolean, event?: object, activity?: object|null, values: object,
 *           onChange: (field, value) => void, onSave: () => void, busy?: boolean, error?: string, notice?: string,
 *           activities: Array<{ _id, name, groupId }>, groups: Array<{ _id, name }>, categories: Array<{ _id, name }>,
 *           workshopOptions: Array<{ value, label }>, spaceOptions: Array<{ value, label }>, groupName: (id) => string,
 *           hosts: Array<{ _id, name, mid }>, onAddHost: (member) => void, onRemoveHost: (memberId) => void,
 *           searchMembers: (query) => Promise<object[]>,
 *           imageUrl?: string, ownImage?: boolean, onUploadImage?: (file) => void, onRemoveImage?: () => void,
 *           uploading?: boolean, onDelete?: () => void, tab?: string, onTab?: (tab) => void,
 *           participants?: React.ReactNode, participantCount?: number, onMakeActivity?: () => void,
 *           groupMembers?: Array<{ _id, name, mid }> }} props
 *   `groupMembers` are the active members of the event's group, to pick hosts from.
 *   `participants` is the Participants tab's content (Participants, from the page).
 *   `imageUrl` is the image shown, the event's or its activity's; `ownImage` whether it is the event's.
 */
export const EventForm = ({
  isNew, event, activity = null, values, onChange, onSave, busy = false, error, notice, activities, groups, categories, certificates = [], storeItems = [],
  workshopOptions, spaceOptions, groupName, groupWorkshops = {}, hosts, onAddHost, onRemoveHost, searchMembers,
  imageUrl, ownImage = false, onUploadImage, onRemoveImage, uploading = false, onDelete, tab = 'details', onTab,
  participants = null, participantCount, onMakeActivity, groupMembers = [],
}) => {
  const shown = TABS.some(([t]) => t === tab) ? tab : 'details';
  const [confirming, setConfirming] = useState(false);
  const saved = event ? activities.find((a) => a._id === event.activityId) || null : null;
  const name = eventName(event, saved);
  const back = event?.activityId || (isNew && values.activityId)
    ? { href: activityPath(event?.activityId || values.activityId, 'events'), label: 'The activity' }
    : { href: '/events', label: 'Events' };
  const groupId = activity ? activity.groupId : values.groupId;

  const form = (
    <Box component="form" onSubmit={(e) => { e.preventDefault(); onSave(); }}>
      <FormCard title="The event" kind="event">
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
          <TextField label="Activity" select fullWidth slotProps={native} value={values.activityId} onChange={(e) => onChange('activityId', e.target.value)}>
            <option value="">(None: a free-standing event)</option>
            {activities.map((a) => <option key={a._id} value={a._id}>{a.name?.sv || a._id}</option>)}
          </TextField>
          {values.activityId ? (
            <TextField label="Group" fullWidth disabled value={activity?.groupId ? groupName(activity.groupId) || '' : 'The association'}
              helperText="The activity's" />
          ) : (
            <TextField label="Owning group" select fullWidth slotProps={native} value={values.groupId} onChange={(e) => onChange('groupId', e.target.value)}
              helperText="Those who may create activities in it may change the event.">
              <option value="">(The association: board and admin only)</option>
              {groups.map((g) => <option key={g._id} value={g._id}>{g.name?.sv || g._id}</option>)}
            </TextField>
          )}
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
          <DateField label="Day" required value={values.startDay} onChange={(v) => onChange('startDay', v)} />
          <ClockField label="Starts" required value={values.startTime} onChange={(v) => onChange('startTime', v)} />
          <ClockField label="Ends" value={values.endTime} onChange={(v) => onChange('endTime', v)}
            helperText="Empty: counted from the duration" />
          <DateField label="End day" value={values.endDay} onChange={(v) => onChange('endDay', v)}
            helperText="Empty: the same day" />
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
          <TextField label="Status" select slotProps={native} sx={{ minWidth: 220 }} value={values.status} onChange={(e) => onChange('status', e.target.value)}>
            {/* Awaiting or confirmed follows from the registrations; only calling off is a choice. */}
            {values.status === 'awaiting' && <option value="awaiting">Awaiting participants</option>}
            <option value="confirmed">Confirmed</option>
            <option value="cancelled">Cancelled</option>
          </TextField>
        </Stack>
      </FormCard>
      <VisibilityFields event values={values} onChange={onChange} inherited={values.activityId ? activity : null} />
      <FormCard title="Hosts" kind="event">
        <HostsField
          hosts={hosts} groupMembers={groupId ? groupMembers : null} groupName={groupId ? groupName(groupId) : undefined}
          onAdd={onAddHost} onRemove={onRemoveHost} search={searchMembers} href={(m) => memberPath(m._id)}
        />
      </FormCard>
      <SharedFields
        event values={values} onChange={onChange} inherited={values.activityId ? activity : null}
        categories={categories} workshopOptions={workshopOptions} spaceOptions={spaceOptions} certificates={certificates} storeItems={storeItems}
        groupWorkshops={groupWorkshops}
      />
      <RegistrationFields event values={values} onChange={onChange} inherited={values.activityId ? activity : null} />
      <Stack direction="row" spacing={1}>
        <Button type="submit" variant="contained" disabled={busy}>{isNew ? 'Add' : 'Save'}</Button>
        <Button href={back.href}>{isNew ? 'Cancel' : 'Back'}</Button>
      </Stack>
    </Box>
  );

  return (
    <Box>
      <Link href={back.href} underline="hover" variant="body2">← {back.label}</Link>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mt: 0.5, mb: 2 }}>
        <Typography variant="h4" component="h1">
          {isNew ? 'Add event' : `Event: ${name}, ${dateTime(event.start)}`}
          {event && <Box component="span" sx={{ ml: 1, verticalAlign: 'middle' }}><StatusChip status={event.status} /></Box>}
        </Typography>
        {!isNew && (
          <Stack direction="row" spacing={1}>
            {onMakeActivity && !event.activityId && (
              <Button variant="outlined" disabled={busy} onClick={onMakeActivity}>Make an activity of it</Button>
            )}
            <Button color="error" variant="outlined" onClick={() => setConfirming(true)}>Delete event</Button>
          </Stack>
        )}
      </Stack>
      {event?.calendarError && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          The Google calendar could not be updated; it is tried again every five minutes. {event.calendarError}
        </Alert>
      )}
      {event && !event.calendarError && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {event.googleEventId ? 'In the Google calendar.' : 'Not in the Google calendar: events shown on the website go there within five minutes.'}
        </Typography>
      )}
      {isNew && values.activityId && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          What you leave empty is the activity’s, as shown greyed. The image is uploaded on the page once the event exists.
        </Typography>
      )}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}

      {isNew ? <Box sx={{ maxWidth: FORM_WIDTH }}>{form}</Box> : (
        <>
          <PageTabs
            tabs={TABS.map(([value, label]) => ({ value, label, count: value === 'participants' ? participantCount : undefined }))}
            value={shown} onChange={onTab} href={(t) => eventPath(event._id, t)} />
          <TabPanel value="details" shown={shown} label="Details" form>{form}</TabPanel>
          <TabPanel value="participants" shown={shown} label="Participants">{participants}</TabPanel>
          <TabPanel value="image" shown={shown} label="Image" form>
            <>
              <TabToolbar note={ownImage || !imageUrl ? 'An event of an activity shows the activity’s image unless it has one of its own.' : 'This is the activity’s image; upload one to give the event its own.'} />
              <ImageField
                src={imageUrl} alt={name} accept="image/jpeg,image/png,image/webp,image/heic"
                onUpload={onUploadImage} onRemove={ownImage ? onRemoveImage : undefined} uploading={uploading}
              />
            </>
          </TabPanel>
        </>
      )}

      <Dialog open={confirming} onClose={() => setConfirming(false)}>
        <DialogTitle>Delete this event?</DialogTitle>
        <DialogContent><DialogContentText>“{name}” on {dateTime(event?.start)} is deleted for good, its image with it. To call it off but keep it, set its status to cancelled.</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)}>Cancel</Button>
          <Button color="error" variant="contained" disabled={busy} onClick={() => { setConfirming(false); onDelete(); }}>Delete</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
