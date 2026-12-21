import Overview from "./Overview";

export default {
  title: "Pages/Todo/Overview",
  component: Overview,
  args: {
    counts: { all: 58, proposed: 3, open: 7, routines: 12, mine: 2, inProgress: 4, toConfirm: 1, done: 23 },
    waiting: { mine: 1, toConfirm: 1, proposed: 2 },
    managesAny: true,
    active: true,
  },
};

export const InAGroup = {};
export const Member = { args: { managesAny: false, waiting: { mine: 1 }, counts: { all: 40, proposed: 1, open: 5, routines: 8, mine: 0, inProgress: 2, toConfirm: 3, done: 17 } } };
export const Empty = { args: { counts: {}, managesAny: false } };
export const Loading = { args: { loading: true } };
