import { Meteor } from "meteor/meteor";
import React, { useEffect, useState } from "react";
import { Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Layout from "/imports/components/Layout/Layout";
import { VIEWS } from "/imports/common/lib/todoRules";
import { useSignedIn } from "../../activities/components/useSignedIn";
import { useTodoActions } from "../components/useTodoActions";
import { errorText } from "../components/format";
import TodoList, { EMPTY_FILTERS } from "./TodoList.jsx";

// The filters in the address, so that going back from a task lands where one
// was: the area or group (`area:…`, `group:…` or `none`), and the others
// each a comma-separated list.
const PARAMS = { levels: "level", statuses: "status", kinds: "kind" };

/** /todo/list/:view[?place=…&level=…&status=…&kind=…]: one view of Att göra. */
export default () => {
  const { view } = useParams();
  const { t } = useTranslation();
  const { user, userId, loggingIn } = useSignedIn();
  const [params, setParams] = useSearchParams();
  // The one just written, when the form sent one here to see it.
  const created = useLocation().state?.created || null;
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [data, setData] = useState({ rows: [], more: false });
  const [error, setError] = useState(null);

  const filters = {
    place: params.get("place") || "",
    ...Object.fromEntries(Object.entries(PARAMS).map(([name, param]) => [name, (params.get(param) || "").split(",").filter(Boolean)])),
  };
  const setFilters = (next) => setParams((current) => {
    const out = new URLSearchParams(current);
    if (next.place) out.set("place", next.place); else out.delete("place");
    for (const [name, param] of Object.entries(PARAMS)) {
      if (next[name]?.length) out.set(param, next[name].join(",")); else out.delete(param);
    }
    return out;
  }, { replace: true });

  const [overview, setOverview] = useState({});
  const [places, setPlaces] = useState({ areas: [], groups: [] });
  // The list, then the overview's numbers for the switcher in the heading,
  // and once what the filter on area or group offers; one call after the
  // other, as the app's calls must be.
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
    if (places.loaded) return;
    try {
      const { workshops, groups } = await Meteor.callAsync("todo.choices");
      // A steering group is its area: the filter offers the area instead.
      setPlaces({ loaded: true, areas: workshops, groups: groups.filter((g) => g.type !== "steering") });
    } catch (err) {
      // Without them the filter offers only all and no group.
      console.error("[todo] choices for the filter failed:", err);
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
        onAction={actions.run} mayCreate={!!overview.active} created={created} places={places} busy={actions.busy} notice={actions.notice || (created ? t("todoCreated") : null)} actionError={actions.error} />
      {actions.dialog}
    </Layout>
  );
};
