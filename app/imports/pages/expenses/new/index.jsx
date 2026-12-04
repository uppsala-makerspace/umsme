import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import React, { useState, useEffect } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import Layout from "/imports/components/Layout/Layout";
import NewExpense from "./NewExpense";
import { safeReturnTo } from "../utils";
import { GENERAL } from "../components/AccountSelect";

export default () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useTracker(() => Meteor.user());
  // Opened straight from a link, the login is still under way: wait for it.
  const loggingIn = useTracker(() => Meteor.loggingIn());
  const [busy, setBusy] = useState(false);
  // The account, chosen first, kept in the URL with the type: an account's
  // id or GENERAL. Started from a group's expense account page it comes
  // preselected, with the page to return to once the expense is finished.
  const account = searchParams.get("account") || "";
  const [accounts, setAccounts] = useState([]);
  // Admin and board may use every account: no warning for another one, or none.
  const [mayUseAll, setMayUseAll] = useState(false);
  useEffect(() => {
    if (!user) return;
    Meteor.callAsync("expenses.getAccounts").then((choices) => {
      setAccounts(choices.accounts);
      setMayUseAll(choices.mayUseAll);
    }, (err) => console.error("Error fetching accounts:", err));
  }, [user?._id]);
  const chooseAccount = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set("account", value); else next.delete("account");
    setSearchParams(next, { replace: true });
  };
  const returnTo = safeReturnTo(searchParams.get("returnTo"));
  // Receipt or invoice, chosen first. Kept in the URL (pushed, not replaced)
  // so the back arrow from the capture step returns to the choice.
  const requestedType = searchParams.get("type");
  const type = ["receipt", "invoice"].includes(requestedType) ? requestedType : null;
  const chooseType = (choice) => {
    const next = new URLSearchParams(searchParams);
    next.set("type", choice);
    setSearchParams(next);
  };

  const handleCapture = async ({ base64, mimeType }) => {
    setBusy(true);
    try {
      const general = account === GENERAL;
      const id = await Meteor.callAsync("expenses.create", base64, mimeType, general ? null : account || null, type, { general });
      const query = returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : "";
      // Replace so history-back from the detail page skips the capture view
      // (going "back" to it would start a new expense).
      navigate(`/expenses/${id}${query}`, { replace: true });
    } catch (err) {
      console.error("Error creating expense:", err);
      alert(err.reason || err.message);
      setBusy(false);
    }
  };

  if (!Meteor.userId() && !loggingIn) {
    return <Navigate to="/login" />;
  }

  return (
    <Layout>
      <NewExpense type={type} accounts={accounts} mayUseAll={mayUseAll} account={account} busy={busy}
        onChooseAccount={chooseAccount} onChooseType={chooseType} onCapture={handleCapture} />
    </Layout>
  );
};
