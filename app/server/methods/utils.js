import { Meteor } from "meteor/meteor";
import { Roles } from "meteor/roles";
import { REVENUE_ROLES, maySeeWorkshopRevenue } from "/imports/common/lib/storeRevenue";
import { Members } from "/imports/common/collections/members";
import { Spaces } from "/imports/common/collections/spaces";
import { Groups } from "/imports/common/collections/groups";
import { GroupMemberships } from "/imports/common/collections/groupMemberships";
import { ExpenseAccounts } from "/imports/common/collections/expenseAccounts";
import { memberStatus } from "/imports/common/lib/utils";
import { REVIEWER_ROLES, approvableAccountIds, assignedAccountIds } from "/imports/common/lib/expenseApproval";
import { memberForUser } from "/imports/common/server/memberForUser";
import { actorFor } from "/imports/common/server/todo";
import { spaceIconUrlFor } from "/imports/common/server/workshopImage";
import { mayEditGroup, mayApproveAsMember } from "/imports/common/lib/groupRules";

/** The groups the member is an active (approved) member of. */
export const myActiveGroupIds = async (member) => {
  if (!member?._id) return [];
  const memberships = await GroupMemberships.find(
    { memberId: member._id, state: "active" },
    { fields: { groupId: 1 } }
  ).fetchAsync();
  return memberships.map((m) => m.groupId);
};

/**
 * Expense accounts the member may spend on: those belonging to any group the
 * member is an active member of (the guideline: a group's members may make
 * expenses on the group's accounts). Admin, board and the treasurer are not restricted —
 * see expenseAccountsFor. Others may still send one in on
 * another account, or none, as agreed beforehand; it is marked outsideAccount.
 */
export const myGroupExpenseAccounts = async (member) => {
  const groupIds = await myActiveGroupIds(member);
  if (!groupIds.length) return [];
  return ExpenseAccounts.find(
    { groupIds: { $in: groupIds } },
    { sort: { name: 1 } }
  ).fetchAsync();
};

/**
 * Whether the user may spend on every account, without a warning and
 * without being marked outsideAccount: the roles that review every expense
 * (admin, board, the treasurer).
 */
export const seesAllExpenseAccounts = async () => {
  const userId = Meteor.userId();
  return !!userId && (await Roles.userIsInRoleAsync(userId, REVIEWER_ROLES));
};

/**
 * The expense accounts that are this member's own to spend on: every account
 * for admin, board and the treasurer, the accounts of their groups for everyone else (who
 * may still pick another, marked outsideAccount).
 */
export const expenseAccountsFor = async (member) => {
  if (await seesAllExpenseAccounts()) {
    return ExpenseAccounts.find({}, { sort: { name: 1 } }).fetchAsync();
  }
  return myGroupExpenseAccounts(member);
};

/** Whether the user holds a role that may review every expense, and set the account of a general one. */
export const hasReviewerRole = async () => {
  const userId = Meteor.userId();
  return !!userId && (await Roles.userIsInRoleAsync(userId, REVIEWER_ROLES));
};

/**
 * The expense accounts whose expenses this member may review, i.e. approve or
 * reject. Distinct from expenseAccountsFor, which is about *spending*: being in
 * an account's owning group grants no review rights; `approverMemberIds`, active
 * membership in one of `approverGroupIds`, or one of the reviewer roles does.
 *
 * @return {Promise<Array<string>>} account ids
 */
export const approvableAccountIdsFor = async (member) => {
  if (!member?._id) return [];
  const accounts = await ExpenseAccounts.find(
    {},
    { fields: { approverMemberIds: 1, approverGroupIds: 1 } }
  ).fetchAsync();
  return approvableAccountIds(
    accounts,
    member._id,
    await hasReviewerRole(),
    await myActiveGroupIds(member)
  );
};

/**
 * The accounts whose expenses this member may review, and among them those
 * that are theirs to (assignedAccountIds): named as an approver, in an
 * approver group, or, for a reviewer role, naming no approvers.
 *
 * @return {Promise<{approvable: Array<string>, assigned: Array<string>}>} account ids
 */
