import AreaCards from "./AreaCards";

export default {
  title: "Pages/AreaCards",
  component: AreaCards,
  args: {
    activities: { events: 5, mine: 2, activities: 3, place: "area:w1" },
    todo: { open: 3, routines: 2, place: "area:w1" },
  },
};

export const AtAnArea = {};
export const NotSignedUp = { args: { activities: { events: 5, mine: 0, activities: 3, place: "area:w1" } } };
export const Empty = { args: { activities: { events: 0, mine: 0, activities: 0, place: "group:g2" }, todo: { open: 0, routines: 0, place: "group:g2" } } };
export const Failed = { args: { activities: null, todo: null, error: "Något gick fel." } };
