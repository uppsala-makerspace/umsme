import { Meteor } from "meteor/meteor";
import React, { useEffect, useState } from "react";
import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Layout from "/imports/components/Layout/Layout";
import { VIEWS } from "/imports/common/lib/todoRules";
import { useSignedIn } from "../../activities/components/useSignedIn";
import { useTodoActions } from "../components/useTodoActions";
import { errorText } from "../components/format";
import TodoList, { EMPTY_FILTERS } from "./TodoList.jsx";

// The filters in the address, each a comma-separated list, so that going
// back from a task lands where one was.
const PARAMS = { workshops: "place", levels: "level", statuses: "status", kinds: "kind" };

/** /todo/list/:view[?place=…&level=…&status=…&kind=…]: one view of Att göra. */
export default () => {
  const { view } = useParams();
  const { t } = useTranslation();
  const { user, userId, loggingIn } = useSignedIn();
  const [params, setParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [data, setData] = useState({ rows: [], more: false });
  const [error, setError] = useState(null);

  const filters = Object.fromEntries(Object.entries(PARAMS)
    .map(([name, param]) => [name, (params.get(param) || "").split(",").filter(Boolean)]));
  const setFilters = (next) => setParams((current) => {
    const out = new URLSearchParams(current);
    for (const [name, param] of Object.entries(PARAMS)) {
      if (next[name]?.length) out.set(param, next[name].join(",")); else out.delete(param);
    }
    return out;
  }, { replace: true });

  const [overview, setOverview] = useState({});
  // The list, then the overview's numbers for the switcher in the heading;
  // one call after the other, as the app's calls must be.
  const load = async () => {
    try {
      setData(await Meteor.callAsync("todo.list", view, {}));
      setError(null);
    } catch (err) {
      setError(errorText(t, err));
      return;
    }
    try {
      setOverview(await Meteor.callAsync("todo.overview"));
    } catch (err) {
      // Without them the switcher still switches, only without numbers.
      console.error("[todo] overview for the switcher failed:", err);
    }
  };
  const actions = useTodoActions({ reload: load });

  useEffect(() => {
    if (!user || !VIEWS.includes(view)) return;
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [user?._id, view]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const page = await Meteor.callAsync("todo.list", view, { skip: data.rows.length });
      setData((d) => ({ rows: [...d.rows, ...page.rows], more: page.more }));
    } catch (err) {
      setError(errorText(t, err));
    } finally {
      setLoadingMore(false);
    }
  };

  if (!userId && !loggingIn) return <Navigate to="/login" />;
  if (!VIEWS.includes(view)) return <Navigate to="/todo" replace />;

  return (
    <Layout>
      <TodoList view={view} counts={overview.counts} waiting={overview.waiting} loading={loading} error={error} rows={data.rows} more={data.more}
        loadingMore={loadingMore} onMore={loadMore} filters={{ ...EMPTY_FILTERS, ...filters }} onFilter={setFilters}
        onAction={actions.run} busy={actions.busy} notice={actions.notice} actionError={actions.error} />
      {actions.dialog}
    </Layout>
  );
};
