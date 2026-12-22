import React, { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import { InformationCircleIcon, ExclamationTriangleIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import { localized } from "/imports/common/lib/groupRules";
import { control } from "../pages/activities/components/fields";

const KINDS = ["mine", "other", "unspecified"];

/** Which of the three a group is: mine (`manages`), other, or unspecified (none). */
const kindOf = (groupId, groups) => {
  if (!groupId) return null;
  const group = groups.find((g) => g._id === groupId);
  if (!group) return null;
  return group.manages ? "mine" : "other";
};

/**
 * Choosing the group a routine, task or activity belongs to, in three, as an
 * expense's account: my groups (`manages`: those one may act for; split in
 * those one is a member of and those one governs, when `member` tells and
 * there are both), the other groups, or unspecified (none); no others for
 * one who manages every group (board, admin). Below the choice a note for
 * the other groups and for unspecified (`notes`), a warning where `warn`
 * says one may not save so. Required: unspecified is a choice, my or the
 * other groups without a group chosen is not; `onChoice` tells the form
 * which of the three is chosen.
 *
 * @param {{id: string, groups: Array<{_id, name, manages, member}>, value: string, isNew: boolean,
 *          onChange: (groupId: string) => void, onChoice: (kind) => void,
 *          texts: {label, mine, other, unspecified, choose, noOwn, mineHint?, memberOf?, governs?},
 *          notes: {other?: {text, warn?}, unspecified?: {text, warn?}}}} props
 */
const GroupSelect = ({ id, groups, value, isNew, onChange, onChoice, texts, notes }) => {
  const { i18n } = useTranslation();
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
  const parts = choice === "mine" && texts.memberOf && listed.some((g) => g.member) && listed.some((g) => !g.member)
    ? [[texts.memberOf, listed.filter((g) => g.member)], [texts.governs, listed.filter((g) => !g.member)]]
    : null;
  const note = choice === "mine" ? null : notes[choice];

  return (
    <fieldset className="border-0 p-0 m-0 mb-4">
      <legend className="block mb-1 font-bold">{texts.label} <span className="text-red-600" aria-hidden="true">*</span></legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2 mb-2">
        {kinds.map((kind) => (
          <label key={kind} className="flex items-center gap-2 cursor-pointer">
            <input type="radio" name={`${id}-kind`} value={kind} checked={choice === kind}
              onChange={() => choose(kind)} className="w-4 h-4 accent-brand-green" />
            <span>{texts[kind]}</span>
          </label>
        ))}
      </div>
      {choice === "mine" && mine.length === 0 && (
        <p className="m-0 mb-2 text-sm text-gray-600 p-3 bg-gray-50 border border-gray-200 rounded">{texts.noOwn}</p>
      )}
      {choice !== "unspecified" && listed.length > 0 && (
        <div className="mb-2">
          {/* Its own chevron, not the browser's, which sits close to the edge. */}
          <div className="relative">
            <select id={id} aria-label={texts.label} className={`${control} appearance-none pr-10`}
              value={kindOf(value, groups) === choice ? value : ""} onChange={(e) => onChange(e.target.value)}>
              <option value="">{texts.choose}</option>
              {parts
                ? parts.map(([label, list]) => <optgroup key={label} label={label}>{list.map(option)}</optgroup>)
                : listed.map(option)}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-600" aria-hidden="true" />
          </div>
          {choice === "mine" && value && texts.mineHint && <p className="text-gray-500 mt-1 mb-0 text-xs">{texts.mineHint}</p>}
        </div>
      )}
      {note && (note.warn ? (
        <div role="alert" className="flex items-start gap-2 p-3 bg-red-50 border border-red-300 rounded text-red-800 text-sm">
          <ExclamationTriangleIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
          <p className="m-0">{note.text}</p>
        </div>
      ) : (
        <div role="note" className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-300 rounded text-amber-900 text-sm">
          <InformationCircleIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
          <p className="m-0">{note.text}</p>
        </div>
      ))}
    </fieldset>
  );
};

const noteShape = PropTypes.shape({ text: PropTypes.string, warn: PropTypes.bool });

GroupSelect.propTypes = {
  id: PropTypes.string.isRequired,
  groups: PropTypes.arrayOf(PropTypes.shape({
    _id: PropTypes.string, name: PropTypes.oneOfType([PropTypes.object, PropTypes.string]), manages: PropTypes.bool, member: PropTypes.bool,
  })).isRequired,
  value: PropTypes.string.isRequired,
  isNew: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
  onChoice: PropTypes.func,
  texts: PropTypes.shape({
    label: PropTypes.string, mine: PropTypes.string, other: PropTypes.string, unspecified: PropTypes.string,
    choose: PropTypes.string, noOwn: PropTypes.string, mineHint: PropTypes.string, memberOf: PropTypes.string, governs: PropTypes.string,
  }).isRequired,
  notes: PropTypes.shape({ other: noteShape, unspecified: noteShape }),
};

GroupSelect.defaultProps = { isNew: false, onChoice: () => {}, notes: {} };

export default GroupSelect;
