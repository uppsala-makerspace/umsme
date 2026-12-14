/**
 * The e2e scenario: the personas and the fixtures the e2e tests rely on,
 * nothing more. See plan/test-strategy.md.
 *
 * Every persona gets a known login token (e2eLoginToken), so that tests can
 * start logged in.
 *
 * The storage fixtures are positional: tests look for units by name, 1001 to
 * 1006, and each storage lifecycle owns its own units.
 */
import { Meteor } from 'meteor/meteor';
import { Accounts } from 'meteor/accounts-base';
import { StorageUnits, StorageRequests, StorageOffers } from '/imports/common/collections/storage';
import { daysFromNow } from '../dates';
import { zonedDayAt } from '/imports/common/lib/days';
import { makeStorageWalls, makeStorageUnit } from '../storage';
import { makeLiabilityDocument, makeMessageTemplate } from '../documents';
import { makeStoreItem, makePurchase, makeInitiatedPayment } from '../shop';
import { Semesters } from '/imports/common/collections/semesters';
import { CourseEnrolments } from '/imports/common/collections/courseEnrolments';
import { makeCategory } from '../categories';
import { makeActivity, makeEvent, makeRegistration } from '../activities';
import { makeFakeLock } from '../lock';
import { makeFakeBank } from '../bank';
import { makeMember, pay, joinFamily } from '../members';
import Invites from '/imports/common/collections/Invites';
import { Payments } from '/imports/common/collections/payments';
import { Members } from '/imports/common/collections/members';
import { uploadImage } from '/imports/common/server/googleDrive';
import { Workshops } from '/imports/common/collections/workshops';
import { Spaces } from '/imports/common/collections/spaces';
import { Groups } from '/imports/common/collections/groups';
import { GroupMemberships } from '/imports/common/collections/groupMemberships';
import { Certificates } from '/imports/common/collections/certificates';
import { Attestations } from '/imports/common/collections/attestations';
import { Announcements } from '/imports/common/collections/announcements';
import { Mails } from '/imports/common/collections/mails';
import { DoorUnlocks } from '/imports/common/collections/doorunlocks';
import { Messages } from '/imports/common/collections/messages';
import { Expenses } from '/imports/common/collections/expenses';
import { ExpenseAccounts } from '/imports/common/collections/expenseAccounts';
import { ExpenseBudgets } from '/imports/common/collections/expenseBudgets';
import { PERSONAS, E2E_PERSONAS, e2eLoginToken, E2E_MERGE_TOKEN } from './personas';
import { AccountMergeRequests } from '/imports/common/collections/accountMergeRequests';
import { makeLiabilityVersions, makePersonas } from './build';
import { makeUser } from '../accounts';

