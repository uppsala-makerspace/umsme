import { Meteor } from "meteor/meteor";
import React, { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Layout from "/imports/components/Layout/Layout";
import { useSignedIn } from "../../activities/components/useSignedIn";
import { errorText } from "../components/format";
import Overview from "./Overview.jsx";

/** /todo: the overview of Att göra (plan/todo.md). */
export default () => {
  const { t } = useTranslation();
  const { user, userId, loggingIn } = useSignedIn();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({});
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!user) return;
    Meteor.callAsync("todo.overview")
      .then(setData, (err) => setError(errorText(t, err)))
      .finally(() => setLoading(false));
  }, [user?._id]);

  if (!userId && !loggingIn) return <Navigate to="/login" />;

  return (
    <Layout>
      <Overview loading={loading} error={error} counts={data.counts} waiting={data.waiting} managesAny={!!data.managesAny} active={!!data.active} />
    </Layout>
  );
};
