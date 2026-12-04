import React, { useState, useEffect } from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PaperAirplaneIcon, InformationCircleIcon, ExclamationTriangleIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import MainContent from "../../../components/MainContent";
import DateField from "../../../components/DateField";
import Loader from "../../../components/Loader";
import Button from "../../../components/Button";
import ReceiptCapture from "../components/ReceiptCapture";
import ExpenseDocument from "../components/ExpenseDocument";
import PlaceAutocomplete from "../components/PlaceAutocomplete";
import AccountSelect, { GENERAL } from "../components/AccountSelect";
import { isEditable, formatDate, toDateInputValue, statusLabelKey } from "../utils";
import { isPdf } from "/imports/common/lib/expenseType";

const ExpenseDetail = ({
  loading,
  error,
  expense,
  accounts,
  mayUseAll,
  placeSuggestions,
  receiptUrl,
  onSave,
  onSubmit,
  onRetract,
  onAbort,
  onReplacePhoto,
  onApprove,
  onReject,
  onUnapprove,
  onSetAccount,
}) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  const [type, setType] = useState("receipt");
  const [dueDate, setDueDate] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseAccountId, setExpenseAccountId] = useState("");
  const [place, setPlace] = useState("");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [showRejectReason, setShowRejectReason] = useState(false);
  // Undoing an approval and removing are confirmed in place, not with window.confirm().
  const [confirmingUnapprove, setConfirmingUnapprove] = useState(false);
  const [confirmingAbort, setConfirmingAbort] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  // A reviewer role setting the account of a submitted expense.
  const [newAccountId, setNewAccountId] = useState("");

  useEffect(() => {
    if (expense) {
      setType(expense.type || "receipt");
      setDueDate(toDateInputValue(expense.dueDate));
      setAmount(expense.amount != null ? String(expense.amount) : "");
      // A draft chosen as general keeps that choice (`general`).
      setExpenseAccountId(expense.expenseAccountId || (expense.general ? GENERAL : ""));
      setNewAccountId(expense.expenseAccountId || "");
      setPlace(expense.place || "");
      setDate(toDateInputValue(expense.date));
      setNote(expense.note || "");
    }
  }, [expense]);

  if (loading) {
    return (
      <MainContent>
        <Loader />
      </MainContent>
    );
  }

  if (error || !expense) {
    return (
      <MainContent>
        <p className="text-red-600 text-center p-8">{error || t("expenseNotFound")}</p>
      </MainContent>
    );
  }

  // A rejected expense is editable — but only by the one who submitted it. A
  // reviewer opening the same expense gets the read-only view.
  const isReviewer = expense.isOwn === false;
  const editable = !isReviewer && isEditable(expense.status);
  // While editing, the type picked in the form; otherwise the saved one.
  const invoice = (editable ? type : expense.type) === "invoice";
  const pdf = isPdf(expense.mimeType);
  // An account, or general (none), must be chosen.
  const canSubmit =
    !!amount && Number(amount) > 0 && !!expenseAccountId && (!invoice || !!dueDate);
  const general = expenseAccountId === GENERAL;

  // The account currently in play: the picked one while editing, the saved one
  // otherwise. Its overview page is not group-scoped, so the id is enough.
  const shownAccount = accounts.find(
    (a) => a._id === (editable ? expenseAccountId : expense.expenseAccountId)
  );

  const accountPath = shownAccount ? `/expense-accounts/${shownAccount._id}` : null;

  const run = async (fn, ...args) => {
    setActionLoading(true);
    try {
      await fn(...args);
    } finally {
      setActionLoading(false);
    }
  };

  const formFields = () => ({
    type,
    dueDate: invoice && dueDate ? new Date(dueDate) : null,
    amount: amount === "" ? null : Number(amount),
    expenseAccountId: expenseAccountId && !general ? expenseAccountId : null,
    general,
    place,
    date: date ? new Date(date) : undefined,
    note,
  });

  const handleSave = () => run(onSave, formFields());
  // Persist the current form values before submitting, so the server validates
  // exactly what the user sees rather than the last-saved (possibly stale) doc.
  const handleSubmit = () => run(onSubmit, formFields());

  return (
    <MainContent>
      <h2 className="text-2xl mb-1">{t(invoice ? "expenseTypeInvoice" : "expenseTypeReceipt")}</h2>
      <p className="text-sm text-gray-500 mb-4">{t(statusLabelKey({ ...expense, type: invoice ? "invoice" : "receipt" }))}</p>

      {expense.status === "rejected" && expense.rejectionReason && (
        <div className="p-4 mb-6 bg-blue-50 border border-blue-200 rounded-lg">
          <span className="block text-xs font-semibold text-blue-800 uppercase tracking-wide mb-1">
            {t("expenseRejectionReason")}
          </span>
          <p className="m-0 text-sm text-blue-800">{expense.rejectionReason}</p>
        </div>
      )}

      {receiptUrl ? (
        <div className="relative mb-6">
          {/* The replace buttons float bottom-right; a PDF card needs room for them. */}
          <ExpenseDocument
            url={receiptUrl}
            mimeType={expense.mimeType}
            invoice={invoice}
            className={editable && pdf ? "pb-14" : ""}
          />
          {editable && (
            <ReceiptCapture
              overlay
              invoice={invoice}
              busy={actionLoading}
              onCapture={(img) => run(onReplacePhoto, { ...img, type })}
            />
          )}
        </div>
      ) : (
        <p className="text-gray-400 mb-6">{t("expenseReceiptLoading")}</p>
      )}

      {editable ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t("expenseType")}</span>
            <div className="inline-flex rounded-lg border border-gray-300 overflow-hidden" role="group">
              {["receipt", "invoice"].map((choice) => (
                <button
                  key={choice}
                  type="button"
                  onClick={() => setType(choice)}
                  aria-pressed={type === choice}
                  className={`flex-1 px-3 py-2 border-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                    type === choice ? "bg-brand-green text-white" : "bg-white text-gray-700"
                  }`}
                >
                  {t(choice === "invoice" ? "expenseTypeInvoice" : "expenseTypeReceipt")}
                </button>
              ))}
            </div>
            <span className="text-xs text-gray-500">
              {t(invoice ? "expenseTypeInvoiceHint" : "expenseTypeReceiptHint")}
            </span>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t("expenseAmount")}</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="border border-gray-300 rounded p-3"
            />
          </label>

          <AccountSelect accounts={accounts} mayUseAll={mayUseAll} value={expenseAccountId} onChange={setExpenseAccountId}>
            {expenseAccountId && shownAccount && (
              <span className="text-xs text-gray-500">{shownAccount.explanation}</span>
            )}
            {accountPath && (
              <Link to={accountPath} className="text-xs text-gray-600 hover:underline">
                {t("expenseOpenAccount")} &rarr;
              </Link>
            )}
          </AccountSelect>

          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t(invoice ? "expenseSupplier" : "expensePlace")}</span>
            <PlaceAutocomplete
              value={place}
              onChange={setPlace}
              suggestions={placeSuggestions}
              placeholder={t(invoice ? "expenseSupplierPlaceholder" : "expensePlacePlaceholder")}
              className="border border-gray-300 rounded p-3 w-full"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t(invoice ? "expenseInvoiceDate" : "expenseDate")}</span>
            <DateField value={date} onChange={setDate} className="border border-gray-300 rounded p-3" />
          </label>

          {invoice && (
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium">{t("expenseDueDate")}</span>
              <DateField value={dueDate} onChange={setDueDate} className="border border-gray-300 rounded p-3" />
            </label>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t("expenseNote")}</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              className="border border-gray-300 rounded p-3"
              placeholder={t(invoice ? "expenseNotePlaceholderInvoice" : "expenseNotePlaceholder")}
            />
          </label>

          <div className="flex gap-2">
            <Button className="flex-1" disabled={actionLoading} onClick={handleSave}>
              {t("expenseSave")}
            </Button>
            <Button
              className="flex-1"
              disabled={actionLoading || !canSubmit}
              onClick={handleSubmit}
            >
              <PaperAirplaneIcon className="w-4 h-4 inline" /> {t("expenseSubmit")}
            </Button>
          </div>
          {!canSubmit && (
            <div className="flex items-start gap-2 p-3 bg-yellow-50 border border-yellow-300 rounded-lg text-sm text-yellow-800">
              <InformationCircleIcon className="w-5 h-5 flex-shrink-0" />
              <span>{t(invoice ? "expenseSubmitHintInvoice" : "expenseSubmitHint")}</span>
            </div>
          )}

          {confirmingAbort ? (
            <div className="p-3 bg-yellow-50 border border-yellow-300 rounded-lg text-yellow-800" role="group" aria-label={t("expenseAbort")}>
              <p className="m-0 mb-2 text-sm">{t("expenseAbortConfirm")}</p>
              <div className="flex gap-3">
                <Button type="button" variant="danger" className="flex-1" disabled={actionLoading} onClick={() => run(onAbort)}>
                  {t("expenseAbort")}
                </Button>
                <Button type="button" variant="secondary" className="flex-1" disabled={actionLoading} onClick={() => setConfirmingAbort(false)}>
                  {t("cancel")}
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" variant="danger" fullWidth disabled={actionLoading} onClick={() => setConfirmingAbort(true)}>
              {t("expenseAbort")}
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2 text-sm text-gray-700">
          {/* Only set when someone else is looking at it, i.e. a reviewer. */}
          {expense.submitterName && (
            <div>
              <span className="font-semibold">{t("expenseSubmittedBy")}:</span>{" "}
              {expense.submitterName}
            </div>
          )}
          {/* For the reviewers: sent in from outside the submitter's accounts, or as general. */}
          {isReviewer && expense.outsideAccount && (
            <div role="alert" className="flex items-start gap-2 p-3 bg-orange-50 border-2 border-orange-500 rounded-lg text-orange-900">
              <ExclamationTriangleIcon className="w-6 h-6 flex-shrink-0 text-orange-600" />
              <span className="font-semibold">{t("expenseOutsideReviewer")}</span>
            </div>
          )}
          <div><span className="font-semibold">{t("expenseAmount")}:</span> {expense.amount} kr</div>
          <div>
            <span className="font-semibold">{t("expenseAccount")}:</span>{" "}
            {accountPath ? (
              <Link to={accountPath} className="text-gray-700 hover:underline">
                {expense.accountName} &rarr;
              </Link>
            ) : (
              expense.accountName || (expense.status === "pending" ? "—" : t("expenseNoAccount"))
            )}
          </div>
          {expense.place && (
            <div>
              <span className="font-semibold">{t(invoice ? "expenseSupplier" : "expensePlace")}:</span>{" "}
              {expense.place}
            </div>
          )}
          <div>
            <span className="font-semibold">{t(invoice ? "expenseInvoiceDate" : "expenseDate")}:</span>{" "}
            {formatDate(expense.date, lang)}
          </div>
          {invoice && expense.dueDate && (
            <div>
              <span className="font-semibold">{t("expenseDueDate")}:</span> {formatDate(expense.dueDate, lang)}
            </div>
          )}
          {expense.note && <div><span className="font-semibold">{t("expenseNote")}:</span> {expense.note}</div>}

          {/* The review trail: each entry appears once it has happened. */}
          {expense.submittedAt && (
            <div>
              <span className="font-semibold">{t("expenseDateLabelSubmitted")}:</span>{" "}
              {formatDate(expense.submittedAt, lang)}
            </div>
          )}
          {expense.rejectedByName && (
            <div>
              <span className="font-semibold">{t("expenseRejectedBy")}:</span> {expense.rejectedByName}
            </div>
          )}
          {expense.rejectedAt && (
            <div>
              <span className="font-semibold">{t("expenseDateLabelRejected")}:</span>{" "}
              {formatDate(expense.rejectedAt, lang)}
            </div>
          )}
          {expense.confirmedByName && (
            <div>
              <span className="font-semibold">{t("expenseConfirmedBy")}:</span> {expense.confirmedByName}
            </div>
          )}
          {expense.confirmedAt && (
            <div>
              <span className="font-semibold">{t("expenseDateLabelConfirmed")}:</span>{" "}
              {formatDate(expense.confirmedAt, lang)}
            </div>
          )}
          {expense.bookkeepingAccount && (
            <div>
              <span className="font-semibold">{t("expenseBookkeepingAccount")}:</span>{" "}
              {expense.bookkeepingAccount}
              {expense.bookkeepingAccountName && ` ${expense.bookkeepingAccountName}`}
            </div>
          )}
          {expense.reimbursedDate && (
            <div>
              <span className="font-semibold">{t(invoice ? "expensePaidDate" : "expenseReimbursedDate")}:</span>{" "}
              {formatDate(expense.reimbursedDate, lang)}
            </div>
          )}

          {/* Admin, board and the treasurer set the account of a submitted
              one: a general one, or one on the wrong account. */}
          {expense.canSetAccount && (
            <div className="flex flex-col gap-2 p-3 mt-2 border border-gray-300 rounded-lg">
              <label htmlFor="setAccount" className="font-semibold">
                {t(expense.expenseAccountId ? "expenseChangeAccount" : "expenseSetAccount")}
              </label>
              {/* Its own chevron, not the browser's, which sits close to the edge. */}
              <div className="relative">
                <select id="setAccount" value={newAccountId} onChange={(e) => setNewAccountId(e.target.value)}
                  className="appearance-none w-full border border-gray-300 rounded p-3 pr-10 bg-white">
                  <option value="">{t("expenseChooseAccount")}</option>
                  {(expense.accountChoices || []).map((a) => (
                    <option key={a._id} value={a._id}>{a.name}</option>
                  ))}
                </select>
                <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-600" aria-hidden="true" />
              </div>
              <p className="m-0 text-sm text-gray-600">{t("expenseSetAccountHint")}</p>
              <Button type="button" disabled={actionLoading || !newAccountId || newAccountId === expense.expenseAccountId}
                onClick={() => run(() => onSetAccount(newAccountId))}>
                {t("expenseSaveAccount")}
              </Button>
            </div>
          )}

          {/* Reviewing someone else's submitted expense. The owner never gets
              here — reviewing your own is refused server-side too. A general
              one is only rejected, until it has an account. */}
          {expense.canApprove || expense.canReject ? (
            <>
              <div className="flex items-start gap-2 p-3 mt-2 bg-blue-50 border border-blue-300 rounded-lg text-blue-800">
                <InformationCircleIcon className="w-5 h-5 flex-shrink-0" />
                <span>{t(expense.canApprove ? "expenseApproveHint" : "expenseGeneralHint")}</span>
              </div>
              <div className="flex gap-3">
                {expense.canApprove && (
                  <Button
                    className="flex-1"
                    disabled={actionLoading}
                    onClick={() => run(onApprove)}
                  >
                    {t("expenseApprove")}
                  </Button>
                )}
                <Button
                  variant="danger"
                  className="flex-1"
                  disabled={actionLoading}
                  onClick={() => setShowRejectReason(true)}
                >
                  {t("expenseReject")}
                </Button>
              </div>
              {showRejectReason && (
                <div className="flex flex-col gap-2 p-3 border border-red-300 rounded-lg bg-red-50">
                  <label htmlFor="rejectReason" className="font-semibold">
                    {t("expenseRejectionReason")}
                  </label>
                  <textarea
                    id="rejectReason"
                    rows={3}
                    className="bg-surface border border-black rounded py-2.5 px-3 text-base font-mono w-full box-border focus:outline-none focus:border-brand-green focus:ring-2 focus:ring-brand-green/20"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                  <p className="text-sm text-gray-600">{t("expenseRejectReasonHint")}</p>
                  <div className="flex gap-3">
                    <Button
                      variant="danger"
                      className="flex-1"
                      disabled={actionLoading || !rejectReason.trim()}
                      onClick={() => run(() => onReject(rejectReason.trim()))}
                    >
                      {t("expenseRejectConfirm")}
                    </Button>
                    <Button
                      variant="secondary"
                      className="flex-1"
                      disabled={actionLoading}
                      onClick={() => {
                        setShowRejectReason(false);
                        setRejectReason("");
                      }}
                    >
                      {t("cancel")}
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : expense.canUnapprove ? (
            /* Approved, but not yet paid: a reviewer may send it back to
               submitted, e.g. after approving by mistake. */
            <>
              <div className="flex items-start gap-2 p-3 mt-2 bg-yellow-50 border border-yellow-300 rounded-lg text-yellow-800">
                <InformationCircleIcon className="w-5 h-5 flex-shrink-0" />
                <span>{t("expenseUnapproveHint")}</span>
              </div>
              {confirmingUnapprove ? (
                <div className="flex gap-3">
                  <Button
                    variant="danger"
                    className="flex-1"
                    disabled={actionLoading}
                    onClick={() =>
                      run(async () => {
                        await onUnapprove();
                        setConfirmingUnapprove(false);
                      })
                    }
                  >
                    {t("expenseUnapproveConfirm")}
                  </Button>
                  <Button
                    variant="secondary"
                    className="flex-1"
                    disabled={actionLoading}
                    onClick={() => setConfirmingUnapprove(false)}
                  >
                    {t("cancel")}
                  </Button>
                </div>
              ) : (
                <Button
                  variant="secondary"
                  fullWidth
                  disabled={actionLoading}
                  onClick={() => setConfirmingUnapprove(true)}
                >
                  {t("expenseUnapprove")}
                </Button>
              )}
            </>
          ) : isReviewer ? (
            /* Already reviewed, or not this reviewer's to act on: nothing to
               offer — the status and the reason above say it all. */
            null
          ) : expense.status === "submitted" ? (
            <>
              <div className="flex items-start gap-2 p-3 mt-2 bg-yellow-50 border border-yellow-300 rounded-lg text-yellow-800">
                <InformationCircleIcon className="w-5 h-5 flex-shrink-0" />
                <span>{t("expenseRetractHint")}</span>
              </div>
              <Button
                variant="secondary"
                fullWidth
                disabled={actionLoading}
                onClick={() => run(onRetract)}
              >
                {t("expenseRetract")}
              </Button>
            </>
          ) : (
            <p className="text-gray-500 mt-2">{t("expenseLocked")}</p>
          )}
        </div>
      )}
    </MainContent>
  );
};

ExpenseDetail.propTypes = {
  loading: PropTypes.bool,
  error: PropTypes.string,
  expense: PropTypes.object,
  accounts: PropTypes.array,
  placeSuggestions: PropTypes.array,
  receiptUrl: PropTypes.string,
  onSave: PropTypes.func,
  onSubmit: PropTypes.func,
  onRetract: PropTypes.func,
  onAbort: PropTypes.func,
  onReplacePhoto: PropTypes.func,
  onApprove: PropTypes.func,
  onReject: PropTypes.func,
  onUnapprove: PropTypes.func,
  onSetAccount: PropTypes.func,
  mayUseAll: PropTypes.bool,
};

ExpenseDetail.defaultProps = {
  loading: false,
  error: null,
  expense: null,
  accounts: [],
  placeSuggestions: [],
  receiptUrl: null,
  onSave: () => {},
  onSubmit: () => {},
  onRetract: () => {},
  onAbort: () => {},
  onReplacePhoto: () => {},
  onApprove: () => {},
  onReject: () => {},
  onUnapprove: () => {},
};

export default ExpenseDetail;
