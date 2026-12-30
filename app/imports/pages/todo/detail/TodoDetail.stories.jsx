import TodoDetail from "./TodoDetail";
import { taskPage, routinePage, sharedTaken, sharedHelping, toilets, toiletTask } from "../components/fixtures";

export default {
  title: "Pages/Todo/Detail",
  component: TodoDetail,
};

export const ToConfirm = { args: { data: taskPage } };
export const Routine = { args: { data: routinePage } };
// A task of it taken: the page says so and points to it, no Ta or Gjort.
export const RoutineTaken = {
  args: {
    data: {
      ...routinePage,
      actions: [],
      underway: { taskId: "t4", status: "inProgress" },
      tasks: {
        rows: [{ taskId: "t4", status: "inProgress", byName: "Maja Medlem", at: new Date(Date.now() - 1800000) }],
        more: false,
      },
    },
  },
};
// A task of it posted: the same, the task being what one takes or does.
export const RoutinePosted = {
  args: {
    data: {
      ...routinePage,
      actions: [],
      underway: { taskId: "t1", status: "open" },
      tasks: { rows: [{ taskId: "t1", status: "open", byName: "Maja Medlem", at: new Date() }], more: false },
      log: [...routinePage.log],
    },
  },
};
// With choices: each with when it was last done, or where its task is.
export const RoutineChoices = {
  args: {
    data: {
      ...routinePage, ...toilets, imageUrl: null, instruction: "Torka av ytor, fyll på papper och tvål, moppa golvet.", checklist: [],
      tasks: {
        rows: [
          { taskId: "t15", status: "inProgress", byName: "Maja Medlem", at: new Date(), choiceNames: ["Toalett 2"] },
          { taskId: "t16", status: "open", byName: "Lena Lokal", at: new Date(), choiceNames: ["Toalett 3"] },
          { taskId: "t18", status: "done", byName: "Bo Bas", at: new Date(Date.now() - 86400000), choiceNames: ["Toalett 5", "Toalett 1"] },
        ],
        more: false,
      },
    },
  },
};
export const TaskWithChoices = {
  args: { data: { ...taskPage, ...toiletTask, confirmation: "none", contactName: null, log: [{ _id: "l1", type: "took", at: new Date(), memberName: "Maja Medlem" }] } },
};
export const MustBeConfirmed = {
  args: { data: { ...taskPage, status: "open", doneByName: null, actions: ["take"], whyNot: ["doneConfirmedAfter"], log: taskPage.log.slice(0, 1) } },
};
export const Taken = {
  args: {
    data: { ...taskPage, routineId: "r3", routineName: "Inventera slippapper", status: "inProgress", takenByName: "Maja Medlem", mine: true, actions: ["complete", "release", "comment"] },
    notice: "Inventera slippapper ligger nu under Mina.",
  },
};
// Shared and in progress: Hjälp till, and how those helping agree.
const sharedPage = {
  ...taskPage, routineId: null, confirmation: "none", log: taskPage.log.slice(0, 2),
  instruction: "Sortera virket efter sort och längd, och lägg spillbitar i spillådan.", doneMeans: "Hyllorna är märkta och virket ligger där märkningen säger.",
};
export const HelpOut = { args: { data: { ...sharedPage, ...sharedTaken, actions: ["help"] } } };
export const Helping = { args: { data: { ...sharedPage, ...sharedHelping } } };
export const Proposal = {
  args: { data: { ...taskPage, status: "proposed", selfAssign: true, createdByName: "Bo Bas", actions: ["edit", "reject", "approve", "comment"], log: [] } },
};
export const OwnProposal = {
  args: {
    data: { ...taskPage, status: "proposed", createdByName: "Maja Medlem", mine: true, manages: false, actions: ["withdraw", "comment"], whyNot: ["editProposed"], log: [] },
  },
};
export const NotForMe = {
  args: { data: { ...taskPage, status: "open", doneByName: null, manages: false, actions: [], whyNot: ["takeRequirements"], requiredCertificateName: { sv: "Bandsåg" } } },
};
export const NotFound = { args: { data: null, error: "Uppgiften finns inte." } };
export const Loading = { args: { loading: true } };