export const reviewAccountIdsFor = async (member) => {
  if (!member?._id) return { approvable: [], assigned: [] };
  const accounts = await ExpenseAccounts.find(
    {},
    { fields: { approverMemberIds: 1, approverGroupIds: 1 } }
  ).fetchAsync();
  const reviewer = await hasReviewerRole();
  const groupIds = await myActiveGroupIds(member);
  return {
    approvable: approvableAccountIds(accounts, member._id, reviewer, groupIds),
    assigned: assignedAccountIds(accounts, member._id, reviewer, groupIds),
    // General expenses (no account) wait for the reviewer roles to set one.
    reviewerRole: reviewer,
  };
};

/** Whether this member may review anyone's expenses at all. */
export const canApproveExpenses = async (member) =>
  (await approvableAccountIdsFor(member)).length > 0;

/**
 * The expense accounts this member may look at: the ones they may spend on
 * plus the ones they may review. Reviewing is the wider of the two for
 * holders of the reviewer roles, who may also spend on every account
 * (seesAllExpenseAccounts).
 *
 * Returns the spendable ids alongside, since the caller needs to tell the two
 * apart and recomputing them would mean running the same queries twice.
 *
 * @return {Promise<{accounts: Array<object>, spendableIds: Set<string>}>}
 */
export const visibleExpenseAccountsFor = async (member) => {
  const spendable = await expenseAccountsFor(member);
  const spendableIds = new Set(spendable.map((a) => a._id));
  const missing = (await approvableAccountIdsFor(member)).filter((id) => !spendableIds.has(id));
  if (!missing.length) return { accounts: spendable, spendableIds };
  const extra = await ExpenseAccounts.find({ _id: { $in: missing } }).fetchAsync();
  const accounts = [...spendable, ...extra].sort((a, b) =>
    (a.name || "").localeCompare(b.name || "", "sv")
  );
  return { accounts, spendableIds };
};

/** Whether this member may open one particular account's overview. */
export const canViewExpenseAccount = async (member, account) => {
  if (!account) return false;
  if (await seesAllExpenseAccounts()) return true;
  const myGroups = await myActiveGroupIds(member);
  if ((account.groupIds || []).some((g) => myGroups.includes(g))) return true;
  return (await approvableAccountIdsFor(member)).includes(account._id);
};

/**
 * Whether the current user may see/use the expenses feature: their account
 * holds the admin, board or treasurer role (always allowed), they are an active member of a group that has at
 * least one expense account, they are an appointed approver — an approver
 * with no group accounts of their own still needs to reach their review list —
 * or they have a paid membership: any member may send in an expense agreed
 * beforehand, on any account or as a general one (outsideAccount).
 */
export const expenseAccessAllowed = async (member) => {
  if (await seesAllExpenseAccounts()) return true;
  if ((await myGroupExpenseAccounts(member)).length > 0) return true;
  if (await canApproveExpenses(member)) return true;
  return hasPaidMembership(member);
};

/**
 * Character mappings for accented characters not in the Swedish alphabet.
 * Swedish å, ä, ö are preserved as they are allowed in Swish messages.
 */
