import { Meteor } from "meteor/meteor";
import React, { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Layout from "/imports/components/Layout/Layout";
import { useSignedIn } from "../../activities/components/useSignedIn";
import { useTodoActions } from "../components/useTodoActions";
import { errorText } from "../components/format";
import TodoDetail from "./TodoDetail.jsx";

/** /todo/task/:id and /todo/routine/:id: one task's or routine's page. */
export default ({ kind }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, userId, loggingIn } = useSignedIn();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [commenting, setCommenting] = useState(false);
  // A routine's tasks beyond the first three, ten at a time; reset with the page.
  const [moreTasks, setMoreTasks] = useState(null);

  const load = () => Meteor.callAsync(kind === "routine" ? "todo.routine" : "todo.task", id)
    .then((result) => { setData(result); setMoreTasks(null); setError(null); }, (err) => setError(errorText(t, err)));

  const loadMoreTasks = async () => {
    const shown = (data?.tasks?.rows.length || 0) + (moreTasks?.rows.length || 0);
    setMoreTasks((m) => ({ rows: m?.rows || [], more: true, loading: true }));
    try {
      const page = await Meteor.callAsync("todo.routineTasks", id, shown);
      setMoreTasks((m) => ({ rows: [...(m?.rows || []), ...page.rows], more: page.more, loading: false }));
    } catch (err) {
      setMoreTasks((m) => ({ ...m, loading: false }));
      setError(errorText(t, err));
    }
  };
  const actions = useTodoActions({ reload: load, onRemoved: () => navigate("/todo/list/mine", { replace: true }) });

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [user?._id, kind, id]);

  const comment = async (payload) => {
    setCommenting(true);
    try {
      await Meteor.callAsync(kind === "routine" ? "todo.actOnRoutine" : "todo.actOnTask", id, "comment", payload);
      await load();
      return true;
    } catch (err) {
      setError(errorText(t, err));
      return false;
    } finally {
      setCommenting(false);
    }
  };

  if (!userId && !loggingIn) return <Navigate to="/login" />;

  return (
    <Layout>
      <TodoDetail loading={loading} error={error} data={data} busy={actions.busy || commenting}
        notice={actions.notice} actionError={actions.error}
        onAction={(action) => actions.run(data, action)} onComment={comment}
        moreTasks={moreTasks} onMoreTasks={loadMoreTasks} />
      {actions.dialog}
    </Layout>
  );
};
