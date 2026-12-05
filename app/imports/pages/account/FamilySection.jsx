import React, { useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import { PencilSquareIcon, TrashIcon } from "@heroicons/react/24/outline";
import Button from "../../components/Button";
import Input from "../../components/Input";
import { FAMILY_MAX_DEPENDENTS } from "/imports/common/lib/familyRules";

const rowButton = "bg-transparent border-none p-0 cursor-pointer text-gray-600 hover:text-gray-800";

/**
 * The family as its payer keeps it: the members, each added by name at once,
 * with their email, or the invitation waiting for one, or none; and the
 * invitations to someone with a member of their own.
 * - Adding asks for a name, a year of birth and, if one likes, an email, which
 *   becomes an invitation: the member is joined to it only when its owner
 *   says yes (common/server/members/family.js).
 * - A member without an email may be invited later, and their name and year
 *   corrected; any member may be taken out of the family, confirmed in place:
 *   one without an email, who has never logged in, is removed altogether,
 *   unless something refers to them: then they are listed as former family
 *   members (`formerFamilyMembers`, from where they came: addedBy), to put back.
 * Each callback returns a promise and throws the server's error, shown here.
 */
const FamilySection = ({
  familyMembers = [], familyInvites = [], formerFamilyMembers = [], onAdd, onInvite, onInviteExisting, onUpdate, onRemove, onCancelInvite, onRestore,
}) => {
  const { t } = useTranslation();
  // What is open: { add } | { existing } | { invite: id } | { edit: id } | { remove: id }.
  const [open, setOpen] = useState(null);
  const [fields, setFields] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const count = familyMembers.length + familyInvites.length;
  const full = count >= FAMILY_MAX_DEPENDENTS;

  const start = (what, values = {}) => { setOpen(what); setFields(values); setError(null); };
  const close = () => { setOpen(null); setFields({}); setError(null); };
  const set = (key) => (e) => {
    const { value } = e.target;
    setFields((f) => ({ ...f, [key]: value }));
  };
  const run = async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      close();
    } catch (err) {
      setError(err.reason || err.message);
    } finally {
      setBusy(false);
    }
  };
  const actions = (label, onSubmit, disabled = false) => (
    <div className="flex gap-2">
      <Button type="button" variant="secondary" className="flex-1" disabled={busy} onClick={close}>{t("cancel")}</Button>
      <Button type="button" className="flex-1" disabled={busy || disabled} onClick={onSubmit}>{label}</Button>
    </div>
  );
  const errorLine = error && <p role="alert" className="m-0 text-sm text-red-600">{error}</p>;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="flex justify-between border-b-2 border-gray-600">
          <span className="text-gray-600">{t("FamilyMembers")}</span>
          <span className="text-gray-600 text-sm">[{count}/{FAMILY_MAX_DEPENDENTS}]</span>
        </div>
        <ul className="list-none p-0 m-0">
          {familyMembers.map((fm) => (
            <li key={fm._id} className="py-2 border-b border-gray-100">
              <div className="flex justify-between items-start gap-2">
                <div className="flex flex-col min-w-0">
                  <span className="font-bold">{fm.name}{fm.birthyear ? <span className="font-normal text-gray-600">{`, ${t("familyBorn", { year: fm.birthyear })}`}</span> : null}</span>
                  <span className="text-sm text-gray-600">
                    {fm.email || (fm.invitedEmail ? t("familyInvited", { email: fm.invitedEmail }) : t("familyNoEmail"))}
                  </span>
                </div>
                <span className="flex gap-3 flex-shrink-0">
                  {!fm.email && (
                    <button type="button" className={rowButton} aria-label={t("familyEdit", { name: fm.name })}
                      onClick={() => start({ edit: fm._id }, { name: fm.name, birthyear: fm.birthyear ? String(fm.birthyear) : "" })}>
                      <PencilSquareIcon className="w-5 h-5" />
                    </button>
                  )}
                  <button type="button" className={rowButton} aria-label={t("familyRemove", { name: fm.name })}
                    onClick={() => start({ remove: fm._id })}>
                    <TrashIcon className="w-5 h-5" />
                  </button>
                </span>
              </div>
              {!fm.email && !fm.invitedEmail && open?.invite !== fm._id && (
                <button type="button" className="mt-1 bg-transparent border-none p-0 text-sm font-semibold text-brand-green cursor-pointer"
                  onClick={() => start({ invite: fm._id })}>
                  {t("familyInvite")}
                </button>
              )}
              {open?.invite === fm._id && (
                <div className="flex flex-col gap-2 mt-2">
                  <Input id={`invite-${fm._id}`} type="email" label={t("email")} className="mb-0" autoFocus
                    value={fields.email || ""} onChange={set("email")} hint={t("familyInviteHint")} />
                  {errorLine}
                  {actions(t("SendInvite"), () => run(() => onInvite(fm._id, fields.email || "")), !fields.email)}
                </div>
              )}
              {open?.edit === fm._id && (
                <div className="flex flex-col gap-2 mt-2">
                  <Input id={`name-${fm._id}`} label={t("familyName")} className="mb-0" value={fields.name || ""} onChange={set("name")} />
                  <Input id={`year-${fm._id}`} label={t("familyBirthyear")} inputMode="numeric" className="mb-0"
                    value={fields.birthyear || ""} onChange={set("birthyear")} />
                  {errorLine}
                  {actions(t("save"), () => run(() => onUpdate(fm._id, { name: fields.name || "", birthyear: fields.birthyear || null })), !fields.name?.trim())}
                </div>
              )}
              {open?.remove === fm._id && (
                <div role="group" aria-label={t("familyRemove", { name: fm.name })}
                  className="flex flex-col gap-2 mt-2 p-3 rounded-lg bg-yellow-50 border border-yellow-300 text-yellow-900">
                  <p className="m-0 text-sm">{t(fm.email ? "familyRemoveConfirm" : "familyRemoveConfirmNoLogin", { name: fm.name })}</p>
                  {errorLine}
                  <div className="flex gap-2">
                    <Button type="button" variant="danger" className="flex-1" disabled={busy} onClick={() => run(() => onRemove(fm._id))}>{t("familyRemoveYes")}</Button>
                    <Button type="button" variant="secondary" className="flex-1" disabled={busy} onClick={close}>{t("cancel")}</Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      {familyInvites.length > 0 && (
        <div>
          <div className="flex justify-between border-b-2 border-gray-600">
            <span className="text-gray-600">{t("Invites")}</span>
          </div>
          <ul className="list-none p-0 m-0">
            {familyInvites.map((invite) => (
              <li key={invite._id} className="flex justify-between py-1 items-center">
                <span className="text-sm">{invite.email}</span>
                <button type="button" className={rowButton} aria-label={t("familyCancelInvite", { email: invite.email })}
                  onClick={() => onCancelInvite(invite._id)}>
                  <TrashIcon className="w-5 h-5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Added by name and taken out again, kept for their history (a group,
          a registration…): to put back. */}
      {formerFamilyMembers.length > 0 && (
        <div>
          <div className="flex justify-between border-b-2 border-gray-600">
            <span className="text-gray-600">{t("familyFormer")}</span>
          </div>
          <ul className="list-none p-0 m-0">
            {formerFamilyMembers.map((fm) => (
              <li key={fm._id} className="flex justify-between py-1 items-center gap-2">
                <span className="text-sm">{fm.name}{fm.birthyear ? `, ${t("familyBorn", { year: fm.birthyear })}` : ""}</span>
                {!full && (
                  <button type="button" disabled={busy}
                    className="bg-transparent border-none p-0 text-sm font-semibold text-brand-green cursor-pointer"
                    onClick={() => run(() => onRestore(fm._id))}>
                    {t("familyRestore")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {open?.add && (
        <div className="flex flex-col gap-2 p-3 border rounded border-gray-400">
          <Input id="family_member_name" label={t("familyName")} className="mb-0" autoFocus value={fields.name || ""} onChange={set("name")} />
          <Input id="family_member_birthyear" label={t("familyBirthyear")} inputMode="numeric" className="mb-0"
            value={fields.birthyear || ""} onChange={set("birthyear")} />
          <Input id="family_member_email" type="email" label={t("familyEmailOptional")} className="mb-0"
            value={fields.email || ""} onChange={set("email")} hint={t("familyInviteHint")} />
          {errorLine}
          {actions(t("familyAdd"), () => run(() => onAdd({ name: fields.name || "", birthyear: fields.birthyear || null, email: fields.email || null })), !fields.name?.trim())}
        </div>
      )}
      {open?.existing && (
        <div className="flex flex-col gap-2 p-3 border rounded border-gray-400">
          <Input id="family_existing_email" type="email" label={t("email")} className="mb-0" autoFocus
            value={fields.email || ""} onChange={set("email")} hint={t("familyExistingHint")} />
          {errorLine}
          {actions(t("SendInvite"), () => run(() => onInviteExisting(fields.email || "")), !fields.email)}
        </div>
      )}
      {!open?.add && !open?.existing && !full && (
        <div className="flex flex-col gap-2">
          <Button variant="secondary" onClick={() => start({ add: true })}>{t("AddFamilyMember")}</Button>
          <button type="button" className="bg-transparent border-none p-0 text-sm font-semibold text-brand-green cursor-pointer"
            onClick={() => start({ existing: true })}>
            {t("familyInviteExisting")}
          </button>
        </div>
      )}
    </div>
  );
};

FamilySection.propTypes = {
  familyMembers: PropTypes.arrayOf(PropTypes.shape({
    _id: PropTypes.string, name: PropTypes.string, birthyear: PropTypes.number, email: PropTypes.string, invitedEmail: PropTypes.string,
  })),
  familyInvites: PropTypes.arrayOf(PropTypes.shape({ _id: PropTypes.string, email: PropTypes.string })),
  onAdd: PropTypes.func.isRequired,
  onInvite: PropTypes.func.isRequired,
  onInviteExisting: PropTypes.func.isRequired,
  onUpdate: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
  onCancelInvite: PropTypes.func.isRequired,
  formerFamilyMembers: PropTypes.arrayOf(PropTypes.shape({ _id: PropTypes.string, name: PropTypes.string, birthyear: PropTypes.number })),
  onRestore: PropTypes.func,
};

export default FamilySection;