export const buildE2e = async ({ people, now }) => {
  const days = (n) => daysFromNow(n, now);
  const liability = await makeLiabilityVersions(days);
  // Documents of their own for the admin tests that edit and delete one. Dated
  // long before the real versions, so neither becomes the version in force,
  // and at midnight UTC, as admin's date field stores a date.
  for (const purpose of ['edit', 'delete']) {
    await makeLiabilityDocument({
      title: `E2E ${purpose} target`, date: new Date(Date.UTC(2020, 0, purpose === 'edit' ? 1 : 2)),
      sv: `Dokument för testet som ${purpose === 'edit' ? 'ändrar' : 'raderar'}.`,
      en: `Document for the ${purpose} test.`,
    });
  }
  // Message templates: one to look at, and one each for the admin tests that
  // edit and delete. (Admin's startup adds the storage templates.)
  const welcomeTemplate = await makeMessageTemplate({
    name: 'Välkommen', type: 'welcome', membershiptype: 'member', membertype: 'normal',
    subject: 'Välkommen till Uppsala Makerspace', messagetext: 'Hej <%= name %>!\n\nDitt medlemsnummer är <%= mid %>.',
    created: days(-500),
  });
  for (const purpose of ['edit', 'delete']) {
    await makeMessageTemplate({
      name: `E2E ${purpose} template`, type: 'status',
      subject: `Template for the ${purpose} test`, messagetext: 'Hej <%= name %>!', created: days(-100),
    });
  }
  const { members, userIds } = await makePersonas([...PERSONAS, ...E2E_PERSONAS], { people, days, now, liability });
  for (const [key, userId] of Object.entries(userIds)) {
    await Accounts._insertLoginToken(userId, { token: e2eLoginToken(key), when: now });
  }

  // Email addresses: a second verified one for the email tests, and a request
  // to merge merge-other into merge-requester with a known token (the mail
  // with the link is never sent in tests).
  await Meteor.users.updateAsync(userIds.emailsOwner, { $push: { emails: { address: 'emails-owner-work@example.org', verified: true } } });
  await AccountMergeRequests.insertAsync({
    fromUserId: userIds.mergeRequester, toUserId: userIds.mergeOther, address: members.mergeOther.email,
    tokenHash: Accounts._hashLoginToken(E2E_MERGE_TOKEN), createdAt: now, expiresAt: days(1),
  });

  // Web shop: an item that has been bought (so it cannot be deleted), one with
  // a buyer-set price, and one each for the admin tests that edit and delete.
  // A workshop to link items to.
  // Spaces: one the workshop is in (so it cannot be deleted), one on the upper
  // floor, and one each for the admin tests that edit and delete.
  const space = (spaceId, floor, sv, en) => Spaces.insertAsync({ spaceId, floor, name: { sv, ...(en ? { en } : {}) }, createdAt: now });
  const ceramicsRoom = await space('ceramics_workshop', 'floor2', 'Keramikrummet', 'Ceramics room');
  await space('bigroom', 'floor1', 'Stora rummet', 'Big room');
  await space('e2e-edit', 'floor1', 'E2E edit space');
  await space('e2e-delete', 'floor1', 'E2E delete space');
  // Groups and workshops: the ceramics steering group (responsible, two
  // members, the workshop), a function group, a group with join requests to
  // approve and reject, and one each to edit, link and delete; an area of
  // interest and a workshop each to edit, link and delete.
  const group = (fields) => Groups.insertAsync({ joinPolicy: 'request-responsible', allowJoinRequests: true, createdAt: now, ...fields });
  const member = (groupId, persona, state = 'active') => GroupMemberships.insertAsync({
    groupId, memberId: members[persona]._id, state, requestedAt: days(-20),
    ...(state === 'active' ? { approvedAt: days(-19), approvedBy: '__system__' } : {}),
  });
  const ceramicsGroup = await group({
    name: { sv: 'Styrgrupp Keramik', en: 'Ceramics steering group' }, type: 'steering',
    responsibleMemberId: members.groupLeader._id, allowJoinRequests: false,
  });
  await member(ceramicsGroup, 'groupLeader');
  await member(ceramicsGroup, 'steering');
  // An activity group under the ceramics steering group, whose activities the
  // steering group's members may create.
  // Full: one member of at most one.
  const glazingGroup = await group({ name: { sv: 'Glasyrgruppen', en: 'Glazing group' }, type: 'responsibility', parentGroupId: ceramicsGroup, maxMembers: 1 });
  await member(glazingGroup, 'discounted');
  // Looking for members: one of at least three.
  const premisesGroup = await group({ name: { sv: 'Lokalgruppen', en: 'Premises group' }, type: 'function', joinPolicy: 'request-any', minMembers: 3 });
  await member(premisesGroup, 'board');
  const requestsGroup = await group({
    name: { sv: 'E2E requests group' }, type: 'function', responsibleMemberId: members.groupLeader._id,
    description: { sv: 'En grupp med förfrågningar att godkänna och avslå, och en beskrivning som syns i listan.' },
  });
  await member(requestsGroup, 'groupLeader');
  await member(requestsGroup, 'discounted');
  await member(requestsGroup, 'base', 'pending');
  await member(requestsGroup, 'quarterly', 'pending');
  await group({ name: { sv: 'E2E edit group' }, type: 'function' });
  await group({ name: { sv: 'E2E links group' }, type: 'function' });
  await group({ name: { sv: 'E2E delete group' }, type: 'function' });
  const ceramics = await Workshops.insertAsync({
    name: { sv: 'Keramikverkstaden', en: 'Ceramics workshop' }, kind: 'workshop', status: 'established',
    primarySpaceId: ceramicsRoom, groupId: ceramicsGroup, createdAt: now,
  });
  const retro = await Workshops.insertAsync({ name: { sv: 'Retrodatorer', en: 'Retro computers' }, kind: 'areaOfInterest', status: 'trial', createdAt: now });
  // A group where every member approves, related to the area of interest, with
  // a request waiting for its member discounted: the red marks on the home
  // page, the groups list and the area's page. No test approves it.
  const approvalsGroup = await group({
    name: { sv: 'E2E godkännandegrupp', en: 'E2E approvals group' }, type: 'function', joinPolicy: 'request-any',
    relatedWorkshopIds: [retro],
  });
  await member(approvalsGroup, 'discounted');
  await member(approvalsGroup, 'expiring', 'pending');
  await Workshops.insertAsync({ name: { sv: 'E2E edit verkstad' }, kind: 'workshop', status: 'forming', createdAt: now });
  await Workshops.insertAsync({ name: { sv: 'E2E links verkstad' }, kind: 'workshop', status: 'forming', createdAt: now });
  await Workshops.insertAsync({ name: { sv: 'E2E delete verkstad' }, kind: 'workshop', status: 'forming', createdAt: now });
  // Activities: categories (one in use, one to edit, one to delete); the
  // ceramics introduction with an event behind and two ahead; an activity
  // each for the admin tests that edit, delete, add events, upload an image
  // and cancel an event; a free-standing event of the association, and one
  // to delete.
  const at = (n, hour) => {
    const d = days(n);
    d.setHours(hour, 0, 0, 0);
    return d;
  };
  const courses = await makeCategory('Kurs', 'Course', 1);
  await makeCategory('E2E edit category', null, 5);
  await makeCategory('E2E delete category', null, 6);
  // A category the premises group has, for the app's group filter.
  const premises = await makeCategory('Lokaler', 'Premises', 7);
  await Groups.updateAsync(premisesGroup, { $set: { categoryIds: [premises] } });
  const wheelIntro = {
    name: { sv: 'Drejintroduktion', en: 'Wheel introduction' }, description: { sv: 'Grunderna i drejning.' },
    groupId: ceramicsGroup, workshopId: ceramics, categoryId: courses, language: 'svOrEn', durationMinutes: 120, published: true, hostsPublished: true,
  };
  wheelIntro._id = await makeActivity(wheelIntro);
  await makeEvent({ activity: wheelIntro, start: at(-10, 18), hostMemberIds: [members.groupLeader._id] });
  // Decided for English, for those who signed up.
  await makeEvent({ activity: wheelIntro, start: at(10, 18), hostMemberIds: [members.groupLeader._id, members.steering._id], language: 'en' });
  await makeEvent({ activity: wheelIntro, start: at(20, 18), status: 'cancelled' });
  await makeActivity({ name: { sv: 'E2E edit aktivitet' }, groupId: ceramicsGroup, durationMinutes: 60 });
  await makeActivity({ name: { sv: 'E2E delete aktivitet' } });
  // Usual times: a new event of it starts from them.
  await makeActivity({ name: { sv: 'E2E kvällskurs', en: 'E2E evening course' }, groupId: ceramicsGroup, startsAt: '18:30', endsAt: '21:00', durationMinutes: 150 });
  // Of a function group, its events kept to those who may change it: the
  // responsible (groupLeader), not every member (discounted).
  await makeActivity({ name: { sv: 'E2E styrd aktivitet', en: 'E2E kept activity' }, groupId: requestsGroup, eventBookers: 'activityEditors' });
  await makeActivity({ name: { sv: 'E2E öppen aktivitet', en: 'E2E open activity' }, groupId: requestsGroup });
  await makeActivity({ name: { sv: 'E2E image aktivitet' } });
  const toCancel = { name: { sv: 'E2E cancel aktivitet' }, groupId: ceramicsGroup, durationMinutes: 60 };
  toCancel._id = await makeActivity(toCancel);
  await makeEvent({ activity: toCancel, start: at(15, 18) });
  await makeActivity({ name: { sv: 'E2E events aktivitet' }, groupId: ceramicsGroup, durationMinutes: 90 });
  // An activity of the glazing group that names no workshop: it is at the
  // ceramics workshop, its steering group's.
  const glazingEvening = { name: { sv: 'E2E glasyrkväll', en: 'E2E glazing evening' }, groupId: glazingGroup, durationMinutes: 120 };
  glazingEvening._id = await makeActivity(glazingEvening);
  await makeEvent({ activity: glazingEvening, start: at(45, 18) });
  // A weekly activity with twelve past events: more than a page of them.
  const history = { name: { sv: 'E2E historik' }, groupId: ceramicsGroup, durationMinutes: 60 };
  history._id = await makeActivity(history);
  for (let week = 1; week <= 12; week += 1) await makeEvent({ activity: history, start: at(-7 * week, 17) });
  // For lab members only: base, without lab, may not sign up; member may.
  const labEvening = { name: { sv: 'E2E labbkväll', en: 'E2E lab evening' }, durationMinutes: 120, registration: 'required', participants: 'lab' };
  labEvening._id = await makeActivity(labEvening);
  await makeEvent({ activity: labEvening, start: at(4, 18) });
  await makeEvent({ name: { sv: 'Årsmöte' }, start: at(30, 19), durationMinutes: 120, published: true, participants: 'members' });
  await makeEvent({ name: { sv: 'E2E delete event' }, start: at(40, 19), durationMinutes: 60 });
  // An activity with two free-standing events of its name to take in, and a
  // free-standing event to make an activity of.
  await makeActivity({ name: { sv: 'E2E match aktivitet' }, groupId: ceramicsGroup, durationMinutes: 60 });
  await makeEvent({ name: { sv: 'E2E match aktivitet' }, start: at(-20, 18), durationMinutes: 60 });
  await makeEvent({ name: { sv: 'e2e MATCH aktivitet' }, start: at(25, 18), durationMinutes: 60 });
  await makeEvent({ name: { sv: 'E2E gör aktivitet' }, start: at(26, 18), durationMinutes: 90 });
  // Registrations, one event per test: to sign up for and withdraw from;
  // full, with a seat held, to queue for; started, for its host to record who
  // came; and one for admin to add a participant to.
  const registered = { groupId: ceramicsGroup, registration: 'required', durationMinutes: 120, hostMemberIds: [members.groupLeader._id] };
  await makeEvent({ ...registered, name: { sv: 'E2E anmälan', en: 'E2E sign-up' }, start: at(12, 18), maxSeats: 3, infoRequired: true, infoPlaceholder: 'Allergier' });
  // Optional registration: welcome without, and one tells that one comes.
  await makeEvent({ ...registered, registration: 'optional', name: { sv: 'E2E öppen kväll', en: 'E2E open evening' }, start: at(46, 18), maxSeats: 10 });
  const full = await makeEvent({ ...registered, name: { sv: 'E2E fullt', en: 'E2E full' }, start: at(13, 18), maxSeats: 1, queueAllowed: true });
  await makeRegistration(full, members.base._id, { at: days(-2) });
  // An hour ago, but today: between midnight and one, a quarter past midnight,
  // so that signing up and recording attendance (both for the rest of the day,
  // the attendance from the start of its day) work whenever the tests run.
  const started = new Date(Math.max(now.getTime() - 3600000, zonedDayAt(now).getTime() + 15 * 60000));
  const attendance = await makeEvent({ ...registered, name: { sv: 'E2E närvaro', en: 'E2E attendance' }, start: started, end: new Date(now.getTime() + 3600000) });
  await makeRegistration(attendance, members.discounted._id, { at: days(-3) });
  await makeRegistration(attendance, members.quarterly._id, { at: days(-3) });
  // Yesterday, its attendance closed with one not marked: no seats left to
  // offer, and its host opens the attendance again to correct who came.
  const closedStart = at(-1, 18);
  const closed = await makeEvent({
    ...registered, name: { sv: 'E2E stängd närvaro', en: 'E2E closed attendance' }, start: closedStart, maxSeats: 8,
    attendanceClosedAt: new Date(closedStart.getTime() + 3 * 3600000),
  });
  await makeRegistration(closed, members.discounted._id, { at: days(-3), state: 'noShow' });
  await makeRegistration(closed, members.quarterly._id, { at: days(-3), state: 'attended' });
  const adding = await makeEvent({ ...registered, name: { sv: 'E2E deltagare', en: 'E2E participants' }, start: at(14, 18), maxSeats: 5 });
  await makeRegistration(adding, members.base._id, { at: days(-1) });

  // Certificates: the kiln under the ceramics workshop (a certifier, a
  // holder), the wheel that needs it first, and one each for the admin tests
  // that edit, link, delete, mark mandatory, grant and revoke. None is mandatory to
  // begin with: a mandatory certificate would keep the app's personas from
  // the doors.
  const certificate = (fields) => Certificates.insertAsync(fields);
  const attest = (certificateId, persona, fields = {}) => Attestations.insertAsync({
    certificateId, memberId: members[persona]._id, certifierId: members.steering._id,
    startDate: days(-30), confirmedAt: days(-30), ...fields,
  });
  const kiln = await certificate({
    name: { sv: 'Keramikugn', en: 'Ceramics kiln' }, description: { sv: 'Får bränna i ugnen.' },
    workshopId: ceramics, certifiers: [members.steering._id], defaultValidityDays: 365,
    machines: ['ugn1', 'ugn2'], machineRole: 'user',
  });
  await attest(kiln, 'member', { endDate: days(335) });
  // The member's tag, for the RFID exports.
  await Members.updateAsync(members.member._id, { $set: { rfid: '03-D7-3B-99' } });
  const wheel = await certificate({ name: { sv: 'Drejskiva', en: 'Pottery wheel' }, workshopId: ceramics, prerequisites: [kiln] });
  // An activity whose events ask for the wheel certificate, which nobody holds.
  const wheelCourse = {
    name: { sv: 'E2E drejfortsättning', en: 'E2E wheel follow-up' }, groupId: ceramicsGroup, durationMinutes: 120,
    registration: 'required', maxSeats: 4, requiredCertificateId: wheel,
  };
  wheelCourse._id = await makeActivity(wheelCourse);
  await makeEvent({ activity: wheelCourse, start: at(16, 18) });
  // Certificates the events give (stage 5): a glazing course giving its own
  // certificate, started and hosted by its certifier (steering), and a talk
  // giving it too, one there having asked for it. The course takes optional
  // registration: anyone may come, and be added as come.
  const glazing = await certificate({ name: { sv: 'E2E glasering', en: 'E2E glazing' }, certifiers: [members.steering._id], defaultValidityDays: 365 });
  const glazingCourse = {
    name: { sv: 'E2E glaseringskurs', en: 'E2E glazing course' }, groupId: ceramicsGroup, durationMinutes: 120,
    registration: 'optional', targetCertificateId: glazing,
  };
  glazingCourse._id = await makeActivity(glazingCourse);
  const glazingNow = await makeEvent({
    activity: glazingCourse, start: started, end: new Date(now.getTime() + 3600000), hostMemberIds: [members.steering._id],
  });
  await makeRegistration(glazingNow, members.discounted._id, { at: days(-3) });
  const glazingTalk = await makeEvent({
    ...registered, name: { sv: 'E2E glaseringssamtal', en: 'E2E glazing talk' }, start: started, end: new Date(now.getTime() + 3600000),
    hostMemberIds: [members.steering._id], targetCertificateId: glazing,
  });
  await makeRegistration(glazingTalk, members.quarterly._id, { at: days(-3) });
  await Attestations.insertAsync({ certificateId: glazing, memberId: members.quarterly._id, startDate: days(-1), attempt: 1 });
  for (const purpose of ['edit', 'links', 'delete', 'mandatory', 'grant', 'machines']) {
    await certificate({ name: { sv: `E2E ${purpose} certificate` } });
  }
  const revoke = await certificate({ name: { sv: 'E2E revoke certificate' } });
  await attest(revoke, 'base');

  // Announcements: one sent, with its mail, and drafts to look at, edit,
  // send and delete.
  const sentAt = days(-60);
  const newsletterMail = await Mails.insertAsync({
    from: 'kansliet@example.org', recipients: 'members', family: true, to: [members.member.email],
    subject: 'Nyhetsbrev oktober', senddate: sentAt, template: '# Nyheter\n\nVälkommen på **städdag**!', formatted: true,
  });
  await Announcements.insertAsync({
    type: 'newsletter', subjectSv: 'Nyhetsbrev oktober', bodySv: '# Nyheter\n\nVälkommen på **städdag**!',
    status: 'sent', createdAt: days(-61), sentAt, mailId: newsletterMail,
  });
  await Announcements.insertAsync({
    type: 'information', subjectSv: 'Stängt under jul', subjectEn: 'Closed over Christmas',
    bodySv: 'Lokalen är stängd 23 december till 2 januari.', status: 'draft', createdAt: days(-5),
  });
  // Mails of their own, to extract into an announcement and to delete, and
  // a draft to send.
  for (const purpose of ['extract', 'delete']) {
    await Mails.insertAsync({
      from: 'kansliet@example.org', recipients: 'members', family: false, to: [members.member.email], failed: [],
      subject: `E2E ${purpose} mail`, senddate: days(-10), template: `Brev för testet som ${purpose === 'extract' ? 'gör ett utskick' : 'raderar'}.`,
    });
  }
  for (const purpose of ['edit', 'delete', 'send']) {
    await Announcements.insertAsync({
      type: 'information', subjectSv: `E2E ${purpose} announcement`, bodySv: `Utskick för testet som ${{ edit: 'ändrar', delete: 'raderar', send: 'skickar' }[purpose]}.`,
      status: 'draft', createdAt: days(-3),
    });
  }

  const clay = await makeStoreItem({
    code: 'lera', name: { sv: 'Lera, 10 kg', en: 'Clay, 10 kg' }, price: 150, bookkeepingAccount: '3010',
    requiresMembership: true, commentRequired: false,
  });
  await makePurchase(members.member, { _id: clay, code: 'lera', price: 150 }, { at: days(-10) });
  await makePurchase(members.base, { _id: clay, code: 'lera', price: 150 }, { at: days(-3) });
  // The app's payment page after paying: a purchase with a comment and a
  // membership, with known ids for the test that opens them.
  await makeInitiatedPayment(members.member, {
    externalId: 'E2EPURCHASEPAID', amount: 150, at: days(-10),
    item: { _id: clay, code: 'lera' }, comment: 'Till drejkursen',
  });
  await makeInitiatedPayment(members.member, { externalId: 'E2EMEMBERSHIPPAID', amount: 300, at: days(-200) });
  await makeStoreItem({
    code: 'gava', name: { sv: 'Gåva', en: 'Donation' }, minPrice: 20, maxPrice: 5000, bookkeepingAccount: '3990',
    requiresMembership: false, commentRequired: false,
  });
  for (const purpose of ['edit', 'delete']) {
    await makeStoreItem({
      code: `e2e-${purpose}`, name: { sv: `E2E ${purpose} item` }, price: 25, bookkeepingAccount: '3011',
      requiresMembership: false, commentRequired: false,
    });
  }

  // Paying for an event: a course members pay 100 kr for and others 150, in
  // the web shop. One event started an hour ago (today, so one may still sign
  // up and pay; `started`, so it is today), one in sixty
  // days. Fredrik signed up and paid for today's, Kalle paid for a friend
  // without signing up; Ella signs up late in a test.
  const memberFee = await makeStoreItem({
    code: 'kursm', name: { sv: 'E2E kursavgift medlem', en: 'E2E course fee member' }, price: 100, bookkeepingAccount: '3012',
    requiresMembership: true, commentRequired: false,
  });
  const fee = await makeStoreItem({
    code: 'kurs', name: { sv: 'E2E kursavgift', en: 'E2E course fee' }, price: 150, bookkeepingAccount: '3012',
    requiresMembership: false, commentRequired: false,
  });
  const paidCourse = {
    name: { sv: 'E2E betald kurs', en: 'E2E paid course' }, groupId: ceramicsGroup, durationMinutes: 120,
    registration: 'required', maxSeats: 10, memberStoreItemId: memberFee, nonMemberStoreItemId: fee,
  };
  paidCourse._id = await makeActivity(paidCourse);
  const paidStart = started;
  const paidToday = await makeEvent({
    activity: paidCourse, start: paidStart, end: new Date(paidStart.getTime() + 2 * 3600000), hostMemberIds: [members.steering._id],
  });
  await makeEvent({ activity: paidCourse, start: at(60, 18), hostMemberIds: [members.steering._id] });
  // Yesterday's, which the web shop still offers, but never chooses by itself.
  await makeEvent({ activity: paidCourse, start: at(-1, 17), hostMemberIds: [members.steering._id] });
  await makeRegistration(paidToday, members.family._id, { at: days(-2) });
  await makePurchase(members.family, { _id: memberFee, code: 'kursm', price: 100 }, { at: days(-1), eventId: paidToday });
  await makePurchase(members.quarterly, { _id: memberFee, code: 'kursm', price: 100 }, { at: days(-1), eventId: paidToday, comment: 'För Kalles vän' });
  // Paid without choosing the event: admin connects it afterwards.
  await makePurchase(members.discounted, { _id: memberFee, code: 'kursm', price: 100 }, { at: days(-1), comment: 'Glömde välja kursen' });

  // The fake door lock: Maja right, Dagny thirty days short (and Ulla, for
  // the test that fixes it), Kalle invited but without an account, Fredrik
  // without an end date; Olle has no lock username at all. Maja has opened
  // the door a few times.
  await makeFakeLock([
    { member: members.member, visits: [1, 2, 5, 10, 40] },
    { member: members.discounted, end: -30 },
    { member: members.excluded, end: -30 },
    { member: members.quarterly, account: false },
    { member: members.family, end: 'forever' },
  ], { now });

  // Door openings: Maja through the app and the lock, and a guest the lock
  // could not tie to a member. Maja's two older ones are for the Activity
  // tab: one in an earlier month of the last year, one beyond it that the tab
  // does not count.
  for (const [daysAgo, method] of [[1, 'app'], [3, 'app'], [6, 'danalock'], [200, 'app'], [400, 'danalock']]) {
    await DoorUnlocks.insertAsync({ timestamp: days(-daysAgo), door: 'outerDoor', memberid: members.member._id, method });
  }
  await DoorUnlocks.insertAsync({ timestamp: days(-2), door: 'outerDoor', extid: 'user-guest-gast@example.org', method: 'danalock' });
  // Frida, in Fredrik's family, has opened the door; Fredrik has not. The
  // Activity tab shows the difference between his openings and the family's.
  await DoorUnlocks.insertAsync({ timestamp: days(-4), door: 'outerDoor', memberid: members.familyMember._id, method: 'app' });

  // Expense accounts: the ceramics account with its steering group's two
  // members as approvers and a budget, and one each for the admin tests that
  // edit, delete, link and budget. Expenses on the ceramics account, one per
  // test that moves one along, named by their place.
  const account = (name, fields = {}) => ExpenseAccounts.insertAsync({ name, explanation: 'Konto för testet.', createdAt: days(-100), ...fields });
  const ceramicsAccount = await account('Keramik', {
    explanation: 'Lera, glasyr och brännkostnader.', groupIds: [ceramicsGroup],
    approverMemberIds: [members.groupLeader._id, members.steering._id],
  });
  await ExpenseBudgets.insertAsync({ expenseAccountId: ceramicsAccount, year: now.getFullYear(), amount: 5000, setAt: days(-90), setBy: members.treasurer._id, createdAt: days(-90) });
  for (const purpose of ['edit', 'delete', 'links', 'budget']) await account(`E2E ${purpose} account`, { groupIds: [premisesGroup] });
  // A receipt picture each, where the receipt store keeps them; without one
  // configured the expense goes without.
  const receipt = async (place) => {
    const buffer = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><text x="10" y="50">${place}</text></svg>`);
    try {
      return await uploadImage({ buffer, baseName: `e2e-${place.replaceAll(' ', '-')}`, mimeType: 'image/svg+xml', date: now });
    } catch (error) {
      return `e2e/${place}.svg`;
    }
  };
  // `expenseAccountId: null`: none, a general one (or a draft without one).
  const expense = async (place, status, fields = {}) => {
    const doc = {
      memberId: members.steering._id, type: 'receipt', driveFileId: await receipt(place), mimeType: 'image/svg+xml',
      status, date: days(-20), createdAt: days(-20), amount: 250, expenseAccountId: ceramicsAccount, place, note: 'Glasyr',
      ...(status !== 'pending' ? { submittedAt: days(-19) } : {}),
      ...(['confirmed', 'reimbursed'].includes(status) ? { confirmedAt: days(-18), confirmedBy: members.groupLeader._id } : {}),
      ...(status === 'reimbursed' ? { reimbursedAt: days(-1), reimbursedBy: members.treasurer._id, reimbursedDate: days(1), bookkeepingAccount: '5010' } : {}),
      ...fields,
    };
    if (!doc.expenseAccountId) delete doc.expenseAccountId;
    return Expenses.insertAsync(doc);
  };
  await expense('E2E draft', 'pending');
  await expense('E2E confirm', 'submitted');
  await expense('E2E reject', 'submitted');
  await expense('E2E reimburse', 'confirmed');
  await expense('E2E queued', 'confirmed');
  // The treasurer's own, which they may reimburse themselves.
  await expense('E2E own reimburse', 'confirmed', { memberId: members.treasurer._id });
  // The treasurer's own invoice, which they may confirm, and their own
  // receipt, which they may not; and someone else's, which they may. On an
  // account of their own, so that the ceramics approvers' count stays as it is.
  const officeAccount = await account('E2E kansli', { groupIds: [premisesGroup], approverMemberIds: [members.treasurer._id] });
  await expense('E2E own invoice', 'submitted', { memberId: members.treasurer._id, type: 'invoice', dueDate: days(12), amount: 900, expenseAccountId: officeAccount });
  await expense('E2E own receipt', 'submitted', { memberId: members.treasurer._id, expenseAccountId: officeAccount });
  await expense('E2E treasurer confirm', 'submitted', { expenseAccountId: officeAccount });
  // An account naming no approvers, with an expense waiting: the board's to
  // approve, as the ceramics ones (which have approvers) are not.
  const unattendedAccount = await account('E2E obevakat', { groupIds: [premisesGroup] });
  await expense('E2E unattended', 'submitted', { expenseAccountId: unattendedAccount, note: 'Obevakat utlägg' });
  // From a member in no group with an account, agreed beforehand: one sent in
  // as general, for the board to put on an account (the unattended one, so
  // that the counts stay), and one on the ceramics account, which its
  // approvers see marked; and a draft to send in on another group's account.
  await expense('E2E general', 'submitted', { memberId: members.base._id, expenseAccountId: null, outsideAccount: true, note: 'Allmänt utlägg, Bertil sa ok' });
  await expense('E2E outside', 'submitted', { memberId: members.base._id, outsideAccount: true, note: 'Utanför kontot, Gustav sa ok' });
  await expense('E2E outside draft', 'pending', { memberId: members.quarterly._id, expenseAccountId: null, note: 'Utkast utanför' });
  await expense('E2E invoice', 'confirmed', { type: 'invoice', dueDate: days(10), amount: 1200 });
  await expense('E2E unreimburse', 'reimbursed');
  await expense('E2E paid', 'reimbursed', { amount: 480 });

  // Payments to file by hand: untreated ones to connect to a member, to mark
  // as other and to delete, and one connected to a member that needs its
  // membership. Two members of their own, with a membership each, for the
  // tests that edit and delete one.
  const payment = (message, fields = {}) => Payments.insertAsync({
    hash: `e2e-${message}`, type: 'swish', amount: 200, date: days(-4), message, name: 'Okänd Betalare', mobile: '46700000099', ...fields,
  });
  await payment('E2E connect payment');
  await payment('E2E other payment');
  await payment('E2E delete payment');
  await payment('E2E membership payment', { member: members.newcomer._id });
  for (const [mid, purpose] of [['901', 'edit'], ['902', 'delete']]) {
    const member = await makeMember({ mid, name: `E2E ${purpose} membership`, email: `e2e-${purpose}-membership@example.org` });
    await pay(member, 'memberBase', { at: days(-100), via: 'bankgiro' });
  }
  // Members of their own for the member page's tests: to edit, delete,
  // register, exclude, and one whose stored dates have drifted from its
  // memberships; a family payer with a dependent to remove, a member to add
  // and two invites, one to cancel and one, to an existing member, to decline.
  const ownMember = async (mid, name, payment = 'memberBase', fields = {}) => {
    const member = await makeMember({ mid, name, email: `e2e-${mid}@example.org`, ...fields });
    if (payment) await pay(member, payment, { at: days(-60), via: 'bankgiro' });
    return Members.findOneAsync(member._id);
  };
  await ownMember('905', 'E2E edit member');
  const toDelete = await ownMember('906', 'E2E delete member');
  await Messages.insertAsync({ member: toDelete._id, template: welcomeTemplate, type: 'welcome', to: toDelete.email, subject: 'Välkommen', messagetext: 'Hej!', senddate: days(-59) });
  await ownMember('907', 'E2E register member', 'memberBase', { registered: false });
  await ownMember('914', 'E2E pending member', 'memberBase', { registered: false });
  await ownMember('908', 'E2E exclude member');
  const drifted = await ownMember('913', 'E2E drifted member');
  await Members.updateAsync(drifted._id, { $set: { member: days(-400) } });
  const payer = await ownMember('909', 'E2E family payer', 'familyBase');
  await ownMember('910', 'E2E family candidate');
  await joinFamily(await ownMember('911', 'E2E family dependent', null), payer);
  await Invites.insertAsync({ email: 'e2e-cancel-invite@example.org', infamily: payer._id });
  const invited = await ownMember('912', 'E2E invited member');
  await Invites.insertAsync({ email: invited.email, infamily: payer._id });
  // Family members added by name, without an email, in Pia's family: Lilla
  // Familj, whom a test invites, and Stora Barnet, invited to family-joiner,
  // who has logged in but has no member yet and becomes Stora Barnet by
  // saying yes. Pia has room for the one a test adds.
  const child = async (mid, name, age, payerMember) => joinFamily(
    await makeMember({ mid, name, birthyear: now.getFullYear() - age, addedBy: { payerId: payerMember._id, at: days(-30) } }),
    await Members.findOneAsync(payerMember._id),
  );
  await child('920', 'Lilla Familj', 9, members.familyParent);
  const bigChild = await child('921', 'Stora Barnet', 15, members.familyParent);
  await Invites.insertAsync({ email: 'family-joiner@example.org', infamily: members.familyParent._id, memberId: bigChild._id });

  // A course (kursverksamhet), its steering group with Pia (familyParent),
  // who also hosts (steering's own groups stay as other tests count them): a course
  // without registration, held today, whose attendance is taken from the
  // semester's participants, and one with seats to sign up for, for the
  // semester's participants only. The semester under way costs 300 kr; Pia
  // has paid for her two children (Lilla Familj, Stora Barnet).
  const courseGroup = await group({ name: { sv: 'E2E kursstyrgrupp', en: 'E2E course steering group' }, type: 'steering', allowJoinRequests: false });
  await member(courseGroup, 'familyParent');
  const course = await Workshops.insertAsync({
    name: { sv: 'E2E kurser', en: 'E2E courses' }, kind: 'course', status: 'established', groupId: courseGroup, createdAt: now,
  });
  const dropIn = { name: { sv: 'E2E kurskväll', en: 'E2E course evening' }, groupId: courseGroup, durationMinutes: 120, registration: 'none' };
  dropIn._id = await makeActivity(dropIn);
  await makeEvent({ activity: dropIn, start: started, end: new Date(now.getTime() + 3600000), hostMemberIds: [members.familyParent._id] });
  const cooking = { name: { sv: 'E2E matlagning', en: 'E2E cooking' }, groupId: courseGroup, durationMinutes: 120, registration: 'required', maxSeats: 4 };
  cooking._id = await makeActivity(cooking);
  await makeEvent({ activity: cooking, start: at(5, 10), hostMemberIds: [members.familyParent._id] });
  const semesterFee = await makeStoreItem({
    code: 'kterm', name: { sv: 'E2E terminsavgift', en: 'E2E semester fee' }, price: 300, bookkeepingAccount: '3012',
    requiresMembership: true, commentRequired: false,
  });
  const semester = await Semesters.insertAsync({
    courseId: course, name: { sv: 'E2E termin', en: 'E2E semester' }, start: days(-30), end: days(60),
    storeItemId: semesterFee, enrolmentOpen: true, createdAt: days(-40),
  });
  const kids = [await Members.findOneAsync({ mid: '920' }), bigChild];
  const paid = await makePurchase(members.familyParent, { _id: semesterFee, code: 'kterm', price: 300 }, {
    at: days(-20), amount: 600, courseSemesterId: semester, participantIds: kids.map((k) => k._id),
  });
  for (const kid of kids) {
    await CourseEnrolments.insertAsync({
      semesterId: semester, courseId: course, memberId: kid._id, payerMemberId: members.familyParent._id,
      paymentId: paid, enrolledAt: days(-20), enrolledBy: members.familyParent._id,
    });
  }
  // Two members for the admin console to merge, one into the other.
  await ownMember('915', 'E2E merge source');
  await ownMember('916', 'E2E merge destination', null);
  // Two accounts of one person for the admin test that merges accounts: the
  // kept one's member has not paid, the other one's has.
  await ownMember('917', 'E2E merge kept account', null);
  await ownMember('918', 'E2E merge removed account');
  await ownMember('919', 'E2E rfid member');
  for (const mid of ['917', '918']) await makeUser({ email: `e2e-${mid}@example.org`, password: 'password123' });

  // Logins of their own for the user tests: roles, password, rename, delete.
  for (const purpose of ['roles', 'password', 'rename', 'delete']) {
    await makeUser({ email: `e2e-user-${purpose}@example.org`, password: 'password123' });
  }

  // The fake bank: two Swish deposits not yet in Payments.
  await makeFakeBank([
    { amount: 200, date: days(-1), swish: { name: 'Bo Basmedlem', mobile: '46700000106', message: 'E2E bank medlemskap' } },
    { amount: 75, date: days(-1), swish: { name: 'Gäst Gästsson', mobile: '46700000200', message: 'E2E bank kaffe' } },
  ]);

  // Messages sent to Ulla, one to look at and one to delete.
  for (const subject of ['E2E visa meddelande', 'E2E radera meddelande']) {
    await Messages.insertAsync({
      member: members.excluded._id, template: welcomeTemplate, type: 'status', to: members.excluded.email, subject,
      messagetext: `Hej Ulla!\n\n${subject}.`, senddate: days(-10),
    });
  }

  // Storage last, so that the storage hooks see the members' final dates.
  const walls = await makeStorageWalls([
    { _id: 'storage-fixture-wall-1', name: 'Floor 1, Wall 1', floor: 'floor1', column_count: 8, row_count: 6 },
    { _id: 'storage-fixture-wall-2', name: 'Floor 1, Wall 2', floor: 'floor1', column_count: 4, row_count: 5 },
    { _id: 'storage-fixture-wall-3', name: 'Floor 2, Wall 1', floor: 'floor2', column_count: 4, row_count: 6 },
  ], { now });
  const unit = (position, status, owner, fields) => makeStorageUnit(walls, {
    name: String(1000 + position), position, status, owner: owner?._id, assignedAt: days(-30), fields, now,
  });

  // 1001: the family's shared unit, read-only to the family member.
  await unit(1, 'occupied', members.family);

  // 1002: an owner whose lab expired, warned with five days left.
  await unit(2, 'occupied', members.storageWarning, {
    warning: { id: 'storage-fixture-warning', warned_at: days(-23), warned_by: '__seed__', deadline_at: days(5) },
  });

  // 1003: reclaimed, waiting to be emptied.
  await unit(3, 'awaiting_clearance', members.storageClearance);

  // 1004 → 1005: a move offered and not yet confirmed.
  const moveSource = await unit(4, 'occupied', members.storageMove);
  const moveDestination = await unit(5, 'reserved', members.storageMove);
  const moveRequest = await StorageRequests.insertAsync({
    owner: members.storageMove._id, request_type: 'move', requested_at: days(-30),
    preference: { floor: 'floor1', height: 'low' }, request_status: 'in_progress',
    source_unit: moveSource, createdAt: now, updatedAt: now,
  });
  await StorageUnits.updateAsync(moveSource, { $set: { source_request: moveRequest } });
  await StorageOffers.insertAsync({
    owner: members.storageMove._id, request: moveRequest, from_unit: moveSource, to_unit: moveDestination,
    offered_at: now, offered_by: '__seed__', deadline_at: days(14), requires_inspection: false,
    createdAt: now, updatedAt: now,
  });

  // 1006 free, with a member waiting in the queue for it.
  await unit(6, 'available');
  await StorageRequests.insertAsync({
    owner: members.storageQueue._id, request_type: 'allocation', requested_at: days(-30),
    preference: { floor: 'floor1', height: 'low' }, request_status: 'waiting', createdAt: now, updatedAt: now,
  });

  // The rest of the three walls, a few of them out of use.
  for (let position = 7; position <= walls[walls.length - 1].end; position += 1) {
    await unit(position, position % 13 === 0 ? 'unavailable' : 'available');
  }
};

/** Lines printed after seeding. */
export const e2eLoginSummary = () => [
  `${PERSONAS.length + E2E_PERSONAS.length} personas, password "password123"; see common/server/seed/scenarios/personas.js`,
];
