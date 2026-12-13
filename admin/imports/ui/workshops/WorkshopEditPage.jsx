import { Meteor } from 'meteor/meteor';
import React, { useEffect, useState } from 'react';
import Typography from '@mui/material/Typography';
import { useNavigate, useQueryParam } from '../navigation';
import { useEditor } from '../components/useEditor';
import { useChoices } from '../groups/choices';
import { WorkshopForm } from './WorkshopForm';
import { CourseSemesters } from './CourseSemesters';
import { searchMembers } from '../groups/choices';
import { parseDay, zonedDate } from '/imports/common/lib/days';

// A day 'YYYY-MM-DD' as midnight, Swedish time.
const dayAt = (text) => {
  const day = parseDay(text);
  if (!day) return null;
  const [y, m, d] = day.split('-').map(Number);
  return zonedDate(y, m - 1, d);
};
import {
  useWorkshop, formValues, saveWorkshop, workshopDetails, removeWorkshop,
  uploadWorkshopImage, removeWorkshopImage, imageUrl,
} from './data';

/** /workshops/add without an id, /workshop/:_id with one. */
export const WorkshopEditPage = ({ _id }) => {
  const navigate = useNavigate();
  const { loading, workshop } = useWorkshop(_id);
  const choices = useChoices();
  const { values, setField, loaded, run, busy, error, setError, notice, setNotice } = useEditor({ doc: workshop, loading, toValues: formValues });
  const [details, setDetails] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [tab, setTab] = useQueryParam('tab');
  // A course's semesters and the participants of those opened.
  const [semesters, setSemesters] = useState(null);
  const [rosters, setRosters] = useState({});
  const [courseBusy, setCourseBusy] = useState(false);
  const [courseError, setCourseError] = useState(null);
  const isCourse = workshop?.kind === 'course';
  const loadSemesters = () => Meteor.callAsync('courses.semesters', _id).then(setSemesters, (e) => setCourseError(e.reason || e.message));
  useEffect(() => { if (_id && isCourse) loadSemesters(); }, [_id, isCourse]);
  const loadRoster = (semesterId) => Meteor.callAsync('courses.roster', semesterId)
    .then((rows) => setRosters((r) => ({ ...r, [semesterId]: rows })));
  const courseAct = async (action, after) => {
    setCourseBusy(true);
    setCourseError(null);
    try {
      await action();
      if (after) await after();
      return true;
    } catch (e) {
      setCourseError(e.reason || e.message);
      return false;
    } finally {
      setCourseBusy(false);
    }
  };

  // The steering group's members and the certificates follow what is saved.
  const savedVersion = workshop?.updatedAt?.getTime();
  useEffect(() => {
    if (_id) workshopDetails(_id).then(setDetails, (e) => setError(e.reason || e.message));
  }, [_id, savedVersion]);

  if (loading || choices.loading) return <Typography color="text.secondary">Loading…</Typography>;
  if (_id && !workshop) return <Typography color="text.secondary">There is no such workshop.</Typography>;

  const groups = choices.groups.filter((g) => g.type === 'steering');

  if (!_id) {
    return (
      <WorkshopForm
        isNew values={values} onChange={setField} busy={busy} error={error}
        groups={groups} spaceOptions={choices.spaceOptions} categoryOptions={choices.categoryOptions}
        onSave={() => run(() => saveWorkshop(values, null), { then: (id) => navigate(`/workshop/${id}`) })}
      />
    );
  }
  return (
    <WorkshopForm
      isNew={false}
      workshop={workshop}
      values={values}
      onChange={setField}
      onSave={() => run(() => saveWorkshop(values, loaded), { keep: 'all', then: () => setNotice('Saved.') })}
      busy={busy}
      error={error}
      notice={notice}
      groups={groups}
      spaceOptions={choices.spaceOptions}
      categoryOptions={choices.categoryOptions}
      details={details}
      imageUrl={imageUrl(workshop)}
      uploading={uploading}
      onUploadImage={(file) => { setUploading(true); run(() => uploadWorkshopImage(_id, file)).finally(() => setUploading(false)); }}
      onRemoveImage={() => run(() => removeWorkshopImage(_id))}
      onDelete={() => run(() => removeWorkshop(_id), { then: () => navigate('/workshops') })}
      tab={tab || 'details'} onTab={(next) => setTab(next === 'details' ? '' : next)}
      semesters={isCourse && (
        <CourseSemesters
          data={semesters} rosters={rosters} busy={courseBusy} error={courseError} search={searchMembers}
          on={{
            save: (semesterId, v) => courseAct(() => Meteor.callAsync('courses.saveSemester', _id, semesterId, {
              name: { sv: v.nameSv, en: v.nameEn || null }, start: dayAt(v.start), end: dayAt(v.end),
              storeItemId: v.storeItemId || null, enrolmentOpen: !!v.enrolmentOpen,
            }), loadSemesters),
            remove: (semesterId) => courseAct(() => Meteor.callAsync('courses.removeSemester', semesterId), loadSemesters),
            open: (semesterId) => courseAct(() => loadRoster(semesterId)),
            add: (semesterId, memberId) => courseAct(() => Meteor.callAsync('courses.addParticipant', semesterId, memberId), () => loadRoster(semesterId)),
            removeEnrolment: (semesterId, enrolmentId) => courseAct(() => Meteor.callAsync('courses.removeEnrolment', enrolmentId), () => loadRoster(semesterId)),
            waive: (semesterId, enrolmentId, waived) => courseAct(() => Meteor.callAsync('courses.setFeeWaived', enrolmentId, waived), () => loadRoster(semesterId)),
          }}
        />
      )}
    />
  );
};
