import React, { useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import Button from "../../../components/Button";
import GroupSelect from "../../../components/GroupSelect";
import SharedFields from "../components/SharedFields";
import ImageCard from "../components/ImageCard";
import RegistrationFields from "../components/RegistrationFields";
import VisibilityFields from "../components/VisibilityFields";
import { SelectField, Card } from "../components/fields";

/**
 * Add or change an activity: its owning group and the shared fields. The
 * group in three (GroupSelect): my groups (those one may create activities
 * for), the others and the association (none, board and admin only). Among
 * the others, or the association for one who may not, a warning says so and
 * Save waits for another choice, so that a group chosen elsewhere (from an
 * area in the list) is not taken for one's own. Removal only for one
 * without events.
 */
const ActivityEditForm = ({ isNew, values, onChange, choices, saving, error, hasEvents, onSave, onCancel, onDelete, image }) => {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const [groupChoice, setGroupChoice] = useState(null);
  const editable = new Set(choices.groups.filter((g) => g.edit).map((g) => g._id));
  const groups = (choices.allGroups || choices.groups).map((g) => ({ _id: g._id, name: g.name, manages: editable.has(g._id) }));
  // Not saved so: another's group, the association for one not board or
  // admin, or one's own without a group chosen.
  const blocked = groupChoice === "other" || (groupChoice === "unspecified" && !choices.adminish)
    || (groupChoice === "mine" && !values.groupId);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(); }}>
      <h2 className="text-2xl m-0 mb-4">{t(isNew ? "activityNew" : "activityEdit")}</h2>
      {error && <p className="text-red-600 mb-4">{error}</p>}
      {image && <ImageCard kind="activity" {...image} />}
      <Card title={t("formCardOwner")} kind="activity">
        <GroupSelect id="activity-groupId" groups={groups} value={values.groupId} isNew={isNew}
          onChange={(v) => onChange("groupId", v)} onChoice={setGroupChoice}
          texts={{
            label: t("activityFieldGroup"), mine: t("todoGroupKind_mine"), other: t("todoGroupKind_other"),
            unspecified: t("activityAssociation"), choose: t("todoChooseGroup"), noOwn: t("activityGroupNoOwn"),
          }}
          notes={{
            other: { text: t(isNew ? "activityGroupOtherNew" : "activityGroupOther"), warn: true },
            unspecified: choices.adminish ? null : { text: t("activityGroupAssociation"), warn: true },
          }} />
        <SelectField id="activity-eventBookers" label={t("activityFieldEventBookers")} value={values.eventBookers}
          onChange={(v) => onChange("eventBookers", v)}
          options={[
            { value: "groupMembers", label: t("activityEventBookersGroupMembers") },
            { value: "activityEditors", label: t("activityEventBookersActivityEditors") },
          ]} />
      </Card>
      <SharedFields values={values} onChange={onChange} choices={choices}
        afterDescription={<VisibilityFields values={values} onChange={onChange} />} />
      <RegistrationFields values={values} onChange={onChange} choices={choices} />
      <div className="flex gap-3 mt-2">
        <Button type="submit" disabled={saving || blocked}>{saving ? t("saving") : t("save")}</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>{t("cancel")}</Button>
      </div>
      {!isNew && onDelete && (
        <div className="mt-8 border-t border-gray-200 pt-4">
          {hasEvents ? (
            <p className="text-sm text-gray-500">{t("activityHasEvents")}</p>
          ) : confirming ? (
            <div>
              <p className="mb-2">{t("activityDeleteConfirm")}</p>
              <div className="flex gap-3">
                <Button type="button" variant="danger" onClick={onDelete}>{t("activityDeleteButton")}</Button>
                <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>{t("cancel")}</Button>
              </div>
            </div>
          ) : (
            <Button type="button" variant="secondary" onClick={() => setConfirming(true)}>{t("activityDelete")}</Button>
          )}
        </div>
      )}
    </form>
  );
};

ActivityEditForm.propTypes = {
  // ImageCard's props: imageUrl, inherited, busy, error, onSelect, onRemove.
  image: PropTypes.object,
  isNew: PropTypes.bool,
  values: PropTypes.object.isRequired,
  onChange: PropTypes.func.isRequired,
  choices: PropTypes.object.isRequired,
  saving: PropTypes.bool,
  error: PropTypes.string,
  hasEvents: PropTypes.bool,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  onDelete: PropTypes.func,
};

export default ActivityEditForm;
