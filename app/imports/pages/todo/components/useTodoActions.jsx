import { Meteor } from "meteor/meteor";
import React, { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { MemberInfoContext } from "/imports/context/MemberInfoContext";
import { ReportDialog, ActionDialog } from "./Dialogs";
import { errorText } from "./format";

/**
 * The handlings of Att göra for the containers: Ta at once, Gjort and Klar
 * with their form, the others with a comment, which some must have. After
 * each the page is loaded again (`reload`), and the tab's number too.
 *
 * @param {{reload: () => Promise<any>, onRemoved?: () => void}} options
 * @returns {{run: (row: object, action: string) => void, busy: boolean, notice: string|null,
 *            error: string|null, dialog: React.ReactNode}}
 */
export const useTodoActions = ({ reload, onRemoved = () => {} }) => {
  const { t } = useTranslation();
  const { refetch } = useContext(MemberInfoContext);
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
      const notices = { take: "todoTakenNotice", done: "todoDoneNotice", complete: "todoCompletedNotice", post: "todoPostedNotice" };
      if (notices[action]) setNotice(t(notices[action], { name: row.name }));
      if (action === "remove") onRemoved();
      else await reload();
      refetch({ background: true });
    } catch (err) {
      if (err.error === "conflict") {
        // Someone got there first: show the page as it now is.
        setOpen(null);
        setError(errorText(t, err));
        await reload();
      } else if (open) setDialogError(errorText(t, err));
      else setError(errorText(t, err));
    } finally {
      setBusy(false);
    }
  };

  const run = (row, action) => {
    setDialogError(null);
    if (action === "take") perform(row, action);
    else setOpen({ row, action });
  };

  const cancel = () => setOpen(null);
  let dialog = null;
  if (open) {
    const { row, action } = open;
    if (["done", "complete"].includes(action)) {
      dialog = (
        <ReportDialog name={row.name} photo={row.resultPhoto || "none"} busy={busy} error={dialogError}
          onCancel={cancel} onSubmit={(payload) => perform(row, action, payload)} />
      );
    } else {
      dialog = (
        <ActionDialog
          title={t(`todoAction_${action}`)}
          text={t(`todoActionText_${action}`, { name: row.name, defaultValue: "" }) || null}
          confirmLabel={t(`todoAction_${action}`)}
          commentRequired={action === "return"}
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
