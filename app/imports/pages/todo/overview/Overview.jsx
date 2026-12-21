import React from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { PlusIcon } from "@heroicons/react/20/solid";
import { useTranslation } from "react-i18next";
import MainContent from "../../../components/MainContent";
import Loader from "../../../components/Loader";
import { viewPath } from "../components/format";

/**
 * A card of the overview: how many, what, and a word on it. `wide` spans
 * both columns. `waiting`, how many of them wait on the reader, is in red
 * in its corner, as the tab's number counts them.
 */
const ViewCard = ({ view, count, title, hint, wide, dark, marked, waiting }) => (
  <Link
    to={viewPath(view)}
    className={`relative no-underline rounded-xl p-3 flex ${wide ? "col-span-2 flex-row items-center gap-4" : "flex-col gap-0.5"} ${
      dark ? "bg-gray-800 text-white" : "bg-white text-gray-900"
    } border ${marked ? "border-2 border-brand-green" : dark ? "border-gray-800" : "border-gray-200"}`}
  >
    {waiting > 0 && (
      <span className="absolute top-2 right-2 min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center">
        {waiting}
      </span>
    )}
    <span className={`text-4xl font-bold leading-tight ${dark ? "text-brand-green" : "text-brand-green-dark"}`}>{count}</span>
    <span className="flex flex-col">
      <span className="font-semibold">{title}</span>
      <span className={`text-sm ${dark ? "text-gray-300" : "text-gray-500"}`}>{hint}</span>
    </span>
  </Link>
);

ViewCard.propTypes = {
  view: PropTypes.string.isRequired,
  count: PropTypes.number.isRequired,
  title: PropTypes.string.isRequired,
  hint: PropTypes.string.isRequired,
  wide: PropTypes.bool,
  dark: PropTypes.bool,
  marked: PropTypes.bool,
  waiting: PropTypes.number,
};

/**
 * The start of Att göra: where the tasks are, as cards that each open the
 * one list with its filter set, the number on each how many it holds. All
 * and the proposals span both columns at the top, so that no proposal goes
 * unseen; Mina and Att bekräfta, which ask something of the reader, are
 * marked when not empty, Att bekräfta only for those who may confirm: the
 * others see there every task waiting, without being asked anything.
 */
const Overview = ({ loading, error, counts, waiting, managesAny, active }) => {
  const { t } = useTranslation();
  if (loading) return <MainContent><Loader /></MainContent>;
  const c = (view) => counts?.[view] || 0;
  const w = (view) => waiting?.[view] || 0;
  return (
    <MainContent>
      {error && <p className="text-red-600">{error}</p>}
      {active && (
        <div className="flex gap-3 mt-1 mb-3">
          {["task", "routine"].map((kind) => (
            <Link key={kind} to={`/todo/new/${kind}`}
              className="flex-1 flex items-center justify-center gap-1 py-2 px-3 rounded-lg border border-black bg-surface text-black no-underline font-semibold">
              <PlusIcon className="w-5 h-5" aria-hidden="true" />{t(`todoNew_${kind}`)}
            </Link>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 mt-1">
        <ViewCard view="all" count={c("all")} title={t("todoView_all")} hint={t("todoViewHint_all")} wide dark />
        <ViewCard view="proposed" count={c("proposed")} title={t("todoView_proposed")} hint={t("todoViewHint_proposed")} wide waiting={w("proposed")} />
        <ViewCard view="open" count={c("open")} title={t("todoView_open")} hint={t("todoViewHint_open")} />
        <ViewCard view="routines" count={c("routines")} title={t("todoView_routines")} hint={t("todoViewHint_routines")} />
        <ViewCard view="mine" count={c("mine")} title={t("todoView_mine")} hint={t("todoViewHint_mine")} marked={c("mine") > 0} waiting={w("mine")} />
        <ViewCard view="inProgress" count={c("inProgress")} title={t("todoView_inProgress")} hint={t("todoViewHint_inProgress")} />
        <ViewCard view="toConfirm" count={c("toConfirm")} title={t("todoView_toConfirm")}
          hint={t(managesAny ? "todoViewHint_toConfirm" : "todoViewHint_toConfirmAll")} marked={managesAny && c("toConfirm") > 0} waiting={w("toConfirm")} />
        <ViewCard view="done" count={c("done")} title={t("todoView_done")} hint={t("todoViewHint_done")} />
      </div>
    </MainContent>
  );
};

Overview.propTypes = {
  loading: PropTypes.bool,
  error: PropTypes.string,
  counts: PropTypes.object,
  waiting: PropTypes.shape({ mine: PropTypes.number, toConfirm: PropTypes.number, proposed: PropTypes.number }),
  managesAny: PropTypes.bool,
  // Whether one may write new ones.
  active: PropTypes.bool,
};

Overview.defaultProps = { loading: false, error: null, counts: {}, waiting: {}, managesAny: false, active: false };

export default Overview;
