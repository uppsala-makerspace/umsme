import React, { useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import { PlusIcon, XMarkIcon, ChevronUpIcon, ChevronDownIcon } from "@heroicons/react/20/solid";
import { ESTIMATES, LEVELS, CONFIRMATIONS, RESULT_PHOTOS, SHARINGS } from "/imports/common/lib/todoRules";
import { localized } from "/imports/common/lib/groupRules";
import { groupWorkshopIds } from "/imports/common/lib/activityRules";
import Button from "/imports/components/Button";
import ImageCard from "../../activities/components/ImageCard";
import { TextField, SelectField, CheckField, Field, Card, control } from "../../activities/components/fields";
import { estimateText, levelText, fieldsText } from "../components/format";
import { todoMissing, choiceType, choicesKind, newChoice, moveItem } from "/imports/common/lib/todoValues";
import GroupSelect from "../../../components/GroupSelect";

// What a new one may become, by whether one manages its group: published at
// once (a task also taken by oneself), else proposed to the group; a draft
// always. The first is the main button.
const MODES = {
  task: { manages: ["post", "self", "draft"], other: ["propose", "draft"] },
  routine: { manages: ["publish", "draft"], other: ["propose", "draft"] },
};
const PUBLISHING = ["post", "self", "publish"];
const MODE_LABELS = {
  save: "save", draft: "todoSaveDraft", propose: "todoAction_propose", post: "todoAction_publish", publish: "todoAction_publish", self: "todoAction_doSelf",
};

/** The steps (checklist), one field each, added and removed; never required. */
const Steps = ({ steps, onChange, inheritedCount }) => {
  const { t } = useTranslation();
  const set = (i, value) => onChange(steps.map((s, j) => (j === i ? value : s)));
  return (
    <Field id="todo-step-0" label={t("todoChecklistLabel")}
      hint={inheritedCount && !steps.some((s) => s.trim()) ? t("todoInheritedSteps", { count: inheritedCount }) : t("todoChecklistHint")}>
      <ol className="list-none m-0 p-0">
        {steps.map((step, i) => (
          // eslint-disable-next-line react/no-array-index-key
          <li key={i} className="flex items-center gap-2 mb-2">
            <span className="w-6 h-6 shrink-0 rounded-full bg-gray-200 text-gray-700 text-xs font-bold flex items-center justify-center" aria-hidden="true">{i + 1}</span>
            <input id={`todo-step-${i}`} className={control} value={step} maxLength={300}
              aria-label={t("todoStepN", { n: i + 1 })} onChange={(e) => set(i, e.target.value)} />
            {steps.length > 1 && (
              <button type="button" onClick={() => onChange(steps.filter((_, j) => j !== i))}
                className="shrink-0 p-1 bg-transparent border-0 cursor-pointer text-gray-500" aria-label={t("todoRemoveStep", { n: i + 1 })}>
                <XMarkIcon className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ol>
      <button type="button" onClick={() => onChange([...steps, ""])}
        className="flex items-center gap-1 text-sm bg-transparent border-0 p-0 cursor-pointer underline">
        <PlusIcon className="w-4 h-4" aria-hidden="true" />{t("todoAddStep")}
      </button>
    </Field>
  );
};

/**
 * A routine's choices ("Gäller"): rooms and free texts in the order they are
 * offered, one of which a task of it is for, picked when taking, doing or
 * posting it. All rooms (chosen among the spaces) or all texts, never mixed:
 * the first one added decides. Moved up and down and removed. A new one has
 * no key: the server gives it one.
 */
const ChoicesEditor = ({ choices, spaces, onChange }) => {
  const { t } = useTranslation();
  const set = (i, change) => onChange(choices.map((c, j) => (j === i ? { ...c, ...change } : c)));
  const move = (i, by) => onChange(moveItem(choices, i, by));
  const add = (type) => onChange([...choices, newChoice(type)]);
  // Rooms or free choices, as the first one is; either while there are none.
  const kind = choicesKind(choices);
  const iconButton = "shrink-0 p-1 bg-transparent border-0 cursor-pointer text-gray-500 disabled:opacity-30";
  return (
    <Field id="todo-choice-0" label={t("todoChoicesLabel")} note={t("todoOptional")} hint={t("todoChoicesHint")}>
      <ol className="list-none m-0 p-0">
        {choices.map((c, i) => {
          const n = i + 1;
          return (
            // eslint-disable-next-line react/no-array-index-key
            <li key={c.key || `new-${i}`} className="flex items-center gap-1 mb-2">
              {choiceType(c) === "space" ? (
                <span className="relative flex-1 min-w-0">
                  <select id={`todo-choice-${i}`} className={`${control} appearance-none pr-10`} value={c.spaceId} aria-label={t("todoChoiceN", { n })}
                    onChange={(e) => set(i, { spaceId: e.target.value })}>
                    <option value="">{t("todoChooseSpace")}</option>
                    {spaces.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-600" aria-hidden="true" />
                </span>
              ) : (
                <input id={`todo-choice-${i}`} className={control} value={c.label} maxLength={100} aria-label={t("todoChoiceN", { n })}
                  placeholder={t("todoChoicePlaceholder")} onChange={(e) => set(i, { label: e.target.value })} />
              )}
              <button type="button" className={iconButton} disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("todoChoiceUp", { n })}>
                <ChevronUpIcon className="w-5 h-5" aria-hidden="true" />
              </button>
              <button type="button" className={iconButton} disabled={i === choices.length - 1} onClick={() => move(i, 1)} aria-label={t("todoChoiceDown", { n })}>
                <ChevronDownIcon className="w-5 h-5" aria-hidden="true" />
              </button>
              <button type="button" className={iconButton} onClick={() => onChange(choices.filter((_, j) => j !== i))} aria-label={t("todoChoiceRemove", { n })}>
                <XMarkIcon className="w-5 h-5" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-4">
        {kind !== "text" && (
          <button type="button" onClick={() => add("space")} className="flex items-center gap-1 text-sm bg-transparent border-0 p-0 cursor-pointer underline">
            <PlusIcon className="w-4 h-4" aria-hidden="true" />{t("todoAddChoiceSpace")}
          </button>
        )}
        {kind !== "space" && (
          <button type="button" onClick={() => add("text")} className="flex items-center gap-1 text-sm bg-transparent border-0 p-0 cursor-pointer underline">
            <PlusIcon className="w-4 h-4" aria-hidden="true" />{t("todoAddChoiceText")}
          </button>
        )}
      </div>
    </Field>
  );
};

ChoicesEditor.propTypes = {
  choices: PropTypes.arrayOf(PropTypes.shape({ key: PropTypes.string, spaceId: PropTypes.string, label: PropTypes.string, type: PropTypes.string })).isRequired,
  // The spaces to choose, as options ({value, label}).
  spaces: PropTypes.arrayOf(PropTypes.shape({ value: PropTypes.string, label: PropTypes.string })).isRequired,
  onChange: PropTypes.func.isRequired,
};

/**
 * Write a new routine or task, or change one. A task of a routine shows the
 * routine's values where its own are empty, and keeps the routine's group.
 * A new one is saved as a draft, proposed to its group (or to none, for the
 * board to assign) or, by one who manages the group, published at once;
 * what is missing for that is said under the buttons.
 */
const TodoEditForm = ({
  kind, isNew, values, onChange, choices, contacts, routine, image, saving, error, onSubmit, onCancel,
}) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  const inherited = routine?.fields || null;
  const fromRoutine = !!inherited;
  const groupId = fromRoutine ? inherited.groupId : values.groupId;
  const manages = !!choices.groups.find((g) => g._id === groupId)?.manages;
  // Which of my groups, the others or unspecified the group is chosen among:
  // among the first two a group must be chosen (unspecified is a choice).
  const [groupChoice, setGroupChoice] = useState(null);
  const groupUnchosen = !fromRoutine && groupChoice !== null && groupChoice !== "unspecified" && !values.groupId;
  const found = todoMissing(values, inherited);
  const missing = { ...found, save: [...(groupUnchosen ? ["groupId"] : []), ...found.save] };
  const modes = isNew ? MODES[kind][manages ? "manages" : "other"] : ["save"];
  const level = values.level || inherited?.level;
  // What must be filled in to save at all (saveMissing) is marked; on a task
  // of a routine nothing is, an empty field being the routine's.
  const required = !fromRoutine;
  const name = (list, id) => localized(list.find((x) => x._id === id)?.name, lang);
  // An empty choice: on a task of a routine the routine's, else `fallback`.
  const empty = (field, label, fallback = t("todoNoneChosen")) => (inherited?.[field]
    ? t("todoAsRoutine", { value: label(inherited[field]) })
    : fallback);
  const placeholder = (field) => inherited?.[field] || "";
  const set = (field) => (value) => onChange(field, value);
  // The area it is shown at follows its group: the workshop, area of
  // interest or course the group belongs to, as an activity is its group's.
  const areaId = groupId ? groupWorkshopIds(choices.groups, choices.workshops)[groupId] : null;
  const options = (list) => list.map((x) => ({ value: x._id, label: localized(x.name, lang) || x.name }));
  let missingNote = null;
  if (missing.save.length) missingNote = t("todoMissingToSave", { fields: fieldsText(t, missing.save) });
  else if ((manages || !isNew) && missing.publish.length) missingNote = t("todoMissingToPublish", { fields: fieldsText(t, missing.publish) });

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(modes[0]); }}>
      <h2 className="text-2xl m-0 mb-1">{t(`todo${isNew ? "New" : "Edit"}_${kind}`)}</h2>
      {fromRoutine && <p className="text-sm text-gray-600 mt-0 mb-4">{t("todoEditFromRoutine", { name: routine.name })}</p>}
      {!fromRoutine && (
        <p className="text-sm text-gray-600 mt-0 mb-4">
          {t(`todoKindHint_${kind}`)} {t("todoRequiredNote")} <span className="text-red-600" aria-hidden="true">*</span>.
        </p>
      )}
      {image && <ImageCard kind={kind} {...image} />}

      <Card title={t("todoCardWhat")} kind={kind}>
        <TextField id="todo-name" label={t("todoNameLabel")} required={required} hint={t("todoNameHint")} value={values.name} onChange={set("name")} maxLength={120}
          placeholder={placeholder("name")} />
        {/* How long and which level, side by side right under the name. */}
        <div className="grid grid-cols-2 gap-3 [&_label]:whitespace-nowrap">
          <SelectField id="todo-estimate" label={t("todoEstimateLabel")} required={required} value={values.estimate} onChange={set("estimate")}
            empty={empty("estimate", (v) => estimateText(t, v), t("todoChoose"))}
            options={ESTIMATES.map((v) => ({ value: v, label: estimateText(t, v) }))} />
          <SelectField id="todo-level" label={t("todoLevelLabel")} required={required} value={values.level} onChange={set("level")}
            hint={level ? t(`todoLevelHint_${level}`) : undefined}
            empty={empty("level", (v) => levelText(t, v), t("todoChoose"))}
            options={LEVELS.map((v) => ({ value: v, label: levelText(t, v) }))} />
        </div>
        <TextField id="todo-instruction" label={t("todoInstructionLabel")} required={required} hint={t("todoInstructionHint")} multiline
          value={values.instruction} onChange={set("instruction")} maxLength={5000} placeholder={placeholder("instruction")} />
        <Steps steps={values.checklist} onChange={set("checklist")} inheritedCount={inherited?.checklist?.length || 0} />
        <TextField id="todo-doneMeans" label={t("todoDoneMeansLabel")} hint={t("todoDoneMeansHint")} multiline rows={3}
          value={values.doneMeans} onChange={set("doneMeans")} maxLength={2000} placeholder={placeholder("doneMeans")} />
      </Card>

      <Card title={t("todoCardWhere")} kind={kind}>
        {!fromRoutine && (
          <GroupSelect id="todo-group" groups={choices.groups} value={values.groupId} isNew={isNew}
            onChange={(id) => { onChange("contactMemberId", ""); onChange("groupId", id); }} onChoice={setGroupChoice}
            texts={{
              label: t("todoGroupLabel"), mine: t("todoGroupKind_mine"), other: t("todoGroupKind_other"),
              unspecified: t("todoGroupKind_unspecified"), choose: t("todoChooseGroup"), noOwn: t("todoGroupNoOwn"),
              mineHint: t("todoGroupManages"), memberOf: t("todoGroupMemberOf"), governs: t("todoGroupGoverns"),
            }}
            notes={{ other: { text: t(`todoGroupProposes_${kind}`) }, unspecified: { text: t(`todoGroupUnspecified_${kind}`) } }} />
        )}
        {groupId && (
          <p className={`text-xs text-gray-500 mb-4 ${fromRoutine ? "mt-0" : "-mt-3"}`}>
            {areaId ? t("todoShownAt", { area: name(choices.workshops, areaId) }) : t("todoShownAtNone")}
          </p>
        )}
        {/* Whom to ask is one of the group's, so right under it; only those
            who manage the group see its members and may name one. */}
        {manages && (
          <SelectField id="todo-contact" label={t("todoContactLabel")} note={t("todoOptional")} hint={t("todoContactHint")} value={values.contactMemberId}
            onChange={set("contactMemberId")} empty={empty("contactMemberId", (id) => contacts.find((c) => c._id === id)?.name || "")}
            options={contacts.map((c) => ({ value: c._id, label: c.name }))} />
        )}
        <SelectField id="todo-space" label={t("todoSpaceLabel")} note={t("todoSpaceQualifier")}
          hint={t("todoSpaceHint")} value={values.spaceId} onChange={set("spaceId")}
          empty={empty("spaceId", (id) => name(choices.spaces, id))} options={options(choices.spaces)} />
        {kind === "routine" && <ChoicesEditor choices={values.choices || []} spaces={options(choices.spaces)} onChange={set("choices")} />}
      </Card>

      <Card title={t("todoCardHow")} kind={kind}>
        <SelectField id="todo-confirmation" label={t("todoConfirmationLabel")} value={values.confirmation} onChange={set("confirmation")}
          empty={empty("confirmation", (v) => t(`todoConfirmation_${v}`), fromRoutine ? t("todoNoneChosen") : undefined)}
          options={CONFIRMATIONS.map((v) => ({ value: v, label: t(`todoConfirmation_${v}`) }))} />
        <SelectField id="todo-photo" label={t("todoPhotoLabel")} value={values.resultPhoto} onChange={set("resultPhoto")}
          empty={empty("resultPhoto", (v) => t(`todoPhoto_${v}`), fromRoutine ? t("todoNoneChosen") : undefined)}
          options={RESULT_PHOTOS.map((v) => ({ value: v, label: t(`todoPhoto_${v}`) }))} />
        <SelectField id="todo-sharing" label={t("todoSharingLabel")} hint={t("todoSharingHint")} value={values.sharing} onChange={set("sharing")}
          empty={empty("sharing", (v) => t(`todoSharing_${v}`), fromRoutine ? t("todoNoneChosen") : undefined)}
          options={SHARINGS.map((v) => ({ value: v, label: t(`todoSharing_${v}`) }))} />
        <SelectField id="todo-certificate" label={t("todoRequiredCertificateLabel")} value={values.requiredCertificateId}
          onChange={set("requiredCertificateId")} empty={empty("requiredCertificateId", (id) => name(choices.certificates, id))}
          options={options(choices.certificates)} />
        <SelectField id="todo-required-group" label={t("todoRequiredGroupLabel")} value={values.requiredGroupId}
          onChange={set("requiredGroupId")} empty={empty("requiredGroupId", (id) => name(choices.groups, id))}
          options={options(choices.groups)} />
      </Card>

      {isNew && kind === "task" && !manages && (
        <CheckField id="todo-selfAssign" label={t("todoSelfAssignLabel")} checked={values.selfAssign} onChange={set("selfAssign")} />
      )}

      {error && <p className="text-red-600 mb-4">{error}</p>}
      <div className="flex flex-wrap gap-3 mt-2">
        {modes.map((mode, i) => (
          <Button key={mode} type={i === 0 ? "submit" : "button"} variant={i === 0 ? "primary" : "secondary"}
            disabled={saving || missing.save.length > 0 || (PUBLISHING.includes(mode) && missing.publish.length > 0)}
            onClick={i === 0 ? undefined : () => onSubmit(mode)}>
            {saving && i === 0 ? t("saving") : t(MODE_LABELS[mode])}
          </Button>
        ))}
        <Button type="button" variant="secondary" onClick={onCancel}>{t("cancel")}</Button>
      </div>
      {missingNote && <p className="text-sm text-gray-600 mt-2">{missingNote}</p>}
    </form>
  );
};

TodoEditForm.propTypes = {
  kind: PropTypes.oneOf(["task", "routine"]).isRequired,
  isNew: PropTypes.bool,
  values: PropTypes.object.isRequired,
  onChange: PropTypes.func.isRequired,
  // todo.choices: groups (with manages), workshops, spaces, certificates.
  choices: PropTypes.object.isRequired,
  // Whom one may name as whom to ask, for the group.
  contacts: PropTypes.arrayOf(PropTypes.shape({ _id: PropTypes.string, name: PropTypes.string })),
  // On a task of a routine: the routine's values with its group, and its name.
  routine: PropTypes.shape({ fields: PropTypes.object, name: PropTypes.string }),
  // ImageCard's props but kind.
  image: PropTypes.object,
  saving: PropTypes.bool,
  error: PropTypes.string,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

TodoEditForm.defaultProps = {
  isNew: false, contacts: [], routine: null, image: null, saving: false, error: null,
};

export default TodoEditForm;
