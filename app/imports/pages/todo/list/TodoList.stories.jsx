import React, { useState } from "react";
import TodoList, { EMPTY_FILTERS } from "./TodoList";
import {
  sawdust, sandpaper, trash, lens, paperPosted, sandpaperTaken, shelf, sharedTaken, sharedHelping, mineTaken, waiting, proposal, draft, doneToday, doneYesterday, doneEarlier,
  toilets, toiletsAllBusy, toiletTask, sewingDone,
} from "../components/fixtures";

const Filtered = (props) => {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  return <TodoList {...props} filters={filters} onFilter={setFilters} />;
};

export default {
  title: "Pages/Todo/List",
  component: TodoList,
  render: (args) => <Filtered {...args} />,
  args: {
    counts: { all: 58, proposed: 3, open: 7, routines: 12, mine: 5, inProgress: 4, toConfirm: 1, done: 23 },
    waiting: { mine: 1, toConfirm: 1, proposed: 2 },
    // What the filter on area or group offers: areas, then activity and function groups.
    places: {
      areas: [{ _id: "w1", name: { sv: "Träverkstaden" } }, { _id: "w2", name: { sv: "Keramik" } }, { _id: "w3", name: { sv: "Retrodatorer" } }],
      groups: [{ _id: "g2", name: { sv: "Lokalgruppen" }, type: "function" }, { _id: "g5", name: { sv: "Laseransvariga" }, type: "responsibility" }, { _id: "g1", name: { sv: "Styrgrupp Träverkstaden" }, type: "steering" }],
    },
  },
};

export const All = { args: { view: "all", rows: [sawdust, sandpaper, trash, lens, shelf, sharedTaken, mineTaken, waiting, proposal] } };
export const Open = { args: { view: "open", mayCreate: true, rows: [sawdust, sandpaper], notice: "Tömma spånsugen ligger nu under Mina." } };
export const Routines = { args: { view: "routines", mayCreate: true, rows: [trash, lens, paperPosted, sandpaperTaken] } };
// Routines with choices: some under way, then all; their tasks name the choices.
export const Choices = { args: { view: "all", rows: [toilets, toiletsAllBusy, toiletTask, sewingDone] } };
export const Mine = { args: { view: "mine", rows: [mineTaken, sharedHelping, waiting, proposal, draft, doneToday] } };
export const JustWritten = { args: { view: "mine", rows: [mineTaken, waiting, proposal, draft, doneToday], created: "task-t7", notice: "Sparat. Det nya är markerat i listan." } };
export const Done = { args: { view: "done", rows: [doneToday, doneYesterday, doneEarlier], more: true } };
export const Empty = { args: { view: "toConfirm", rows: [] } };
export const Loading = { args: { view: "open", loading: true } };
