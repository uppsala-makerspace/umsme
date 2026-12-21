import { Meteor } from "meteor/meteor";
import { Members } from "/imports/common/collections/members";
import { Memberships } from "/imports/common/collections/memberships";
import { LiabilityDocuments } from "/imports/common/collections/liabilityDocuments";
import { Groups } from "/imports/common/collections/groups";
import { Activities } from "/imports/common/collections/activities";
import { GroupMemberships } from "/imports/common/collections/groupMemberships";
import { memberStatus } from '/imports/common/lib/utils';
import { findMemberForUser, findForUser, expenseAccessAllowed, reviewAccountIdsFor, requestsToApprove, todoActorFor } from "/server/methods/utils";
import { Expenses } from "/imports/common/collections/expenses";
import Invites from "/imports/common/collections/Invites";
import { invitationFor, formerFamilyMembers as formerFamilyMembersOf } from "/imports/common/server/members/family";
import { Accounts } from "meteor/accounts-base";
import { touchLastSeen } from "/imports/common/server/users/lastSeen";
import { Events } from "/imports/common/collections/events";
import { EventRegistrations } from "/imports/common/collections/eventRegistrations";
import { badgeCount } from "/imports/common/server/todo";

Meteor.methods({
  findMemberForUser: findMemberForUser,

  findMembershipsForUser: async () => {
    const member = await findMemberForUser();
    return Memberships.find({ mid: member._id }).fetchAsync();
  },

  /**
   * Method to get a hold of the current member, it's memberships, current status, familyMembers (if you are part of a family) and the paying family member.
   * For a member that payed for a family membership there are familyMembers (those that accepted) and familyInvites
   * (those that have been invited but have not yet created an account and accepted).
   * There may also be an invite to a family before he/she has accepted.
   *
   * @return {Promise<{
   *     member,
   *     memberships,
   *     status: ({memberEnd, memberStart, labEnd, labStart, family: boolean}|{}),
   *     familyMembers,
   *     familyInvites,
   *     invite,
   *     paying,
   *     liabilityDate,
   *     liabilityOutdated
   *   }>}
   */
  async findInfoForUser() {
    // The client calls this every five minutes while the app is open, so it
    // also keeps lastSeenAt current for an app left open for days. Skipped
    // while an admin views the app as this user. Never fails the call.
    try {
      await touchLastSeen(this.userId, {
        hashedToken: this.connection ? Accounts._getLoginToken(this.connection.id) : undefined,
      });
    } catch (err) {
      console.error("[lastSeen] findInfoForUser update failed:", err);
    }

    const info = await findForUser();

    if (!info.member) {
      // A login with no member yet may have been added to a family by name:
      // its invitation, to say yes to (becoming that member) or no.
      const invite = info.user ? await invitationFor(await Meteor.userAsync(), null) : null;
      return { ...info, invite };
    }

    const member = info.member;
    let paying;
    let memberships;
    if (member.infamily) {
      // If you are in a family, find the paying member
      paying = await Members.findOneAsync(member.infamily);
    } else {
      // If you are not in a family or you are in a family and are the paying member
      paying = member;
      memberships = await Memberships.find({
        mid: member._id,
      }).fetchAsync();
      memberships.sort((m1, m2) => (m1.memberend > m2.memberend ? -1 : 1));
    }

    const status = await memberStatus(paying);

    let familyMembers;
    let familyInvites;
    let formerFamilyMembers;
    if (member.family) {
      // The family's members, each with the invitation for it if one waits
      // (`invitedEmail`), and the invitations to someone with a member of their own.
      const invites = await Invites.find({ infamily: paying._id }).fetchAsync();
      const invitedFor = new Map(invites.filter((i) => i.memberId).map((i) => [i.memberId, i.email]));
      familyMembers = (await Members.find(
        { infamily: paying._id },
        { fields: { name: 1, email: 1, birthyear: 1 }, sort: { name: 1 } },
      ).fetchAsync()).map((m) => ({ ...m, invitedEmail: invitedFor.get(m._id) || null }));
      familyInvites = invites.filter((i) => !i.memberId).map((i) => ({ _id: i._id, email: i.email }));
      // Those added by name and taken out again, kept for their history: to find, and put back.
      if (!member.infamily) formerFamilyMembers = await formerFamilyMembersOf(paying._id);
    }
    const invite = await invitationFor(await Meteor.userAsync(), member);
    const liabilityDate = member.liabilityDate ?? null;

    // Check if member's liability approval is outdated
    let liabilityOutdated = false;
    if (liabilityDate) {
      const latestLiability = await LiabilityDocuments.findOneAsync({}, { sort: { date: -1 } });
      if (latestLiability && latestLiability.date.getTime() !== liabilityDate.getTime()) {
        liabilityOutdated = true;
      }
    }

    const swishAllowList = Meteor.settings?.private?.swish?.allowList;
    const swishAllowed = !swishAllowList?.length || swishAllowList.includes(member.email);

    // Expenses are for members with a paid membership, group accounts or
    // approvals, and admin/board (expenseAccessAllowed).
    const expensesAllowed = await expenseAccessAllowed(member);

    // Group counters for the home screen's Groups card. Rides along in this
    // response (cached by MemberInfoContext) instead of a method of its own.
    const groupCounts = {
      total: await Groups.find({}).countAsync(),
      mine: await GroupMemberships.find({
        memberId: member._id,
        state: "active",
      }).countAsync(),
      // Join requests waiting for this member's approval, for the red count.
      toApprove: [...(await requestsToApprove(member)).values()].reduce((a, b) => a + b, 0),
    };

    // And the number of activities, for the Activities card.
    const activityCount = await Activities.find({}).countAsync();

    // The expenses waiting for this member's review, as in expenses.getToApprove:
    // submitted, on an account that is theirs to review (assignedAccountIds,
    // not every one a reviewer role lets them review), or, for a reviewer
    // role, general ones without an account; not their own. For the Expenses card.
    const { assigned, reviewerRole } = expensesAllowed ? await reviewAccountIdsFor(member) : { assigned: [], reviewerRole: false };
    const waitingAccounts = [
      ...(assigned.length ? [{ expenseAccountId: { $in: assigned } }] : []),
      ...(reviewerRole ? [{ expenseAccountId: { $exists: false } }] : []),
    ];
    const expensesToApprove = waitingAccounts.length
      ? await Expenses.find({ status: "submitted", memberId: { $ne: member._id }, $or: waitingAccounts }).countAsync()
      : 0;

    // The events to come the member has a seat at (registered or checked in;
    // not queued), not called off. For the red count on the calendar's tab.
    const seatEventIds = (await EventRegistrations.find(
      { memberId: member._id, state: { $in: ["approved", "checkedIn"] } },
      { fields: { eventId: 1 } },
    ).fetchAsync()).map((r) => r.eventId);
    const upcomingRegistrations = seatEventIds.length
      ? await Events.find({ _id: { $in: seatEventIds }, end: { $gte: new Date() }, status: { $ne: "cancelled" } }).countAsync()
      : 0;

    // What waits for the member in Att göra: their tasks in progress, and
    // what they may confirm or approve. For the red count on its tab.
    const todoBadge = await badgeCount(await todoActorFor(member));

    return Object.assign(info, {memberships, status, familyMembers, familyInvites, formerFamilyMembers, invite, paying, liabilityDate, liabilityOutdated, swishAllowed, expensesAllowed, groupCounts, activityCount, expensesToApprove, upcomingRegistrations, todoBadge});
  },
});
