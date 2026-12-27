import React from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";

/**
 * A card that opens a list of Att göra: how many, what, and a word on it.
 * `to` is where it leads; without one it is only the number (nothing to
 * open). `wide` spans both columns of a grid. `waiting`, how many of them
 * wait on the reader, is in red in its corner, as the tab's number counts
 * them; `waitingLabel` says what it counts.
 */
const ViewCard = ({ to, count, title, hint, wide, dark, marked, waiting, waitingLabel }) => {
  const className = `relative no-underline rounded-xl p-3 flex ${wide ? "col-span-2 flex-row items-center gap-4" : "flex-col gap-0.5"} ${
    dark ? "bg-gray-800 text-white" : "bg-white text-gray-900"
  } border ${marked ? "border-2 border-brand-green" : dark ? "border-gray-800" : "border-gray-200"}`;
  const content = (
    <>
      {waiting > 0 && (
        <span title={waitingLabel || undefined} aria-label={waitingLabel || undefined}
          className="absolute top-2 right-2 min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center">
          {waiting}
        </span>
      )}
      <span className={`text-4xl font-bold leading-tight ${dark ? "text-brand-green" : "text-brand-green-dark"}`}>{count}</span>
      <span className="flex flex-col">
        <span className="font-semibold">{title}</span>
        <span className={`text-sm ${dark ? "text-gray-300" : "text-gray-500"}`}>{hint}</span>
      </span>
    </>
  );
  return to ? <Link to={to} className={className}>{content}</Link> : <div className={className}>{content}</div>;
};

ViewCard.propTypes = {
  to: PropTypes.string,
  count: PropTypes.number.isRequired,
  title: PropTypes.string.isRequired,
  hint: PropTypes.string.isRequired,
  wide: PropTypes.bool,
  dark: PropTypes.bool,
  marked: PropTypes.bool,
  waitingLabel: PropTypes.string,
  waiting: PropTypes.number,
};

ViewCard.defaultProps = { to: null, wide: false, dark: false, marked: false, waiting: 0 };

export default ViewCard;
