import React, { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import { InformationCircleIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import { localized } from "/imports/common/lib/groupRules";
import { control } from "../../activities/components/fields";

const KINDS = ["mine", "other", "unspecified"];

/** Which of the three a group is: mine (one manages it), other, or unspecified (none). */
const kindOf = (groupId, groups) => {
  if (!groupId) return null;
  const group = groups.find((g) => g._id === groupId);
  if (!group) return null;
  return group.manages ? "mine" : "other";
};

/**
 * Choosing the responsible group of a new or changed routine or task, in
 * three, as an expense's account: my groups (those one manages: publishes
 * in at once and may name whom to ask in; split in those one is a member of
 * and those one governs, when there are both), the other groups, or
 * unspecified (none: the board assigns it); no others for one who manages
 * every group (board, admin). Chosen among the others or
 * unspecified, it says right below that it becomes a proposal and one waits
 * for the group's (or the board's) decision. Required: unspecified is a
 * choice, my or the other groups without a group chosen is not; `onChoice`
 * tells the form which of the three is chosen.
 *
 * @param {{kind: 'task'|'routine', groups: Array<{_id, name, manages}>, value: string,
 *          isNew: boolean, onChange: (groupId: string) => void}} props
 */
const GroupSelect = ({ kind, groups, value, isNew, onChange, onChoice }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  const mine = groups.filter((g) => g.manages);
  // Board and admin manage every group: for them there are no others.
  const kinds = KINDS.filter((k) => k !== "other" || groups.some((g) => !g.manages));
  // A saved one without a group is unspecified; a new one starts among one's own.
  const [choice, setChoice] = useState(() => kindOf(value, groups) || (value || isNew ? "mine" : "unspecified"));
  useEffect(() => {
    const known = kindOf(value, groups);
    if (known) setChoice(known);
  }, [value, groups]);
  useEffect(() => { onChoice(choice); }, [choice]);
  const choose = (next) => {
    setChoice(next);
    if (next === "unspecified" || kindOf(value, groups) !== next) onChange("");
  };
  const listed = choice === "mine" ? mine : groups.filter((g) => !g.manages);
  const option = (g) => <option key={g._id} value={g._id}>{localized(g.name, lang) || g.name}</option>;
  // One's own split in those one is a member of and those one governs, when
  // there are both.
  const parts = choice === "mine" && listed.some((g) => g.member) && listed.some((g) => !g.member)
    ? [["todoGroupMemberOf", listed.filter((g) => g.member)], ["todoGroupGoverns", listed.filter((g) => !g.member)]]
    : null;
  const proposes = choice === "other" || choice === "unspecified";

  return (
    <fieldset className="border-0 p-0 m-0 mb-4">
      <legend className="block mb-1 font-bold">{t("todoGroupLabel")} <span className="text-red-600" aria-hidden="true">*</span></legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2 mb-2">
        {kinds.map((option) => (
          <label key={option} className="flex items-center gap-2 cursor-pointer">
            <input type="radio" name="todoGroupKind" value={option} checked={choice === option}
              onChange={() => choose(option)} className="w-4 h-4 accent-brand-green" />
            <span>{t(`todoGroupKind_${option}`)}</span>
          </label>
        ))}
      </div>
      {choice === "mine" && mine.length === 0 && (
        <p className="m-0 mb-2 text-sm text-gray-600 p-3 bg-gray-50 border border-gray-200 rounded">{t("todoGroupNoOwn")}</p>
      )}
      {choice !== "unspecified" && listed.length > 0 && (
        <div className="mb-2">
          {/* Its own chevron, not the browser's, which sits close to the edge. */}
          <div className="relative">
            <select id="todo-group" aria-label={t("todoGroupLabel")} className={`${control} appearance-none pr-10`}
              value={kindOf(value, groups) === choice ? value : ""} onChange={(e) => onChange(e.target.value)}>
              <option value="">{t("todoChooseGroup")}</option>
              {parts
                ? parts.map(([label, list]) => <optgroup key={label} label={t(label)}>{list.map(option)}</optgroup>)
                : listed.map(option)}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-600" aria-hidden="true" />
          </div>
          {choice === "mine" && value && <p className="text-gray-500 mt-1 mb-0 text-xs">{t("todoGroupManages")}</p>}
        </div>
      )}
      {proposes && (
        <div role="note" className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-300 rounded text-amber-900 text-sm">
          <InformationCircleIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
          <p className="m-0">{t(choice === "other" ? `todoGroupProposes_${kind}` : `todoGroupUnspecified_${kind}`)}</p>
        </div>
      )}
    </fieldset>
  );
};

GroupSelect.propTypes = {
  kind: PropTypes.oneOf(["task", "routine"]).isRequired,
  groups: PropTypes.arrayOf(PropTypes.shape({ _id: PropTypes.string, name: PropTypes.oneOfType([PropTypes.object, PropTypes.string]), manages: PropTypes.bool, member: PropTypes.bool,
  })).isRequired,
  value: PropTypes.string.isRequired,
  isNew: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
  onChoice: PropTypes.func,
};

GroupSelect.defaultProps = { isNew: false, onChoice: () => {} };

export default GroupSelect;
