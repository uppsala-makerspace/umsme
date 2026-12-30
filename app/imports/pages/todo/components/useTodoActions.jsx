import { Meteor } from "meteor/meteor";
import React, { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MemberInfoContext } from "/imports/context/MemberInfoContext";
import { ReportDialog, ActionDialog } from "./Dialogs";
import { localized } from "/imports/common/lib/groupRules";
import { COMMENT_REQUIRED } from "/imports/common/lib/todoRules";
import { errorText } from "./format";

/**
 * The handlings of Att göra for the containers: Ta at once, Gjort and Klar
 * with their form, Ändra on the form's page, Fördela with a group to choose,
 * Ta bort only confirmed, the others with a comment, which some must have. After
 * each the page is loaded again (`reload`), and the tab's number too.
 *
 * @param {{reload: () => Promise<any>, onRemoved?: () => void}} options
 * @returns {{run: (row: object, action: string) => void, busy: boolean, notice: string|null,
 *            error: string|null, dialog: React.ReactNode}}
 */
// The text of a handling's dialog: Släpp with others helping leaves it to them.
const textKey = (row, action) => (action === "release" && row.helperMemberIds?.length ? "releaseHelped" : action);

export const useTodoActions = ({ reload, onRemoved = () => {} }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { refetch } = useContext(MemberInfoContext);
  const [groups, setGroups] = useState(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null); // { row, action }
  const [error, setError] = useState(null);
  const [dialogError, setDialogError] = useState(null);
  const [notice, setNotice] = useState(null);

  const call = (row, action, payload = {}) => {
    const routine = row.kind === "routine";
    if (action === "remove") return Meteor.callAsync(routine ? "todo.removeRoutine" : "todo.removeTask", row._id);
    if (routine && ["take", "done", "post"].includes(action)) return Meteor.callAsync("todo.fromRoutine", row._id, action, payload);
    return Meteor.callAsync(routine ? "todo.actOnRoutine" : "todo.actOnTask", row._id, action, payload);
  };

  const perform = async (row, action, payload) => {
    setBusy(true);
    setError(null);
    setDialogError(null);
    setNotice(null);
    try {
      await call(row, action, payload);
      setOpen(null);
      const notices = { take: "todoTakenNotice", help: "todoHelpNotice", done: "todoDoneNotice", complete: "todoCompletedNotice", post: "todoPostedNotice" };
      if (notices[action]) setNotice(t(notices[action], { name: row.name }));
      if (action === "remove") onRemoved();
      else await reload();
      refetch({ background: true });
    } catch (err) {
      if (["conflict", "busy"].includes(err.error)) {
        // Someone got there first (or posted or took a task of the routine for it):
        // show the page as it now is.
        setOpen(null);
        setError(errorText(t, err));
        await reload();
      } else if (open) setDialogError(errorText(t, err));
      else setError(errorText(t, err));
    } finally {
      setBusy(false);
    }
  };

  // A routine with choices asks which first, for Ta too.
  const picks = (row) => row.kind === "routine" && row.choices?.length > 0;

  const run = async (row, action) => {
    setDialogError(null);
    if (action === "take" && !picks(row)) perform(row, action);
    else if (action === "edit") navigate(`/todo/${row.kind}/${row._id}/edit`);
    else if (action === "assign") {
      try {
        // The groups to choose, read once.
        const lang = i18n.language || "sv";
        const options = groups || (await Meteor.callAsync("todo.choices")).groups.map((g) => ({ value: g._id, label: localized(g.name, lang) }));
        setGroups(options);
        setOpen({ row, action });
      } catch (err) {
        setError(errorText(t, err));
      }
    } else setOpen({ row, action });
  };

  const cancel = () => setOpen(null);
  let dialog = null;
  if (open) {
    const { row, action } = open;
    if (["done", "complete"].includes(action)) {
      // A routine's choices to pick among, or the task's own, to say which were done.
      const ofTask = row.kind === "task" && row.choices?.length > 1;
      dialog = (
        <ReportDialog name={row.name} photo={row.resultPhoto || "none"} busy={busy} error={dialogError}
          choices={picks(row) || ofTask ? row.choices : null} preselect={ofTask}
          onCancel={cancel} onSubmit={(payload) => perform(row, action, payload)} />
      );
    } else {
      dialog = (
        <ActionDialog
          title={t(`todoAction_${action}`)}
          text={t(`todoActionText_${textKey(row, action)}`, { name: row.name, defaultValue: "" }) || null}
          confirmLabel={t(`todoAction_${action}`)}
          commentRequired={COMMENT_REQUIRED.includes(action)}
          noComment={action === "remove" || action === "take"}
          groups={action === "assign" ? groups : null}
          choices={["take", "post"].includes(action) && picks(row) ? row.choices : null}
          busy={busy}
          error={dialogError}
          onCancel={cancel}
          onSubmit={(payload) => perform(row, action, payload)}
        />
      );
    }
  }

  return { run, busy, notice, error, dialog };
};
