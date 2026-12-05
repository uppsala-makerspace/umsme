import { Meteor } from "meteor/meteor";
import { Navigate } from 'react-router-dom';
import React, { useContext } from "react";
import Layout from "/imports/components/Layout/Layout";
import Account from "./Account";
import { MemberInfoContext } from "/imports/context/MemberInfoContext";

export default () => {
  const { memberInfo, refetch } = useContext(MemberInfoContext);

  // Each throws the server's error for the family section to show, after
  // which the member info is fetched again.
  const call = (name) => async (...args) => {
    await Meteor.callAsync(name, ...args);
    await refetch();
  };
  const addMember = call("family.addMember");
  const invite = call("family.invite");
  const inviteExisting = call("family.inviteExisting");
  const updateMember = call("family.updateMember");
  const removeMember = call("family.removeMember");
  const cancelInvite = call("family.cancelInvite");
  const restoreMember = call("family.restoreMember");

  const leaveFamily = async () => {
    try {
      await Meteor.callAsync("leaveFamilyMembership");
      await refetch();
    } catch (err) {
      console.error("Failed to leave family: ", err);
    }
  };

  return (
    <Layout>
      {!Meteor.userId() ? <Navigate to="/login" /> : null}
      {memberInfo?.member && (
        <Account
          {...memberInfo}
          onLeaveFamily={leaveFamily}
          onAddFamilyMember={(fields) => addMember(fields)}
          onInviteFamilyMember={(memberId, email) => invite({ memberId, email })}
          onInviteExisting={(email) => inviteExisting({ email })}
          onUpdateFamilyMember={(memberId, fields) => updateMember({ memberId, ...fields })}
          onRemoveFamilyMember={(memberId) => removeMember({ memberId })}
          onCancelFamilyInvite={(inviteId) => cancelInvite({ inviteId })}
          onRestoreFamilyMember={(memberId) => restoreMember({ memberId })}
        />
      )}
    </Layout>
  );
};
