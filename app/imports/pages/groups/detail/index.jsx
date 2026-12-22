import { Meteor } from "meteor/meteor";
import React, { useState, useEffect, useCallback, useContext } from "react";
import { Navigate, useParams } from "react-router-dom";
import { useSignedIn } from "../../activities/components/useSignedIn";
import Layout from "/imports/components/Layout/Layout";
import { AppDataContext } from "/imports/context/AppDataContext";
import { MemberInfoContext } from "/imports/context/MemberInfoContext";
import TodoSection from "../../todo/section";
import GroupDetail from "./GroupDetail.jsx";

export default () => {
  const { groupId } = useParams();
  const { user, userId, loggingIn } = useSignedIn();
  const { slackChannels } = useContext(AppDataContext);
  const { refetch: refetchMemberInfo } = useContext(MemberInfoContext);
  const slackTeam = Meteor.settings?.public?.slack?.team;
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const result = await Meteor.callAsync("groups.getDetails", groupId);
      setData(result);
      setError(null);
    } catch (err) {
      console.error("Error fetching group details:", err);
      setError(err.reason || err.message);
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    if (!user) return;
    fetchData();
  }, [user?._id, fetchData]);

  const runAction = async (method, ...args) => {
    try {
      setActionError(null);
      await Meteor.callAsync(method, ...args);
      await fetchData();
      // The home page's counts on the Groups card: one's groups, and the requests to approve.
      await refetchMemberInfo?.();
    } catch (err) {
      console.error(`Error in ${method}:`, err);
      setActionError(err.reason || err.message);
    }
  };

  // Not while the sign-in is being resumed: a link opened directly has no user yet.
  if (!userId && !loggingIn) {
    return <Navigate to="/login" />;
  }

  return (
    <Layout>
      <GroupDetail
        loading={loading}
        error={error}
        actionError={actionError}
        data={data}
        slackTeam={slackTeam}
        slackChannelIds={slackChannels}
        onJoin={() => runAction("groups.join", groupId)}
        onLeave={() => runAction("groups.leave", groupId)}
        onApprove={(memberId) => runAction("groups.approve", groupId, memberId)}
        onReject={(memberId) => runAction("groups.reject", groupId, memberId)}
        onLookupMember={(memberNumber) =>
          Meteor.callAsync("groups.lookupMemberNumber", groupId, memberNumber)
        }
        onRemoveMember={(memberId) => runAction("groups.removeMember", groupId, memberId)}
        todo={data?.group && <TodoSection groupId={groupId} />}
        onAddMember={async (memberNumber) => {
          await Meteor.callAsync("groups.addMemberByNumber", groupId, memberNumber);
          await fetchData();
        }}
      />
    </Layout>
  );
};
