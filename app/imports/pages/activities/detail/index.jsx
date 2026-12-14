import { Meteor } from "meteor/meteor";
import React, { useState, useEffect, useContext } from "react";
import { Navigate, useParams } from "react-router-dom";
import Layout from "/imports/components/Layout/Layout";
import { useSignedIn } from "../components/useSignedIn";
import { AppDataContext } from "/imports/context/AppDataContext";
import ActivityDetail from "./ActivityDetail.jsx";

export default () => {
  const { activityId } = useParams();
  const { user, userId, loggingIn } = useSignedIn();
  const { slackChannels } = useContext(AppDataContext);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const [busy, setBusy] = useState(false);
  // Its past events, fetched when first folded out, ten at a time.
  const closed = { open: false, loading: false, events: null, more: false };
  const [past, setPast] = useState(closed);
  const load = () => Meteor.callAsync("activities.get", activityId)
    .then((result) => { setData(result); setError(null); }, (err) => setError(err.reason || err.message));

  useEffect(() => setPast(closed), [activityId]);

  const fetchPast = async (shown) => {
    setPast((p) => ({ ...p, open: true, loading: true }));
    try {
      const page = await Meteor.callAsync("activities.pastEvents", activityId, shown.length);
      setPast((p) => ({ ...p, loading: false, events: [...shown, ...page.events], more: page.more }));
    } catch (err) {
      setPast((p) => ({ ...p, loading: false }));
      setError(err.reason || err.message);
    }
  };
  const togglePast = () => {
    if (past.open) setPast((p) => ({ ...p, open: false }));
    else if (past.events) setPast((p) => ({ ...p, open: true }));
    else fetchPast([]);
  };

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [user?._id, activityId]);

  const setInterest = async (interested) => {
    setBusy(true);
    try {
      await Meteor.callAsync("activities.setInterest", activityId, interested);
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (!userId && !loggingIn) {
    return <Navigate to="/login" />;
  }

  return (
    <Layout>
      <ActivityDetail loading={loading} error={error} data={data}
        slackTeam={Meteor.settings?.public?.slack?.team} slackChannelIds={slackChannels}
        busy={busy} onInterest={setInterest}
        past={past} onTogglePast={togglePast} onMorePast={() => fetchPast(past.events || [])} />
    </Layout>
  );
};
