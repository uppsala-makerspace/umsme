import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import React, { useState, useEffect, useCallback } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import Layout from "/imports/components/Layout/Layout";
import Expenses from "./Expenses.jsx";

export default () => {
  const user = useTracker(() => Meteor.user());
  // Opened straight from a link, the login is still under way: wait for it.
  const loggingIn = useTracker(() => Meteor.loggingIn());
  const [loading, setLoading] = useState(true);
  const [expenses, setExpenses] = useState([]);
  const [toApprove, setToApprove] = useState([]);
  const [otherToApprove, setOtherToApprove] = useState([]);
  const [recentlyReviewed, setRecentlyReviewed] = useState([]);
  const [isApprover, setIsApprover] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [error, setError] = useState(null);
  const [searchParams] = useSearchParams();
  const budgetView = searchParams.get("tab") === "accounts" && searchParams.get("view") === "budget";
  const [budgetYear, setBudgetYear] = useState(new Date().getFullYear());
  const [budgetOverview, setBudgetOverview] = useState(null);
  const [budgetError, setBudgetError] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      const mine = await Meteor.callAsync("expenses.getMine");
      setExpenses(mine);
      // Sequential, never Promise.all — see app/CLAUDE.md.
      const review = await Meteor.callAsync("expenses.getToApprove");
      setToApprove(review.pending);
      setOtherToApprove(review.otherPending || []);
      setRecentlyReviewed(review.recentlyReviewed);
      setIsApprover(review.isApprover);
      const myAccounts = await Meteor.callAsync("expenses.getMyAccounts");
      setAccounts(myAccounts);
      setError(null);
    } catch (err) {
      console.error("Error fetching expenses:", err);
      setError(err.reason || err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchData();
  }, [user?._id, fetchData]);

  // The budget overview is only fetched once the budget view is opened, and
  // again when the year changes. It waits for the initial load so the calls
  // stay sequential (see app/CLAUDE.md).
  useEffect(() => {
    if (!user || !budgetView || loading) return;
    let cancelled = false;
    setBudgetOverview(null);
    Meteor.callAsync("expenses.getBudgetOverview", budgetYear)
      .then((result) => {
        if (cancelled) return;
        setBudgetOverview(result);
        setBudgetError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Error fetching budget overview:", err);
        setBudgetError(err.reason || err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [user?._id, budgetView, budgetYear, loading]);

  if (!Meteor.userId() && !loggingIn) {
    return <Navigate to="/login" />;
  }

  return (
    <Layout>
      <Expenses
        loading={loading}
        error={error}
        expenses={expenses}
        isApprover={isApprover}
        toApprove={toApprove}
        otherToApprove={otherToApprove}
        recentlyReviewed={recentlyReviewed}
        accounts={accounts}
        budgetOverview={{
          loading: !budgetOverview && !budgetError,
          error: budgetError,
          year: budgetYear,
          availableYears: budgetOverview?.availableYears || [budgetYear],
          accounts: budgetOverview?.accounts || [],
          bookkeeping: budgetOverview?.bookkeeping || [],
        }}
        onBudgetYearChange={setBudgetYear}
      />
    </Layout>
  );
};
