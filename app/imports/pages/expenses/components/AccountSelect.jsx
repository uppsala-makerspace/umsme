import React, { useState, useEffect } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import { ExclamationTriangleIcon, ChevronDownIcon } from "@heroicons/react/24/outline";

/** The value for sending one in without an account: an unspecified (general) one, whose account admin, board or the treasurer set. */
export const GENERAL = "general";

const KINDS = [
  { kind: "mine", labelKey: "expenseAccountMine" },
  { kind: "other", labelKey: "expenseAccountOther" },
  { kind: "unspecified", labelKey: "expenseAccountUnspecified" },
];

/** Which of the three a value is: null for none chosen, or an account not (yet) among `accounts`. */
const kindOf = (value, accounts) => {
  if (value === GENERAL) return "unspecified";
  const account = accounts.find((a) => a._id === value);
  if (!account) return null;
  return account.mine ? "mine" : "other";
};

/**
 * Choosing an expense's account, in three: my accounts (those of the groups
 * I am an active member of; for admin, board and the treasurer too, as when approving),
 * the other accounts, or unspecified (none, set later by admin, board or the
 * treasurer). Mine is the default; the select below lists those of the
 * chosen kind, or says that one has none of one's own. Right below, chosen
 * from the others or unspecified, the warning that it is rejected unless
 * agreed beforehand, shown as soon as that kind is chosen; not for one who
 * may use every account (`mayUseAll`: admin, board, the treasurer).
 * Used when starting a new expense and on its draft.
 *
 * @param {{ accounts: Array<{ _id, name, explanation?, mine? }>, mayUseAll?: boolean, value: string,
 *           onChange: (value) => void, children?: node }} props
 *   `value` an account's id, GENERAL or "" (none chosen); `children` shown
 *   below the select (the account's explanation, a link).
 */
const AccountSelect = ({ accounts, mayUseAll = false, value, onChange, children }) => {
  const { t } = useTranslation();
  const [kind, setKind] = useState(() => kindOf(value, accounts) || "mine");
  // The value decides the kind once the accounts are there (a saved draft).
  useEffect(() => {
    const known = kindOf(value, accounts);
    if (known) setKind(known);
  }, [value, accounts]);
  const choose = (next) => {
    setKind(next);
    if (next === "unspecified") onChange(GENERAL);
    else if (kindOf(value, accounts) !== next) onChange("");
  };
  const listed = accounts.filter((a) => (kind === "mine" ? a.mine : !a.mine));
  // Two cases only: one who may use every account is never warned; anyone
  // else is, as soon as they turn to the others or unspecified.
  const outside = !mayUseAll && kind !== "mine";
  return (
    <fieldset className="flex flex-col gap-2 border-0 p-0 m-0">
      <legend className="text-sm font-medium mb-1">{t("expenseAccount")}</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {KINDS.map(({ kind: option, labelKey }) => (
          <label key={option} className="flex items-center gap-2 cursor-pointer">
            <input type="radio" name="expenseAccountKind" value={option} checked={kind === option}
              onChange={() => choose(option)} className="w-4 h-4 accent-brand-green" />
            <span>{t(labelKey)}</span>
          </label>
        ))}
      </div>
      {kind !== "unspecified" && (
        kind === "mine" && listed.length === 0 ? (
          <p className="m-0 text-sm text-gray-600 p-3 bg-gray-50 border border-gray-200 rounded">{t("expenseNoOwnAccounts")}</p>
        ) : (
          // Its own chevron, not the browser's, which sits close to the edge.
          <div className="relative">
            <select
              aria-label={t("expenseAccount")}
              value={kindOf(value, accounts) === kind ? value : ""}
              onChange={(e) => onChange(e.target.value)}
              className="appearance-none w-full border border-gray-300 rounded p-3 pr-10 bg-white"
            >
              <option value="">{t("expenseChooseAccount")}</option>
              {listed.map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-600" aria-hidden="true" />
          </div>
        )
      )}
      {children}
      {outside && (
        <div role="alert" className="flex items-start gap-3 p-4 bg-red-50 border-2 border-red-600 rounded-lg text-red-900">
          <ExclamationTriangleIcon className="w-8 h-8 flex-shrink-0 text-red-600" />
          <div>
            <p className="m-0 mb-1 text-base font-bold">{t("expenseOutsideWarningTitle")}</p>
            <p className="m-0 text-sm">{t(kind === "unspecified" ? "expenseOutsideWarningGeneral" : "expenseOutsideWarning")}</p>
          </div>
        </div>
      )}
    </fieldset>
  );
};

AccountSelect.propTypes = {
  accounts: PropTypes.arrayOf(PropTypes.shape({
    _id: PropTypes.string, name: PropTypes.string, explanation: PropTypes.string, mine: PropTypes.bool,
  })).isRequired,
  mayUseAll: PropTypes.bool,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  children: PropTypes.node,
};

export default AccountSelect;
