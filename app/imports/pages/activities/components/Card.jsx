import React from "react";
import { ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/24/outline";

// The heading bands: light blue for an activity, light green for an event,
// in forms and read views alike, so the two, alike as they are, are told
// apart at a glance. Att göra likewise: grey for a routine, as its dark
// badge, light sand for a task, which may be a time a routine is done: warm, as
// the app's surface, and at ease with its green.
const BANDS = {
  activity: "bg-sky-50 border-sky-100 text-sky-800",
  event: "bg-green-50 border-green-100 text-green-800",
  routine: "bg-gray-100 border-gray-200 text-gray-800",
  task: "bg-[#f7f2e8] border-[#ebe2d0] text-[#6b5533]",
};

/**
 * A part of a page or a form, as a card with its heading in a coloured band,
 * so a long page reads in parts and the heading stands apart from bold
 * labels. `kind` is what it is about, "activity", "event", "routine" or
 * "task"; `actions` sit
 * at the band's right. In a form the fields keep their own space below
 * (`form`); elsewhere the card pads all round. With `onToggle` the band is a
 * button that folds the card out and in (`open`), showing its content only
 * when out.
 */
const Card = ({ title, kind = "event", actions, form = false, open = true, onToggle = null, children }) => {
  const Chevron = open ? ChevronUpIcon : ChevronDownIcon;
  const heading = "m-0 text-sm font-semibold uppercase tracking-wider";
  return (
    <section className="mb-4 rounded-lg bg-white border border-gray-200 overflow-hidden">
      {onToggle ? (
        <div className={`${open ? "border-b" : ""} ${BANDS[kind]}`}>
          <h3 className="m-0">
            <button type="button" onClick={onToggle} aria-expanded={open}
              className={`w-full flex items-center gap-2 px-4 py-2 bg-transparent border-0 text-left cursor-pointer [color:inherit] ${heading}`}>
              {title}
              <Chevron className="ml-auto w-5 h-5" aria-hidden="true" />
            </button>
          </h3>
        </div>
      ) : (
        <div className={`flex items-center gap-2 px-4 py-2 border-b ${BANDS[kind]}`}>
          <h3 className={heading}>{title}</h3>
          {actions && <div className="ml-auto flex items-center gap-2 whitespace-nowrap">{actions}</div>}
        </div>
      )}
      {open && <div className={form ? "p-4 pb-0" : "p-4"}>{children}</div>}
    </section>
  );
};

export default Card;
