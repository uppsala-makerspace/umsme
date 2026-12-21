import React, { useState } from "react";
import TodoList, { EMPTY_FILTERS } from "./TodoList";
import {
  sawdust, sandpaper, trash, lens, shelf, mineTaken, waiting, proposal, draft, doneToday, doneYesterday, doneEarlier,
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
  },
};

export const All = { args: { view: "all", rows: [sawdust, sandpaper, trash, lens, shelf, waiting, proposal, doneToday] } };
export const Open = { args: { view: "open", rows: [sawdust, sandpaper], notice: "Tömma spånsugen ligger nu under Mina." } };
export const Routines = { args: { view: "routines", rows: [trash, lens] } };
export const Mine = { args: { view: "mine", rows: [mineTaken, waiting, proposal, draft, doneToday] } };
export const Done = { args: { view: "done", rows: [doneToday, doneYesterday, doneEarlier], more: true } };
export const Empty = { args: { view: "toConfirm", rows: [] } };
export const Loading = { args: { view: "open", loading: true } };
