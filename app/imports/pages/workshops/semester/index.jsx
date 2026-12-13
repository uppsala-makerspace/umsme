import { Meteor } from "meteor/meteor";
import React, { useState, useEffect, useCallback } from "react";
import { Navigate, useParams } from "react-router-dom";
import Layout from "/imports/components/Layout/Layout";
import SemesterRoster from "./SemesterRoster.jsx";
import { useSignedIn } from "../../activities/components/useSignedIn";

/** /workshops/:workshopId/semesters/:semesterId: a course semester's participants, for its steering group. */
export default () => {
  const { semesterId } = useParams();
  const { user, userId, loggingIn } = useSignedIn();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      setData(await Meteor.callAsync("courses.roster", semesterId));
      setError(null);
    } catch (err) {
      setError(err.reason || err.message);
    } finally {
      setLoading(false);
    }
  }, [semesterId]);

  useEffect(() => {
    if (!user) return;
    fetchData();
  }, [user?._id, fetchData]);

  if (!userId && !loggingIn) return <Navigate to="/login" />;

  return (
    <Layout>
      <SemesterRoster
        loading={loading} error={error} data={data}
        onFind={(query) => Meteor.callAsync("courses.findMembers", semesterId, query)}
        onAdd={async (memberId) => { await Meteor.callAsync("courses.addParticipant", semesterId, memberId); await fetchData(); }}
        onRemove={async (enrolmentId) => { await Meteor.callAsync("courses.unenrol", enrolmentId); await fetchData(); }}
        onWaive={async (enrolmentId, waived) => { await Meteor.callAsync("courses.setFeeWaived", enrolmentId, waived); await fetchData(); }}
      />
    </Layout>
  );
};
