import React, { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronDownIcon, CheckIcon } from "@heroicons/react/24/outline";
import { VIEWS } from "/imports/common/lib/todoRules";
import { viewPath } from "./format";

/**
 * The heading of a view, which is also where one changes view: a tap opens
 * the views, with how many each holds and, in red, how many of them wait on
 * the reader, as the cards of the overview have them. The overview stays
 * the start; this spares going back to it to see another view. A view
 * chosen here takes the place of the one shown in the history, so that
 * the back arrow still leads to where the views were entered from.
 */
const ViewSwitcher = ({ view, counts, waiting }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  // Closed by a tap beside it, by Escape, and on going to another view.
  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const escape = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", outside);
    document.addEventListener("touchstart", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("touchstart", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  useEffect(() => setOpen(false), [view]);

  return (
    <div ref={ref} className="relative mb-3">
      <h1 className="m-0 text-2xl font-bold">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="todo-views"
          className="flex items-center gap-2 p-0 bg-transparent border-0 cursor-pointer text-left font-bold text-2xl text-inherit font-mono"
        >
          <span>{t(`todoViewTitle_${view}`)}</span>
          <ChevronDownIcon className={`w-5 h-5 flex-shrink-0 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </h1>
      {open && (
        <ul id="todo-views" className="absolute left-0 right-0 top-full mt-2 z-40 list-none m-0 p-1 bg-white border border-gray-200 rounded-lg shadow-lg">
          {VIEWS.map((v) => {
            const current = v === view;
            const count = counts?.[v];
            const waits = waiting?.[v] || 0;
            return (
              <li key={v}>
                <Link
                  to={viewPath(v)}
                  replace
                  aria-current={current ? "page" : undefined}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded no-underline text-gray-900 ${current ? "bg-surface font-semibold" : "hover:bg-gray-50"}`}
                >
                  <span className="w-4 flex-shrink-0">{current && <CheckIcon className="w-4 h-4 text-brand-green-dark" aria-hidden="true" />}</span>
                  <span className="flex-1">{t(`todoViewTitle_${v}`)}</span>
                  {waits > 0 && (
                    <span className="min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center"
                      aria-label={t("todoWaitingOnYou", { count: waits })}>
                      {waits}
                    </span>
                  )}
                  {count !== undefined && <span className="text-sm text-gray-500 tabular-nums">{count}</span>}
                </Link>
              </li>
            );
          })}
          <li className="border-t border-gray-100 mt-1 pt-1">
            <Link to="/todo" className="flex items-center gap-2 px-3 py-2.5 rounded no-underline text-gray-700 hover:bg-gray-50">
              <span className="w-4 flex-shrink-0" />
              <span className="flex-1">{t("todoOverview")}</span>
            </Link>
          </li>
        </ul>
      )}
    </div>
  );
};

ViewSwitcher.propTypes = {
  view: PropTypes.string.isRequired,
  counts: PropTypes.object,
  waiting: PropTypes.shape({ mine: PropTypes.number, toConfirm: PropTypes.number, proposed: PropTypes.number }),
};

ViewSwitcher.defaultProps = { counts: null, waiting: null };

export default ViewSwitcher;
