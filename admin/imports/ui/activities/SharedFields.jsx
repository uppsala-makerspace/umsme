import React from 'react';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { FormCard } from './FormCard';
import { ClockField } from '../components/ClockField';
import { usualMinutes } from '/imports/common/lib/activityValues';
import { PARTICIPANTS } from '/imports/common/lib/activityRules';

// The languages an activity or an event may be held in (LANGUAGES in activityRules.js).
const LANGUAGE_OPTIONS = [
  { value: 'sv', label: 'Swedish' },
  { value: 'en', label: 'English' },
  { value: 'svOrEn', label: 'Swedish or English, depending on who comes' },
  { value: 'svAndEn', label: 'Swedish and English' },
];

export const native = { select: { native: true }, inputLabel: { shrink: true } };

const yesNo = (value) => (value ? 'yes' : 'no');

// Who may take part (PARTICIPANTS).
const PARTICIPANT_LABELS = { anyone: 'Anyone may take part', members: 'Members only', lab: 'Lab members only' };

/**
 * A yes/no field. On an activity a checkbox; on an event a choice of yes and
 * no, and, on an event of an activity (`inherited`), "as the activity" too.
 */
export const FlagField = ({ name, label, values, onChange, inherited = null, event = false }) => (event ? (
  <TextField label={label} select fullWidth slotProps={native} value={values[name] || (inherited ? '' : 'no')} onChange={(e) => onChange(name, e.target.value)}>
    {inherited && <option value="">{`(As the activity: ${yesNo(inherited[name])})`}</option>}
    <option value="yes">Yes</option>
    <option value="no">No</option>
  </TextField>
) : (
  <FormControlLabel label={label} control={<Checkbox checked={!!values[name]} onChange={(e) => onChange(name, e.target.checked)} />} />
));

/**
 * The fields an activity and an event share. On an event of an activity
 * (`inherited` is the activity) an empty field is the activity's: its value
 * shows greyed in the field, and a choice offers "as the activity". On an
 * activity, and a free-standing event, they are the thing's own.
 *
 * @param {{ values: object, onChange: (field, value) => void, inherited?: object|null, event?: boolean,
 *           categories: Array<{ _id, name }>, workshopOptions: Array<{ value, label }>,
 *           spaceOptions: Array<{ value, label }>, certificates?: Array<{ _id, name }>,
 *           storeItems?: Array<{ _id, name, code, price, status }>,
 *           groupWorkshops?: Object<string, string>, afterDescription?: React.ReactNode }} props
 *   `storeItems` are what one may pay for it with: the item members pay with, and others; none is free.
 *   `event` makes the yes/no fields three-way (yes, no, as the activity) rather than checkboxes.
 *   `afterDescription` is drawn between the first card and the rest (an activity's Visibility).
 *   `groupWorkshops` (group id → workshop id) names the workshop an empty
 *   workshop field stands for: the group's (groupWorkshopIds).
 */
