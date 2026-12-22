import React from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { PlusIcon } from "@heroicons/react/20/solid";
import { useTranslation } from "react-i18next";
import MainContent from "../../../components/MainContent";
import Loader from "../../../components/Loader";
import { viewPath } from "../components/format";
import ViewCard from "../components/ViewCard";

/**
 * The start of Att göra: where the tasks are, as cards that each open the
 * one list with its filter set, the number on each how many it holds. All
 * spans both columns at the top, Klara at the bottom. The proposals and
 * Att bekräfta, what waits on a group to say yes, side by side; Mina, and
 * those two for those who manage a group, are marked when not empty, as
 * they ask something of the reader: the others see there all that waits,
 * without being asked anything.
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
        <ViewCard to={viewPath("all")} count={c("all")} title={t("todoView_all")} hint={t("todoViewHint_all")} wide dark />
        <ViewCard to={viewPath("open")} count={c("open")} title={t("todoView_open")} hint={t("todoViewHint_open")} />
        <ViewCard to={viewPath("routines")} count={c("routines")} title={t("todoView_routines")} hint={t("todoViewHint_routines")} />
        <ViewCard to={viewPath("mine")} count={c("mine")} title={t("todoView_mine")} hint={t("todoViewHint_mine")} marked={c("mine") > 0} waiting={w("mine")} />
        <ViewCard to={viewPath("inProgress")} count={c("inProgress")} title={t("todoView_inProgress")} hint={t("todoViewHint_inProgress")} />
        <ViewCard to={viewPath("proposed")} count={c("proposed")} title={t("todoView_proposed")} hint={t("todoViewHint_proposed")}
          marked={managesAny && c("proposed") > 0} waiting={w("proposed")} />
        <ViewCard to={viewPath("toConfirm")} count={c("toConfirm")} title={t("todoView_toConfirm")}
          hint={t(managesAny ? "todoViewHint_toConfirm" : "todoViewHint_toConfirmAll")} marked={managesAny && c("toConfirm") > 0} waiting={w("toConfirm")} />
        <ViewCard to={viewPath("done")} count={c("done")} title={t("todoView_done")} hint={t("todoViewHint_done")} wide />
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
