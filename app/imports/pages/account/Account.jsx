import PropTypes from 'prop-types';
import { default as React } from "react";
import { useTranslation } from "react-i18next";
import { Link } from 'react-router-dom';

import Memberships from "./Memberships";
import MembershipStatus from "/imports/components/MembershipStatus";
import { daysBetween } from "/imports/common/lib/dateUtils";
import Button from "../../components/Button";
import FamilySection from "./FamilySection";
import MainContent from "../../components/MainContent";

const Account = ({
  member, memberships, familyMembers, familyInvites = [], formerFamilyMembers = [], status, paying, onLeaveFamily,
  onRestoreFamilyMember, onAddFamilyMember, onInviteFamilyMember, onInviteExisting, onUpdateFamilyMember, onRemoveFamilyMember, onCancelFamilyInvite,
}) => {
  const { t } = useTranslation();

  const payingFamilyMember = member.family && !member.infamily;
  const memberDaysRemaining = status.memberEnd ? daysBetween(new Date(), status.memberEnd) : null;

  return (
    <MainContent>
    <div className='flex flex-col min-h-full h-svh flex-1 gap-5'>
      <div className='flex flex-col flex-1 gap-5'>
        <span className="font-bold text-center text-xl"> {member.name}</span>
        {!paying?.registered && (
          <p className="flex flex-col items-center text-center text-sm text-gray-600">{t("notRegisteredText")}</p>
        )}
        <MembershipStatus member={member} status={status} />
      </div>
      {member.infamily ? (
        <p className="text-center text-gray-600">
          {t("familyRenewalWarning")}
        </p>
      ) : (
        <Link to="/membership" className="w-full block no-underline text-center">
          <Button variant={memberDaysRemaining >= 14 ? "secondary" : "primary"} fullWidth>
            {t(memberDaysRemaining < 14 ? "renewMembership" : "extendMembership")}
          </Button>
        </Link>
      )}
      {/* What used to be the menu's own: the profile, purchases and the liability agreement. */}
      <div className="flex flex-col gap-2">
        {[["/profile", "myProfile"], ["/account/emails", "emailsLink"], ["/purchases", "storeMyPurchases"], ["/liability", "liability"]].map(([to, label]) => (
          <Link key={to} to={to} className="w-full block no-underline text-center">
            <Button variant="secondary" fullWidth>{t(label)}</Button>
          </Link>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        {member.infamily && paying && (
          <div className="flex flex-col gap-1">
            <div className='flex justify-between border-b-2 border-gray-600'>
              <span className='text-gray-600'>{t("FamilyMembership")}</span>
            </div>
            <p>{t("familyPayerText")}</p>
            <div className='flex flex-col'>
              <span className="font-bold">{paying.name}</span>
              <span className='text-sm'>{paying.email}</span>
            </div>
            <Button variant="secondary" fullWidth onClick={onLeaveFamily} className="mt-3">{t("leaveFamily")}</Button>
          </div>
        )}

        {payingFamilyMember && (
          <FamilySection
            familyMembers={familyMembers || []} familyInvites={familyInvites || []} formerFamilyMembers={formerFamilyMembers || []}
            onRestore={onRestoreFamilyMember}
            onAdd={onAddFamilyMember} onInvite={onInviteFamilyMember} onInviteExisting={onInviteExisting}
            onUpdate={onUpdateFamilyMember} onRemove={onRemoveFamilyMember} onCancelInvite={onCancelFamilyInvite}
          />
        )}

        {!member.infamily && memberships && (
          <Memberships memberships={memberships} />
        )}
      </div>
    </div>
    </MainContent>
  );
};

Account.propTypes = {
  /** The member object for the current user */
  member: PropTypes.object,
  /** The memberships of the current member, only if it is a paying member */
  memberships: PropTypes.array,
  /** The family members of a paying member on the family plan */
  familyMembers: PropTypes.array,
  /** Pending invites for family members */
  familyInvites: PropTypes.array,
  /** The status containing start and enddates for regular and lab membership, current family status and type of membership */
  status: PropTypes.object,
  /** The paying member (either self or family payer) */
  paying: PropTypes.object,
  /** Add a family member by name ({ name, birthyear, email }); the email becomes an invitation */
  onAddFamilyMember: PropTypes.func,
  /** Invite a family member without an email (memberId, email) */
  onInviteFamilyMember: PropTypes.func,
  /** Invite someone with a member of their own (email) */
  onInviteExisting: PropTypes.func,
  /** Correct a family member's name and year of birth (memberId, { name, birthyear }) */
  onUpdateFamilyMember: PropTypes.func,
  /** Take a member out of the family (memberId) */
  onRemoveFamilyMember: PropTypes.func,
  /** Members added by name and taken out again, kept for their history */
  formerFamilyMembers: PropTypes.array,
  /** Put a former family member back (memberId) */
  onRestoreFamilyMember: PropTypes.func,
  /** Withdraw an invitation (inviteId) */
  onCancelFamilyInvite: PropTypes.func,
  /** Callback to leave a family membership */
  onLeaveFamily: PropTypes.func,
};

export default Account;
