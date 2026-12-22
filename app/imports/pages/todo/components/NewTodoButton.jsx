import React, { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { PlusIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";

/**
 * The plus after a list's filter, as on the list of activities: with a
 * `kind` it writes a new one of that kind at once, else it opens a choice
 * between a new task and a new routine. `query` (such as `workshop=…`) is
 * passed on to the form, to fill in the place.
 */
const NewTodoButton = ({ kind, query }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDocClick = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pathOf = (k) => `/todo/new/${k}${query ? `?${query}` : ""}`;
  const buttonClass = "block p-2.5 rounded border border-brand-green bg-brand-green text-white hover:opacity-90 cursor-pointer";
  if (kind) {
    return (
      <Link to={pathOf(kind)} aria-label={t(`todoNew_${kind}`)} title={t(`todoNew_${kind}`)} className={`flex-shrink-0 ${buttonClass}`}>
        <PlusIcon className="w-6 h-6 block" aria-hidden="true" />
      </Link>
    );
  }

  return (
    <div ref={wrapRef} className="relative flex-shrink-0">
      <button type="button" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}
        aria-label={t("todoNew")} title={t("todoNew")}
        className={buttonClass}>
        <PlusIcon className="w-6 h-6 block" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-1 z-20 min-w-44 rounded-lg border border-gray-200 bg-white shadow-lg py-1">
          {["task", "routine"].map((k) => (
            <Link key={k} role="menuitem" to={pathOf(k)}
              className="flex items-center gap-2 px-3 py-2 text-gray-900 no-underline hover:bg-gray-100">
              <PlusIcon className="w-5 h-5" aria-hidden="true" />{t(`todoNew_${k}`)}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

NewTodoButton.propTypes = { kind: PropTypes.oneOf(["task", "routine"]), query: PropTypes.string };
NewTodoButton.defaultProps = { kind: null, query: "" };

export default NewTodoButton;
