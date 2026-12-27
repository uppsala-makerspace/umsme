import { Meteor } from "meteor/meteor";
import React, { useState, useEffect, useCallback, useContext } from "react";
import { Navigate, useParams } from "react-router-dom";
import Layout from "/imports/components/Layout/Layout";
import { AppDataContext } from "/imports/context/AppDataContext";
import AreaCards from "../../areaCards";
import WorkshopDetail from "./WorkshopDetail.jsx";
import CourseSemesters from "./CourseSemesters.jsx";
import { parseDay, zonedDate } from "/imports/common/lib/days";

// A day 'YYYY-MM-DD' as midnight, Swedish time.
const dayAt = (text) => {
  const day = parseDay(text);
  if (!day) return null;
  const [y, m, d] = day.split("-").map(Number);
  return zonedDate(y, m - 1, d);
};
import { useSignedIn } from "../../activities/components/useSignedIn";

export default () => {
  const { workshopId } = useParams();
  const { user, userId, loggingIn } = useSignedIn();
  const { slackChannels } = useContext(AppDataContext);
  const slackTeam = Meteor.settings?.public?.slack?.team;
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  // A course's semesters: fetched after the details, one call after the other.
  const [semesters, setSemesters] = useState(null);
  const fetchSemesters = useCallback(async () => {
    setSemesters(await Meteor.callAsync("courses.semesters", workshopId));
  }, [workshopId]);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const result = await Meteor.callAsync("workshops.getDetails", workshopId);
      setData(result);
      if (result?.workshop?.kind === "course") await fetchSemesters();
      setError(null);
    } catch (err) {
      console.error("Error fetching workshop details:", err);
      setError(err.reason || err.message);
    } finally {
      setLoading(false);
    }
  }, [workshopId]);

  useEffect(() => {
    if (!user) return;
    fetchData();
  }, [user?._id, fetchData]);

  // Not while the sign-in is being resumed: a link opened directly has no user yet.
  if (!userId && !loggingIn) {
    return <Navigate to="/login" />;
  }

  return (
    <Layout>
      <WorkshopDetail
        loading={loading}
        error={error}
        data={data}
        slackTeam={slackTeam}
        slackChannelIds={slackChannels}
        cards={data?.workshop && <AreaCards workshopId={workshopId} />}
        semesters={data?.workshop?.kind === "course" && (
          <CourseSemesters
            courseId={workshopId} data={semesters}
            onEnrol={async (semesterId, memberIds) => { await Meteor.callAsync("courses.enrol", semesterId, memberIds); await fetchSemesters(); }}
            onUnenrol={async (enrolmentId) => { await Meteor.callAsync("courses.unenrol", enrolmentId); await fetchSemesters(); }}
            onSave={async (semesterId, v) => {
              await Meteor.callAsync("courses.saveSemester", workshopId, semesterId, {
                name: { sv: v.nameSv, en: v.nameEn || null }, start: dayAt(v.start), end: dayAt(v.end),
                storeItemId: v.storeItemId || null, enrolmentOpen: !!v.enrolmentOpen,
              });
              await fetchSemesters();
            }}
            onRemove={async (semesterId) => { await Meteor.callAsync("courses.removeSemester", semesterId); await fetchSemesters(); }}
          />
        )}
      />
    </Layout>
  );
};