const accentMap = {
  // Lowercase
  'à': 'a', 'á': 'a', 'â': 'a', 'ã': 'a', 'ā': 'a', 'ă': 'a', 'ą': 'a',
  'ç': 'c', 'ć': 'c', 'č': 'c',
  'ď': 'd', 'đ': 'd',
  'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e', 'ē': 'e', 'ė': 'e', 'ę': 'e', 'ě': 'e',
  'ğ': 'g', 'ģ': 'g',
  'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i', 'ī': 'i', 'į': 'i',
  'ķ': 'k',
  'ļ': 'l', 'ł': 'l',
  'ñ': 'n', 'ń': 'n', 'ņ': 'n', 'ň': 'n',
  'ò': 'o', 'ó': 'o', 'ô': 'o', 'õ': 'o', 'ø': 'o', 'ō': 'o', 'ő': 'o',
  'ŕ': 'r', 'ř': 'r',
  'ś': 's', 'ş': 's', 'š': 's',
  'ţ': 't', 'ť': 't',
  'ù': 'u', 'ú': 'u', 'û': 'u', 'ū': 'u', 'ů': 'u', 'ű': 'u', 'ų': 'u',
  'ý': 'y', 'ÿ': 'y',
  'ź': 'z', 'ż': 'z', 'ž': 'z',
  'æ': 'ae', 'œ': 'oe', 'ß': 'ss',
  // Uppercase
  'À': 'A', 'Á': 'A', 'Â': 'A', 'Ã': 'A', 'Ā': 'A', 'Ă': 'A', 'Ą': 'A',
  'Ç': 'C', 'Ć': 'C', 'Č': 'C',
  'Ď': 'D', 'Đ': 'D',
  'È': 'E', 'É': 'E', 'Ê': 'E', 'Ë': 'E', 'Ē': 'E', 'Ė': 'E', 'Ę': 'E', 'Ě': 'E',
  'Ğ': 'G', 'Ģ': 'G',
  'Ì': 'I', 'Í': 'I', 'Î': 'I', 'Ï': 'I', 'Ī': 'I', 'Į': 'I',
  'Ķ': 'K',
  'Ļ': 'L', 'Ł': 'L',
  'Ñ': 'N', 'Ń': 'N', 'Ņ': 'N', 'Ň': 'N',
  'Ò': 'O', 'Ó': 'O', 'Ô': 'O', 'Õ': 'O', 'Ø': 'O', 'Ō': 'O', 'Ő': 'O',
  'Ŕ': 'R', 'Ř': 'R',
  'Ś': 'S', 'Ş': 'S', 'Š': 'S',
  'Ţ': 'T', 'Ť': 'T',
  'Ù': 'U', 'Ú': 'U', 'Û': 'U', 'Ū': 'U', 'Ů': 'U', 'Ű': 'U', 'Ų': 'U',
  'Ý': 'Y', 'Ÿ': 'Y',
  'Ź': 'Z', 'Ż': 'Z', 'Ž': 'Z',
  'Æ': 'AE', 'Œ': 'OE',
};

/**
 * Sanitize a string for use in Swish payment messages.
 *
 * Swish allows: letters a-ö, A-Ö, numbers 0-9, and special characters :;.,?!()"-
 * This function:
 * 1. Replaces accented characters (except Swedish å, ä, ö) with their base forms
 * 2. Removes any remaining disallowed characters
 *
 * @param {string} str - The string to sanitize
 * @returns {string} - The sanitized string safe for Swish messages
 */