export const SharedFields = ({ values, onChange, inherited = null, event = false, categories, workshopOptions, spaceOptions, certificates = [], storeItems = [], groupWorkshops = {}, afterDescription = null }) => {
  const from = (field, lang) => {
    const value = lang ? inherited?.[field]?.[lang] : inherited?.[field];
    return value === undefined || value === null || value === '' ? undefined : String(value);
  };
  const text = (name, { field = name, lang, inputMode } = {}) => {
    const placeholder = inherited ? from(field, lang) : undefined;
    return {
      value: values[name],
      onChange: (e) => onChange(name, e.target.value),
      placeholder,
      slotProps: {
        ...(inputMode ? { htmlInput: { inputMode } } : {}),
        ...(placeholder ? { inputLabel: { shrink: true } } : {}),
      },
    };
  };
  const labelOf = (options, id) => options.find((o) => o.value === id)?.label || id;
  // The web shop's items, hidden ones only when already chosen.
  const itemOptions = storeItems
    .filter((i) => i.status === 'available' || [values.memberStoreItemId, values.nonMemberStoreItemId, inherited?.memberStoreItemId, inherited?.nonMemberStoreItemId].includes(i._id))
    .map((i) => ({
      value: i._id,
      label: `${i.name?.sv || i.code} (${typeof i.price === 'number' ? `${i.price} kr` : 'amount of one\'s choosing'})${i.status === 'available' ? '' : ', hidden'}`,
    }));
  const none = (field, options, empty) => (inherited?.[field]
    ? `(As the activity: ${labelOf(options, inherited[field])})`
    : empty);
  // The workshop left empty: the activity's (its own, or its group's), or on
  // an activity or a free-standing event the group's.
  const noWorkshop = () => {
    if (inherited) {
      const id = inherited.workshopId || groupWorkshops[inherited.groupId];
      return id ? `(As the activity: ${labelOf(workshopOptions, id)})` : '(None)';
    }
    const id = groupWorkshops[values.groupId];
    return id ? `(From the group: ${labelOf(workshopOptions, id)})` : '(None)';
  };
  const categoryOptions = categories.map((c) => ({ value: c._id, label: c.name?.sv || c._id }));

  const kind = event ? 'event' : 'activity';
  const usual = event ? null : usualMinutes(values.startsAt, values.endsAt);
  const certificateOptions = certificates.map((c) => ({ value: c._id, label: c.name?.sv || c._id }));

  return (
    <>
      <FormCard title="Name and description" kind={kind}>
        <Stack spacing={2} sx={{ mb: 2 }}>
          <TextField label="Name (Swedish)" required={!inherited} fullWidth {...text('nameSv', { field: 'name', lang: 'sv' })} />
          <TextField label="Name (English)" fullWidth {...text('nameEn', { field: 'name', lang: 'en' })} />
          <TextField label="Description (Swedish, markdown)" multiline minRows={4} fullWidth {...text('descriptionSv', { field: 'description', lang: 'sv' })} />
          <TextField label="Description (English, markdown)" multiline minRows={4} fullWidth {...text('descriptionEn', { field: 'description', lang: 'en' })} />
          <TextField label="Category" select fullWidth slotProps={native} value={values.categoryId} onChange={(e) => onChange('categoryId', e.target.value)}>
            <option value="">{none('categoryId', categoryOptions, '(No category)')}</option>
            {categoryOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </TextField>
          <TextField label="Language" select fullWidth slotProps={native} value={values.language} onChange={(e) => onChange('language', e.target.value)}
            helperText="Swedish or English, depending on who comes: one language for the whole group (an introduction). Swedish and English: the host speaks either with each one (an open evening).">
            <option value="">{none('language', LANGUAGE_OPTIONS, '(Not stated)')}</option>
            {LANGUAGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </TextField>
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
          {/* An activity's usual times, without a day: each new event of it starts from them. */}
          {!event && <ClockField label="Usually starts" fullWidth helperText="A new event gets it" value={values.startsAt} onChange={(v) => onChange('startsAt', v)} />}
          {!event && <ClockField label="Usually ends" fullWidth helperText="A new event gets it" value={values.endsAt} onChange={(v) => onChange('endsAt', v)} />}
          {usual !== null
            ? <TextField label="Duration (minutes)" fullWidth disabled value={String(usual)} helperText="From its usual times" />
            : <TextField label="Duration (minutes)" fullWidth {...text('durationMinutes', { inputMode: 'numeric' })} />}
        </Stack>
        {/* What taking part costs: paid in the web shop, members with one item, others with another. */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
          {[['memberStoreItemId', 'Web shop item for members'], ['nonMemberStoreItemId', 'Web shop item for non-members']].map(([field, label]) => (
            <TextField key={field} label={label} select fullWidth slotProps={native} value={values[field]} onChange={(e) => onChange(field, e.target.value)}
              helperText="None: free. Those who come pay for it in the web shop, the event chosen.">
              <option value="">{none(field, itemOptions, '(None: free)')}</option>
              {itemOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </TextField>
          ))}
        </Stack>
      </FormCard>
      {afterDescription}
      <FormCard title="Where and contact" kind={kind}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
          <TextField label="Shown at workshop" select fullWidth slotProps={native} value={values.workshopId} onChange={(e) => onChange('workshopId', e.target.value)}
            helperText="A workshop or an area of interest. Left empty, the group's: that of the steering group the group is or is under.">
            <option value="">{noWorkshop()}</option>
            {workshopOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </TextField>
          <TextField label="Space" select fullWidth slotProps={native} value={values.spaceId} onChange={(e) => onChange('spaceId', e.target.value)}>
            <option value="">{none('spaceId', spaceOptions, '(No space)')}</option>
            {spaceOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </TextField>
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
          <TextField label="Slack channel" fullWidth {...text('slackChannel')} />
          <TextField label="Contact email" fullWidth {...text('contactEmail')} />
        </Stack>
      </FormCard>
      <FormCard title="Who can take part" kind={kind}>
        <TextField label="Who may take part" select fullWidth slotProps={native} sx={{ mb: 2 }}
          value={values.participants || (inherited ? '' : 'anyone')} onChange={(e) => onChange('participants', e.target.value)}
          helperText="Lab members are always members. For lab members, signing up asks for a current lab membership.">
          {inherited && <option value="">{`(As the activity: ${PARTICIPANT_LABELS[inherited.participants || 'anyone']})`}</option>}
          {PARTICIPANTS.map((p) => <option key={p} value={p}>{PARTICIPANT_LABELS[p]}</option>)}
        </TextField>
        <TextField label="Required certificate" select fullWidth slotProps={native} sx={{ mb: 2 }} value={values.requiredCertificateId}
          onChange={(e) => onChange('requiredCertificateId', e.target.value)} helperText="Applies when signing up: only those who hold it may.">
          <option value="">{none('requiredCertificateId', certificateOptions, '(None)')}</option>
          {certificateOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </TextField>
        <TextField label="Certificate it gives" select fullWidth slotProps={native} sx={{ mb: 2 }} value={values.targetCertificateId}
          onChange={(e) => onChange('targetCertificateId', e.target.value)}
          helperText="What those who take part may come away with: a host who may certify it gives it to those who came, or one asks for it.">
          <option value="">{none('targetCertificateId', certificateOptions, '(None)')}</option>
          {certificateOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </TextField>
      </FormCard>
    </>
  );
};
