import TodoDetail from "./TodoDetail";
import { taskPage, routinePage } from "../components/fixtures";

export default {
  title: "Pages/Todo/Detail",
  component: TodoDetail,
};

export const ToConfirm = { args: { data: taskPage } };
export const Routine = { args: { data: routinePage } };
export const RoutineLocked = {
  args: {
    data: {
      ...routinePage,
      locked: true,
      actions: ["done"],
      tasks: {
        rows: [
          { taskId: "t1", status: "open", byName: "Bo Bas", at: new Date(Date.now() - 3 * 3600000) },
          { taskId: "t4", status: "inProgress", byName: "Maja Medlem", at: new Date(Date.now() - 1800000) },
        ],
        more: false,
      },
    },
  },
};
export const RoutinePosted = {
  args: {
    data: {
      ...routinePage,
      actions: ["done", "take"],
      tasks: { rows: [{ taskId: "t1", status: "open", byName: "Maja Medlem", at: new Date() }], more: false },
      log: [...routinePage.log],
    },
  },
};
export const MustBeConfirmed = {
  args: { data: { ...taskPage, status: "open", doneByName: null, actions: ["take"], whyNot: ["doneConfirmedAfter"], log: taskPage.log.slice(0, 1) } },
};
export const Taken = {
  args: {
    data: { ...taskPage, routineId: "r3", routineName: "Inventera slippapper", status: "inProgress", takenByName: "Maja Medlem", actions: ["complete", "release", "comment"] },
    notice: "Inventera slippapper ligger nu under Mina.",
  },
};
export const Proposal = {
  args: { data: { ...taskPage, status: "proposed", selfAssign: true, createdByName: "Bo Bas", actions: ["edit", "reject", "approve", "comment"], log: [] } },
};
export const OwnProposal = {
  args: {
    data: { ...taskPage, status: "proposed", createdByName: "Maja Medlem", manages: false, actions: ["withdraw", "comment"], whyNot: ["editProposed"], log: [] },
  },
};
export const NotForMe = {
  args: { data: { ...taskPage, status: "open", doneByName: null, manages: false, actions: [], whyNot: ["takeRequirements"], requiredCertificateName: { sv: "Bandsåg" } } },
};
export const NotFound = { args: { data: null, error: "Ärendet finns inte." } };
export const Loading = { args: { loading: true } };