export const sanitizeForSwish = (str) => {
  if (!str) return '';

  // Replace known accented characters with their base forms
  let result = '';
  for (const char of str) {
    if (accentMap[char]) {
      result += accentMap[char];
    } else {
      result += char;
    }
  }

  // Remove any characters not allowed by Swish
  // Allowed: a-z, A-Z, å, ä, ö, Å, Ä, Ö, 0-9, space, :;.,?!()"-
  result = result.replace(/[^a-zA-ZåäöÅÄÖ0-9 :;.,?!()"-]/g, '');

  return result.substring(0, 50);
};

/**
 * Gets the lab end date for a member, handling family memberships.
 * @param {object} member - The member object
 * @returns {Promise<Date|null>} The lab end date or null if not found
 */
export const getLabEndForMember = async (member) => {
  if (!member) return null;

  // Get the paying member for family memberships
  const paying = member.infamily
    ? await Members.findOneAsync(member.infamily)
    : member;

  const status = await memberStatus(paying);
  return status.labEnd || null;
};

/**
 * Checks if the member has an active lab membership.
 * @param {object} member - The member object
 * @returns {Promise<boolean>}
 */
export const hasActiveLabMembership = async (member) => {
  const labEnd = await getLabEndForMember(member);
  return labEnd !== null && labEnd > new Date();
};

/**
 * Checks if a member is registered (formally accepted).
 * For family members, checks the paying member's registration status.
 * @param {object} member - The member object
 * @returns {Promise<boolean>}
 */
export const isMemberRegistered = async (member) => {
  if (!member) return false;
  const paying = member.infamily
    ? await Members.findOneAsync(member.infamily)
    : member;
  return !!paying?.registered;
};

/**
 * Whether a member holds a current paid base or lab membership and is not
 * excluded, whether or not the board has accepted them yet. Enough to sign up
 * for events. For family members, memberStatus looks at the paying member's.
 * @param {object} member - The member object
 * @returns {Promise<boolean>}
 */
export const hasPaidMembership = async (member) => {
  if (!member || member.excluded) return false;
  const { type } = await memberStatus(member);
  return !!type && type !== "none";
};

/**
 * Checks if a member is an active makerspace member: not excluded, formally
 * accepted (registered), and holding a current paid base or lab membership.
 * For family members, resolves via the paying member. Used to gate access to
 * other members' data (e.g. group member lists).
 * @param {object} member - The member object
 * @returns {Promise<boolean>}
 */
export const isActiveMember = async (member) =>
  (await isMemberRegistered(member)) && (await hasPaidMembership(member));

/**
 * The join requests waiting for this member's approval, by group id: in the
 * groups they are responsible for, and in those where every active member
 * approves and they are one (mayApproveAsMember). Not the admin and board
 * roles' right to approve everywhere. None unless the member is active, as
 * approving needs that.
 *
 * @return {Promise<Map<string, number>>} group id -> pending requests, only those with any
 */
export const requestsToApprove = async (member) => {
  const counts = new Map();
  if (!member || !(await isActiveMember(member))) return counts;
  const memberships = await GroupMemberships.find(
    { memberId: member._id, state: "active" }, { fields: { groupId: 1 } },
  ).fetchAsync();
  const groups = await Groups.find(
    { $or: [{ responsibleMemberId: member._id }, { _id: { $in: memberships.map((m) => m.groupId) } }] },
    { fields: { joinPolicy: 1, responsibleMemberId: 1 } },
  ).fetchAsync();
  const activeIn = new Set(memberships.map((m) => m.groupId));
  const groupIds = groups
    .filter((g) => mayApproveAsMember({
      joinPolicy: g.joinPolicy,
      isResponsible: g.responsibleMemberId === member._id,
      membershipState: activeIn.has(g._id) ? "active" : null,
    }))
    .map((g) => g._id);
  if (!groupIds.length) return counts;
  const pending = await GroupMemberships.find(
    { groupId: { $in: groupIds }, state: "pending", memberId: { $ne: member._id } }, { fields: { groupId: 1 } },
  ).fetchAsync();
  for (const { groupId } of pending) counts.set(groupId, (counts.get(groupId) || 0) + 1);
  return counts;
};

export const findForUser = async () => {
  let user;
  let email;
  let verified;
  let member;
  const found = Meteor.userId() && await Meteor.userAsync({
    fields: { username: 1, emails: 1, "services.google.email": 1, "services.facebook.email": 1 },
  });
  if (found) {
    const { services, ...account } = found;
    // `user` reaches the client through findInfoForUser, so it must never
    // carry `services` (password hash, login tokens).
    user = account;
    const firstEmail = user.emails?.[0];
    const oauthEmail = services?.google?.email || services?.facebook?.email;
    if (firstEmail) {
      email = firstEmail?.address?.toLowerCase();
      verified = firstEmail.verified;
    } else if (oauthEmail) {
      email = oauthEmail.toLowerCase();
      verified = true;
    }
    // Resolve the member by matching ANY verified email, not just emails[0].
    member = await memberForUser(user);
  }
  return {user, email, verified, member};
};

export const findMemberForUser = async () => {
  const { member } = await findForUser();
  return member;
};

/**
 * Whether the caller has the admin role (not board), which may edit every
 * group, workshop and area of interest in the app.
 */
export const isAdminUser = async () => {
  const userId = Meteor.userId();
  return !!userId && (await Roles.userIsInRoleAsync(userId, "admin"));
};

/**
 * Whether the member is the responsible (gruppansvarig) of a group. Basis for
 * the group-responsible editing methods (a group's responsible may edit its
 * descriptive fields, no admin role required).
 */
export const isGroupResponsible = (member, group) =>
  !!member && !!group && group.responsibleMemberId === member._id;

/**
 * Whether the member may edit a group's descriptive fields: its responsible, or
 * anyone in it when it is a steering group, and the admin role. See mayEditGroup for the rule; this
 * only supplies it with the caller's membership.
 */
export const canEditGroup = async (member, group) => {
  if (!group) return false;
  if (await isAdminUser()) return true;
  if (!member) return false;
  if (isGroupResponsible(member, group)) return true;
  if (group.type !== 'steering') return false; // no lookup for the common case
  const membership = await GroupMemberships.findOneAsync({
    groupId: group._id,
    memberId: member._id,
  });
  return mayEditGroup({
    isResponsible: false,
    groupType: group.type,
    membershipState: membership?.state || null,
  });
};

/**
 * Whether the member may edit a workshop: decided by its own group, which a
 * steering group links to via groupId, and by the admin role whatever its group.
 * Responsibility subgroups' responsibles do not edit the workshop.
 */
export const canEditWorkshop = async (member, workshop) => {
  if (!workshop) return false;
  if (await isAdminUser()) return true;
  if (!member || !workshop.groupId) return false;
  const group = await Groups.findOneAsync(workshop.groupId);
  return canEditGroup(member, group);
};

/**
 * Whether the member may see the web shop sales of a workshop's items: the
 * members of its steering group, and admin, board and treasurer. See
 * maySeeWorkshopRevenue for the rule.
 */
export const canSeeWorkshopRevenue = async (member, workshop) => {
  const userId = Meteor.userId();
  const hasRole = !!userId && (await Roles.userIsInRoleAsync(userId, REVENUE_ROLES));
  const group = workshop?.groupId ? await Groups.findOneAsync(workshop.groupId) : null;
  const membership = member && group
    ? await GroupMemberships.findOneAsync({ groupId: group._id, memberId: member._id })
    : null;
  return maySeeWorkshopRevenue({
    groupType: group?.type || null,
    membershipState: membership?.state || null,
    isResponsible: isGroupResponsible(member, group),
    hasRole,
  });
};

/**
 * Apply a whitelisted update: $set non-empty values, $unset empty ones (so
 * optional fields can be cleared), skipping undefined values entirely. Keys
 * may be dotted (e.g. "description.sv"). The caller decides the whitelist —
 * never pass a client-supplied object straight through.
 */
export const applyWhitelistedUpdate = async (collection, id, fields) => {
  const $set = {};
  const $unset = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    if (value === null || value === "") $unset[key] = "";
    else $set[key] = value;
  }
  const modifier = {};
  if (Object.keys($set).length) modifier.$set = $set;
  if (Object.keys($unset).length) modifier.$unset = $unset;
  if (Object.keys(modifier).length) await collection.updateAsync(id, modifier);
};

/**
 * Mini-map data for an entity (workshop or group) linked to spaces via
 * primarySpaceId/secondarySpaceIds: every linked space with its map key,
 * floor and icon, primary first, in the stored secondary order. The mini map
 * starts on the primary space's floor (`floor`) and can switch floors. The
 * client assigns each space its color, shared between the icon card and the
 * map fill. Null when the entity has no primary space.
 */
export const spacesMapView = async (entity) => {
  if (!entity.primarySpaceId) return null;
  const primary = await Spaces.findOneAsync(entity.primarySpaceId);
  if (!primary) return null;
  const secondaryDocs = await Spaces.find({
    _id: { $in: entity.secondarySpaceIds || [] },
  }).fetchAsync();
  const byId = new Map(secondaryDocs.map((s) => [s._id, s]));
  const secondaries = (entity.secondarySpaceIds || [])
    .map((id) => byId.get(id))
    .filter(Boolean);
  return {
    floor: primary.floor,
    primarySpaceId: primary.spaceId,
    spaces: [primary, ...secondaries].map((s) => ({
      spaceId: s.spaceId,
      floor: s.floor,
      iconUrl: spaceIconUrlFor(s),
    })),
  };
};

/**
 * Who acts on Att göra for the logged-in user, as `member`: board and admin
 * are adminish, and they and active members may take and do.
 */
export const todoActorFor = async (member) => {
  const userId = Meteor.userId();
  const isAdminish = await Roles.userIsInRoleAsync(userId, ["admin", "board"]);
  const active = isAdminish || (await isActiveMember(member));
  return actorFor({ member, userId, isAdminish, active });
};
