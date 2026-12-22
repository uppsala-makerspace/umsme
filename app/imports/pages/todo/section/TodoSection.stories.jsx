import TodoSection from "./TodoSection";

export default {
  title: "Pages/Todo/Section",
  component: TodoSection,
};

export const TasksAndRoutines = { args: { data: { open: 3, routines: 2, place: "area:w1" } } };
export const NoTasks = { args: { data: { open: 0, routines: 4, place: "area:w1" } } };
export const NoRoutines = { args: { data: { open: 1, routines: 0, place: "group:g2" } } };
export const Failed = { args: { error: "Något gick fel." } };
