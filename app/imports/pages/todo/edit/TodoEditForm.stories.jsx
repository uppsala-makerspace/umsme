import React, { useState } from "react";
import TodoEditForm from "./TodoEditForm";
import { todoValues } from "/imports/common/lib/todoValues";

const choices = {
  groups: [
    { _id: "g1", name: { sv: "Styrgrupp Träverkstaden" }, type: "steering", manages: true, member: true },
    { _id: "g4", name: { sv: "Svarvgruppen" }, type: "responsibility", parentGroupId: "g1", manages: true, member: false },
    { _id: "g2", name: { sv: "Lokalgruppen" }, type: "function", manages: false },
    { _id: "g3", name: { sv: "Laserskärare" }, type: "steering", manages: false },
  ],
  workshops: [{ _id: "w1", name: { sv: "Träverkstaden" }, groupId: "g1" }, { _id: "w2", name: { sv: "Laserverkstaden" }, groupId: "g3" }],
  spaces: [{ _id: "s1", name: { sv: "Snickeriet" } }, { _id: "s2", name: { sv: "Förrådet" } }],
  certificates: [{ _id: "c1", name: { sv: "Bandsåg" } }],
};
const contacts = [{ _id: "m1", name: "Sara Styrgrupp" }, { _id: "m2", name: "Gustav Gruppledare" }];
const routineFields = {
  name: "Tömma spånsugen", instruction: "Töm säcken i spånsugen när den är full.", checklist: ["Stäng av", "Byt säck", "Starta"],
  spaceId: "s1", estimate: "15m", level: "anyone", confirmation: "none", resultPhoto: "none",
};

// The form with its values kept, as the page keeps them.
const Live = ({ initial, ...args }) => {
  const [values, setValues] = useState(initial);
  return <TodoEditForm {...args} values={values} onChange={(f, v) => setValues((x) => ({ ...x, [f]: v }))} />;
};

export default {
  title: "Pages/Todo/Edit",
  component: TodoEditForm,
  render: (args) => <Live {...args} />,
  args: { choices, contacts, onSubmit: () => {}, onCancel: () => {}, image: { imageUrl: null, busy: false, onSelect: () => {}, onRemove: () => {} } },
};

export const NewTaskInOwnGroup = {
  args: {
    kind: "task", isNew: true,
    initial: todoValues(null, { name: "Byta sågklinga", instruction: "Klingan på bandsågen är slö.", groupId: "g1", estimate: "30m", level: "experienced" }),
  },
};
export const NewTaskProposed = { args: { kind: "task", isNew: true, initial: todoValues(null, { groupId: "g2" }) } };
export const NewRoutineEmpty = { args: { kind: "routine", isNew: true, initial: todoValues(null) } };
// Rooms as choices: only more rooms may be added.
export const RoutineWithChoices = {
  args: {
    kind: "routine",
    initial: todoValues({
      ...routineFields, name: "Städa en toalett", groupId: "g1", choices: [{ key: "c1", spaceId: "s1" }, { key: "c2", spaceId: "s2" }],
    }),
  },
};
// Free choices, for what has no space of its own: only more of them.
export const RoutineWithFreeChoices = {
  args: {
    kind: "routine",
    initial: todoValues({
      ...routineFields, name: "Översyn av symaskin", groupId: "g1", choices: [{ key: "c3", label: "Brother 1" }, { key: "c4", label: "Husqvarna" }],
    }),
  },
};
export const EditTaskFromRoutine = {
  args: {
    kind: "task", initial: todoValues({ name: "", doneMeans: "Säcken är bytt och sugen går." }),
    routine: { fields: { ...routineFields, groupId: "g1" }, name: "Tömma spånsugen" },
  },
};
