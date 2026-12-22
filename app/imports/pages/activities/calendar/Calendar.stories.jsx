import React, { useState } from "react";
import { fn } from "storybook/test";
import Calendar, { NO_FILTER } from "./Calendar";
import { events } from "../components/fixtures";

const Chosen = ({ when, mine, place, ...props }) => {
  const [filter, setFilter] = useState({ ...NO_FILTER, when, mine, place });
  const [search, setSearch] = useState("");
  return <Calendar {...props} {...filter} onFilter={setFilter} search={search} onSearch={setSearch} />;
};

export default {
  title: "Pages/Activities/Calendar",
  component: Calendar,
  render: (args) => <Chosen {...args} />,
  args: {
    when: "upcoming", mine: false, place: "", events, canCreateEvent: true, onLoadMore: fn(),
    // What the filter on area or group offers: areas, then activity and function groups.
    places: {
      areas: [{ _id: "w1", name: { sv: "Träverkstaden" }, groupId: "g1" }, { _id: "w2", name: { sv: "Keramik" }, groupId: "g3" }],
      groups: [
        { _id: "g1", name: { sv: "Styrgrupp Träverkstaden" }, type: "steering" },
        { _id: "g2", name: { sv: "Lokalgruppen" }, type: "function" },
        { _id: "g5", name: { sv: "Laseransvariga" }, type: "responsibility" },
      ],
    },
  },
};

export const Upcoming = {};

// Today, two on one day, and one in the next month: the bubbles and the month headings.
const at = (days, h) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d; };
export const ByDay = {
  args: {
    events: [
      { ...events[0], _id: "d1", start: at(0, 18), end: at(0, 20) },
      { ...events[2], _id: "d2", start: at(1, 10), end: at(1, 12) },
      { ...events[0], _id: "d3", start: at(1, 18), end: at(1, 21), status: "awaiting" },
      { ...events[1], _id: "d4", start: at(40, 14), end: at(40, 17) },
    ],
  },
};
export const PastWithMore = { args: { when: "past", events: [...events].reverse(), hasMore: true } };
export const MineAtAnArea = { args: { mine: true, place: "area:w1" } };
export const ReadOnly = { args: { canCreateEvent: false } };
export const Empty = { args: { events: [] } };
export const NoPast = { args: { when: "past", events: [] } };
export const MineNone = { args: { mine: true, events: [] } };
