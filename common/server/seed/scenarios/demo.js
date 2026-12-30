/**
 * The demo scenario: a realistic association to explore admin and the app
 * with. Around 200 members with three years of history, every admin role,
 * groups and workshops, certificates, storage, expenses, a web shop, mails
 * and door unlocks. See plan/test-strategy.md.
 *
 * External services are off in demo, so what they would have produced (bank
 * rows to match, Swish payments, door unlocks, sent mails) is seeded here.
 */
import { Meteor } from 'meteor/meteor';
import { Members } from '/imports/common/collections/members';
import { Activities } from '/imports/common/collections/activities';
import { formatRfid } from '/imports/common/lib/rfid';
import { Payments } from '/imports/common/collections/payments';
import { Groups } from '/imports/common/collections/groups';
import { GroupMemberships } from '/imports/common/collections/groupMemberships';
import { Workshops } from '/imports/common/collections/workshops';
import { Spaces } from '/imports/common/collections/spaces';
import { Certificates } from '/imports/common/collections/certificates';
import { Attestations } from '/imports/common/collections/attestations';
import { ExpenseAccounts } from '/imports/common/collections/expenseAccounts';
import { ExpenseBudgets } from '/imports/common/collections/expenseBudgets';
import { Expenses } from '/imports/common/collections/expenses';
import { Announcements } from '/imports/common/collections/announcements';
import { Mails } from '/imports/common/collections/mails';
import { Messages } from '/imports/common/collections/messages';
import { Comments } from '/imports/common/collections/comments';
import { DoorUnlocks } from '/imports/common/collections/doorunlocks';
import { StorageRequests } from '/imports/common/collections/storage';
import { uploadImage } from '/imports/common/server/googleDrive';
import { daysFromNow, DAY_MS } from '../dates';
import { makeUser } from '../accounts';
import { makeMember, pay, joinFamily, randomHex, PRICES } from '../members';
import Invites from '/imports/common/collections/Invites';
import { makeStorageWalls, makeStorageUnit } from '../storage';
import { makeFakeLock } from '../lock';
import { makeFakeBank } from '../bank';
import { makeMessageTemplate } from '../documents';
import { makeStoreItem, makePurchase } from '../shop';
import { Semesters } from '/imports/common/collections/semesters';
import { CourseEnrolments } from '/imports/common/collections/courseEnrolments';
import { makeCategory } from '../categories';
import { makeActivity, makeEvent, makeRegistration, makeInterest } from '../activities';
import { makeRoutine, makeTask } from '../todo';
import { PERSONAS, PASSWORD, FIRST_FREE_MID } from './personas';
import { makeLiabilityVersions, liabilityFields, makePersonas } from './build';

const BULK_MEMBERS = 175;

export const buildDemo = async ({ random, people, now }) => {
  const days = (n) => daysFromNow(n, now);
  const log = (message) => console.log(`[seed] demo: ${message}`);

  // --- Liability agreement: an older and a current version ----------------
  const liability = await makeLiabilityVersions(days);

  // --- Message templates ----------------------------------------------------
  const template = (fields) => makeMessageTemplate({ created: days(-1000), modified: days(-300), ...fields });
  const welcomeTemplate = await template({
    name: 'Välkommen', type: 'welcome', subject: 'Välkommen till Uppsala Makerspace',
    messagetext: 'Hej <%= name %>!\n\nVälkommen som medlem. Ditt medlemsnummer är <%= mid %>.',
  });
  const confirmationTemplate = await template({
    name: 'Bekräftelse', type: 'confirmation', auto: true, subject: 'Tack för din betalning',
    messagetext: 'Hej <%= name %>!\n\nVi har tagit emot din betalning. Ditt medlemskap gäller till <%= memberEndDate %>.',
  });
  const reminderTemplate = await template({
    name: 'Påminnelse', type: 'reminder', subject: 'Dags att förnya ditt medlemskap',
    messagetext: 'Hej <%= name %>!\n\nDitt medlemskap går ut <%= memberEndDate %>. Förnya i appen.',
  });

  // --- Members ----------------------------------------------------------------
  let midCounter = FIRST_FREE_MID - 1;
  const nextMid = () => String((midCounter += 1));
  const liabilityFor = (state) => liabilityFields(state, liability);

  const { members: personas, userIds: loginUserIds } = await makePersonas(PERSONAS, { people, days, now, liability });
  log(`${Object.keys(personas).length} personas`);

  // Everyone else. Each gets a profile, then a payment history that ends
  // active or expired; a few never paid.
  const profiles = [
    { weight: 30, kind: 'base' },
    { weight: 22, kind: 'lab' },
    { weight: 4, kind: 'quarterly' },
    { weight: 6, kind: 'family' },
    { weight: 30, kind: 'expired' },
    { weight: 5, kind: 'unpaid' },
    { weight: 3, kind: 'excluded' },
  ];
  const totalWeight = profiles.reduce((sum, { weight }) => sum + weight, 0);
  const pickProfile = () => {
    let roll = random.next() * totalWeight;
    return profiles.find(({ weight }) => (roll -= weight) < 0).kind;
  };
  const via = () => (random.chance(0.75) ? 'swish' : 'bankgiro');

  // Yearly payments ending `lastDaysAgo` days ago, starting `years` years before.
  const yearly = async (member, types, lastDaysAgo, years) => {
    for (let year = years; year >= 0; year -= 1) {
      const offset = -(lastDaysAgo + year * 365 + random.int(-10, 20));
      await pay(member, random.pick(types), { at: days(Math.min(offset, -1)), via: via() });
    }
  };

  const bulk = [];
  let bulkCount = 0;
  let invitedChild = false;
  while (bulkCount < BULK_MEMBERS) {
    const kind = pickProfile();
    const person = people.person();
    const liabilityState = random.chance(0.06) ? 'none' : random.chance(0.12) ? 'outdated' : 'current';
    const member = await makeMember({
      mid: nextMid(),
      name: person.name,
      email: person.email,
      mobile: person.mobile,
      birthyear: person.birthyear,
      gender: random.chance(0.1) ? 'undisclosed' : person.gender,
      ...liabilityFor(liabilityState),
      registered: kind !== 'unpaid' || random.chance(0.5),
      ...(kind === 'excluded' ? { excluded: true } : {}),
    });
    bulkCount += 1;
    const years = random.int(0, 2);
    const recent = random.int(5, 330);
    if (kind === 'base') await yearly(member, ['memberBase', 'memberBase', 'memberBase', 'memberDiscountedBase'], recent, years);
    if (kind === 'lab' || kind === 'excluded') await yearly(member, ['memberLab', 'memberLab', 'memberDiscountedLab'], recent, years);
    if (kind === 'quarterly') {
      await pay(member, 'memberBase', { at: days(-random.int(100, 300)), via: via() });
      await pay(member, 'memberQuarterlyLab', { at: days(-random.int(5, 85)), via: 'swish' });
    }
    if (kind === 'expired') await yearly(member, ['memberBase', 'memberBase', 'memberLab'], random.int(400, 1000), random.int(0, 1));
    if (kind === 'family') {
      await yearly(member, ['familyBase', 'familyLab'], recent, years);
      for (let n = random.int(1, 3); n > 0 && bulkCount < BULK_MEMBERS; n -= 1) {
        const relative = people.person({ minAge: n === 1 ? 20 : 8, maxAge: n === 1 ? 70 : 19 });
        // A child under 16 is added by name, without an email, as the app
        // does (common/server/members/family.js); the first such is invited.
        const child = now.getFullYear() - relative.birthyear < 16;
        const dependent = await makeMember({
          mid: nextMid(),
          name: `${relative.name.split(' ')[0]} ${person.name.split(' ')[1]}`,
          ...(child ? { addedBy: { payerId: member._id, at: days(-random.int(10, 200)) } } : { email: relative.email }),
          mobile: relative.mobile,
          birthyear: relative.birthyear,
          ...liabilityFor('current'),
        });
        bulk.push(await joinFamily(dependent, member));
        if (child && !invitedChild) {
          invitedChild = true;
          await Invites.insertAsync({ email: relative.email, infamily: member._id, memberId: dependent._id });
        }
        bulkCount += 1;
      }
    }
    bulk.push(await Members.findOneAsync(member._id));
  }
  // A few bulk members can log in too, as the app would have it; most of
  // them have used the app lately, some never.
  for (const member of random.shuffle(bulk.filter((m) => m.email)).slice(0, 20)) {
    const userId = await makeUser({ email: member.email, password: PASSWORD });
    if (random.chance(0.8)) {
      await Meteor.users.updateAsync(userId, { $set: { lastSeenAt: days(-random.int(0, 120)) } });
    }
  }
  log(`${bulk.length} other members`);

  // One person, two accounts: Maja's paid membership is on member@, and she
  // signed up again as maja.ny@ without paying. Merge maja.ny@ into member@
  // (or the other way) on the account page in admin, or ask from maja.ny@'s
  // My account → Email addresses by adding member@example.org. Maja's account
  // also has a second, verified address.
  await makeMember({ mid: nextMid(), name: 'Maja Medlem', email: 'maja.ny@example.org' });
  await makeUser({ email: 'maja.ny@example.org', password: PASSWORD });
  await Meteor.users.updateAsync(loginUserIds.member, { $push: { emails: { address: 'maja.jobb@example.org', verified: true } } });

  const allMembers = await Members.find().fetchAsync();
  const isActive = (m) => m.member && m.member > now && !m.excluded;
  const hasLab = (m) => m.lab && m.lab > now && !m.excluded;
  const active = allMembers.filter(isActive);
  const labMembers = allMembers.filter(hasLab);

  // --- Messages: a welcome and a confirmation for members who paid -----------
  // Only to those with an email: a family member may have none.
  for (const member of allMembers.filter((m) => m.member && m.email)) {
    const sent = days(-random.int(1, 900));
    await Messages.insertAsync({
      template: welcomeTemplate, member: member._id, type: 'welcome', to: member.email,
      subject: 'Välkommen till Uppsala Makerspace', senddate: sent,
      messagetext: `Hej ${member.name}!\n\nVälkommen som medlem. Ditt medlemsnummer är ${member.mid}.`,
    });
    if (random.chance(0.6)) {
      await Messages.insertAsync({
        template: confirmationTemplate, member: member._id, type: 'confirmation', to: member.email,
        subject: 'Tack för din betalning', senddate: new Date(sent.getTime() + DAY_MS),
        messagetext: `Hej ${member.name}!\n\nVi har tagit emot din betalning.`,
      });
    }
  }
  for (const member of allMembers.filter((m) => m.member && m.email && m.member < now).slice(0, 25)) {
    await Messages.insertAsync({
      template: reminderTemplate, member: member._id, type: 'reminder', to: member.email,
      subject: 'Dags att förnya ditt medlemskap', senddate: new Date(member.member.getTime() - 14 * DAY_MS),
      messagetext: `Hej ${member.name}!\n\nDitt medlemskap går ut snart. Förnya i appen.`,
    });
  }

  // --- Spaces, workshops and groups ---------------------------------------
  const space = (spaceId, floor, sv, en) => Spaces.insertAsync({ spaceId, floor, name: { sv, en }, createdAt: days(-700) });
  const spaces = {
    wood: await space('woodworkshop', 'floor1', 'Träverkstaden', 'Wood workshop'),
    metal: await space('metalworkshop', 'floor1', 'Metallverkstaden', 'Metal workshop'),
    print: await space('3dworkshop', 'floor1', '3D-verkstaden', '3D workshop'),
    big: await space('bigroom', 'floor1', 'Stora rummet', 'Big room'),
    electronics: await space('electronics_workshop', 'floor2', 'Elektronikverkstaden', 'Electronics workshop'),
    ceramics: await space('ceramics_workshop', 'floor2', 'Keramikverkstaden', 'Ceramics workshop'),
    textiles: await space('textiles_workshop', 'floor2', 'Textilverkstaden', 'Textile workshop'),
  };
  // The toilets, each a space of its own, for the routine that cleans one.
  const toiletSpaces = [];
  for (const n of [1, 2, 3, 4, 5]) {
    toiletSpaces.push(await space(`toilet${n}`, n <= 3 ? 'floor1' : 'floor2', `Toalett ${n}`, `Toilet ${n}`));
  }

  const pickMembers = (pool, count, exclude = []) =>
    random.shuffle(pool.filter((m) => !exclude.includes(m._id))).slice(0, count);

  const groupWithMembers = async (fields, { members, pending = [] }) => {
    const groupId = await Groups.insertAsync({ createdAt: days(-600), ...fields });
    for (const member of members) {
      await GroupMemberships.insertAsync({
        groupId, memberId: member._id, state: 'active',
        requestedAt: days(-random.int(30, 600)), approvedAt: days(-random.int(1, 29)), approvedBy: '__system__',
      });
    }
    for (const member of pending) {
      await GroupMemberships.insertAsync({ groupId, memberId: member._id, state: 'pending', requestedAt: days(-random.int(1, 10)) });
    }
    return groupId;
  };

  // The website's categories: the kinds of activity first, then the
  // subjects that workshops, groups and activities share.
  const courses = await makeCategory('Kurs och introduktion', 'Course and introduction', 1);
  const social = await makeCategory('Socialt', 'Social', 2);
  await makeCategory('Öppet hus', 'Open house', 3);
  const crafts = await makeCategory('Hantverk', 'Crafts', 4);
  const fabrication = await makeCategory('Digital tillverkning', 'Digital fabrication', 5);
  const electronics = await makeCategory('Elektronik', 'Electronics', 6);

  const workshopDefinitions = [
    { key: 'wood', sv: 'Träverkstaden', en: 'Wood workshop', status: 'established', categoryIds: [crafts] },
    { key: 'metal', sv: 'Metallverkstaden', en: 'Metal workshop', status: 'established', categoryIds: [crafts] },
    { key: 'print', sv: '3D-verkstaden', en: '3D workshop', status: 'established', categoryIds: [fabrication] },
    { key: 'electronics', sv: 'Elektronikverkstaden', en: 'Electronics workshop', status: 'established', categoryIds: [electronics, fabrication] },
    { key: 'ceramics', sv: 'Keramikverkstaden', en: 'Ceramics workshop', status: 'trial', categoryIds: [crafts] },
    { key: 'textiles', sv: 'Textilverkstaden', en: 'Textile workshop', status: 'forming', categoryIds: [crafts] },
  ];
  const workshops = {};
  const steeringGroups = {};
  for (const definition of workshopDefinitions) {
    const isWood = definition.key === 'wood';
    const responsible = isWood ? personas.groupLeader : pickMembers(labMembers, 1)[0];
    const members = isWood
      ? [personas.groupLeader, personas.steering, ...pickMembers(labMembers, 4, [personas.groupLeader._id, personas.steering._id])]
      : [responsible, ...pickMembers(labMembers, random.int(2, 5), [responsible._id])];
    const groupId = await groupWithMembers({
      name: { sv: `Styrgrupp ${definition.sv}`, en: `${definition.en} steering group` },
      type: 'steering', responsibleMemberId: responsible._id,
      joinPolicy: 'request-responsible', allowJoinRequests: true,
      primarySpaceId: spaces[definition.key],
    }, { members, pending: pickMembers(active, isWood ? 2 : random.int(0, 1), members.map((m) => m._id)) });
    steeringGroups[definition.key] = groupId;
    workshops[definition.key] = await Workshops.insertAsync({
      name: { sv: definition.sv, en: definition.en },
      categoryIds: definition.categoryIds,
      description: {
        sv: `${definition.sv} är öppen för alla labbmedlemmar som gått introduktionen.`,
        en: `The ${definition.en.toLowerCase()} is open to all lab members who have taken the introduction.`,
      },
      kind: 'workshop', status: definition.status, groupId, primarySpaceId: spaces[definition.key],
      createdAt: days(-700),
    });
  }
  const retroGroup = await groupWithMembers({
    name: { sv: 'Retrodatorer', en: 'Retro computers' }, type: 'steering',
    joinPolicy: 'open', allowJoinRequests: true,
  }, { members: pickMembers(active, 6) });
  workshops.retro = await Workshops.insertAsync({
    name: { sv: 'Retrodatorer', en: 'Retro computers' }, kind: 'areaOfInterest', status: 'established', categoryIds: [electronics],
    groupId: retroGroup, primarySpaceId: spaces.big, createdAt: days(-500),
  });
  const laserGroup = await groupWithMembers({
    name: { sv: 'Laseransvariga', en: 'Laser keepers' }, type: 'responsibility',
    parentGroupId: steeringGroups.wood, responsibleMemberId: personas.steering._id,
    joinPolicy: 'request-responsible', allowJoinRequests: true, categoryIds: [fabrication],
    // Full: three keepers of at most three.
    maxMembers: 3,
  }, { members: [personas.steering, ...pickMembers(labMembers, 2, [personas.steering._id])] });
  const financeGroup = await groupWithMembers({
    name: { sv: 'Ekonomigruppen', en: 'Finance group' }, type: 'function',
    responsibleMemberId: personas.treasurer._id, joinPolicy: 'request-responsible', allowJoinRequests: false,
  }, { members: [personas.treasurer, personas.board] });
  const premisesGroup = await groupWithMembers({
    name: { sv: 'Lokalgruppen', en: 'Premises group' }, type: 'function',
    joinPolicy: 'request-any', allowJoinRequests: true,
    // Looking for members: five of at least eight.
    minMembers: 8,
  }, { members: pickMembers(active, 5), pending: pickMembers(active, 1) });
  log(`${Object.keys(workshops).length} workshops and areas of interest`);

  // --- Certificates and attestations --------------------------------------
  const certificate = (fields) => Certificates.insertAsync(fields);
  const intro = await certificate({
    name: { sv: 'Introduktion', en: 'Introduction' },
    description: { sv: 'Grundläggande säkerhet och rutiner i lokalen.', en: 'Basic safety and routines.' },
    mandatory: true, certifierRole: 'board',
  });
  const laser = await certificate({
    name: { sv: 'Laserskärare', en: 'Laser cutter' }, workshopId: workshops.wood,
    description: { sv: 'Får använda laserskäraren på egen hand.', en: 'May use the laser cutter unsupervised.' },
    prerequisites: [intro], certifiers: [personas.steering._id, personas.groupLeader._id], defaultValidityDays: 730,
    machines: ['laser1'], machineRole: 'user',
  });
  const welding = await certificate({
    name: { sv: 'Svetsning', en: 'Welding' }, workshopId: workshops.metal,
    prerequisites: [intro], certifiers: pickMembers(labMembers, 2).map((m) => m._id), defaultValidityDays: 730,
    machines: ['svets1', 'svets2'], machineRole: 'user',
  });
  const kiln = await certificate({
    name: { sv: 'Keramikugn', en: 'Ceramics kiln' }, workshopId: workshops.ceramics,
    prerequisites: [intro], certifiers: pickMembers(labMembers, 1).map((m) => m._id),
    machines: ['ugn1'], machineRole: 'admin',
  });
  // A pending request has no certifier yet: that is what makes it pending.
  const attest = (certificateId, member, { start, end, certifierId = '__system__', pending = false } = {}) =>
    Attestations.insertAsync({
      certificateId, memberId: member._id,
      startDate: start || days(-random.int(20, 700)),
      ...(end ? { endDate: end } : {}),
      ...(pending ? { attempt: 1 } : { certifierId, confirmedAt: start || days(-random.int(20, 700)) }),
    });
  const introduced = labMembers.filter(() => random.chance(0.85));
  for (const member of [...introduced, personas.member, personas.steering, personas.groupLeader]) {
    await attest(intro, member);
  }
  for (const member of [personas.member, personas.steering, ...pickMembers(introduced, 18)]) {
    await attest(laser, member, { certifierId: personas.steering._id, end: days(random.int(-60, 600)) });
  }
  for (const member of pickMembers(introduced, 10)) await attest(welding, member, { end: days(random.int(30, 600)) });
  for (const member of pickMembers(introduced, 6)) await attest(kiln, member);
  await attest(laser, personas.base, { start: days(-1), pending: true });
  // RFID tags for the lab members and the personas, for the exports of the
  // machines (GET /api/certificates/rfid). Counted, not random, so the rest of
  // the seed draws the same numbers.
  const tagged = [...labMembers, personas.member, personas.steering, personas.groupLeader];
  for (const [i, member] of tagged.entries()) {
    await Members.updateAsync(member._id, { $set: { rfid: formatRfid((0x04a10000 + i).toString(16).padStart(8, '0')) } });
  }

  // --- Activities and events ----------------------------------------------
  // The wood workshop's introduction every other week, with events behind and
  // ahead, one of them cancelled; a craft fika of the premises group; the
  // association's open evening; and a free-standing cleaning day.
  const at = (n, hour, minute = 0) => {
    const d = days(n);
    d.setHours(hour, minute, 0, 0);
    return d;
  };
  const premisesMembers = (await GroupMemberships.find({ groupId: premisesGroup, state: 'active' }).fetchAsync()).map((m) => m.memberId);
  const woodIntro = {
    name: { sv: 'Introduktion träverkstaden', en: 'Wood workshop introduction' },
    description: {
      sv: 'Säkerhet, maskiner och rutiner i träverkstaden. Efter introduktionen får du använda verkstadens handmaskiner.',
      en: 'Safety, machines and routines in the wood workshop. After it you may use the workshop’s hand tools.',
    },
    groupId: steeringGroups.wood, workshopId: workshops.wood, spaceId: spaces.wood, categoryId: courses, language: 'svOrEn',
    durationMinutes: 120, startsAt: '18:00', endsAt: '20:00', participants: 'members', published: true, hostsPublished: true, slackChannel: '#traverkstaden',
    // Held by those who run the workshop, not by every member of the group.
    eventBookers: 'activityEditors',
    // Six seats, a queue, and checking in the day before (the default window).
    registration: 'required', maxSeats: 6, queueAllowed: true, checkIn: 'default',
  };
  woodIntro._id = await makeActivity({ ...woodIntro, createdAt: days(-200) });
  // Past ones attended (attendance closed), the next one full with a queue,
  // the one after with a couple signed up.
  const participants = (count, exclude = []) => pickMembers(labMembers, count, [personas.member._id, personas.base._id, ...exclude]);
  const woodIntroEvents = {};
  for (const n of [-42, -28, -14, 0, 14, 28, 42]) {
    const start = at(n + 3, 18);
    const eventId = woodIntroEvents[n] = await makeEvent({
      activity: woodIntro, start, hostMemberIds: [personas.groupLeader._id, ...(n % 28 === 0 ? [personas.steering._id] : [])],
      ...(n === 28 ? { status: 'cancelled' } : {}), createdAt: days(n - 20),
      // One of them decided for English, for those who signed up.
      ...(n === 42 ? { language: 'en' } : {}),
      ...(n < 0 ? { attendanceClosedAt: new Date(start.getTime() + 3 * 3600000) } : {}),
    });
    const signedUp = (offset) => days(n - offset);
    if (n < 0) {
      for (const [i, member] of participants(6).entries()) {
        await makeRegistration(eventId, member._id, { state: i < 5 ? 'attended' : 'noShow', at: signedUp(10 + i) });
      }
    } else if (n === 0) {
      await makeRegistration(eventId, personas.member._id, { at: signedUp(12) });
      for (const [i, member] of participants(5).entries()) await makeRegistration(eventId, member._id, { at: signedUp(11 - i) });
      await makeRegistration(eventId, personas.base._id, { state: 'queued', at: signedUp(4) });
      for (const member of participants(1)) await makeRegistration(eventId, member._id, { state: 'queued', at: signedUp(3) });
    } else if (n === 14) {
      for (const member of participants(2)) await makeRegistration(eventId, member._id, { at: signedUp(2) });
    }
  }
  const fika = {
    name: { sv: 'Pysselfika', en: 'Craft fika' },
    description: { sv: 'Ta med ett projekt och fika med andra medlemmar.', en: 'Bring a project and have fika with other members.' },
    groupId: premisesGroup, spaceId: spaces.big, categoryId: social, language: 'svAndEn', durationMinutes: 180, startsAt: '14:00', endsAt: '17:00', participants: 'anyone', published: true, hostsPublished: true,
    // Signing up is possible, so that the hosts know roughly how many come.
    registration: 'optional',
  };
  fika._id = await makeActivity({ ...fika, createdAt: days(-90) });
  for (const n of [-21, 7, 35]) {
    await makeEvent({ activity: fika, start: at(n + 5, 14), hostMemberIds: premisesMembers.slice(0, 1), createdAt: days(n - 14) });
  }
  // A one-off fika with its own name and a longer time.
  await makeEvent({ activity: fika, name: { sv: 'Julpyssel', en: 'Christmas crafts' }, start: at(50, 13), durationMinutes: 240, createdAt: days(-3) });
  const openEvening = {
    name: { sv: 'Öppet hus', en: 'Open house' },
    description: { sv: 'Kom och se lokalen och träffa medlemmar.', en: 'Come and see the premises and meet members.' },
    spaceId: spaces.big, durationMinutes: 150, participants: 'anyone', published: true,
  };
  openEvening._id = await makeActivity({ ...openEvening, createdAt: days(-300) });
  await makeEvent({ activity: openEvening, start: at(-60, 18), hostMemberIds: [personas.board._id], createdAt: days(-80) });
  await makeEvent({ activity: openEvening, start: at(18, 18), hostMemberIds: [personas.board._id], createdAt: days(-5) });
  // The laser cutter's introduction gives its certificate, by the laser
  // keepers' certifiers to those who came: base, who has asked for it, is
  // signed up. It names no workshop: it is at the wood workshop, that of the
  // steering group its group is under.
  const laserIntro = {
    name: { sv: 'Laserintroduktion', en: 'Laser cutter introduction' },
    description: { sv: 'Gå igenom laserskäraren med en av de laseransvariga, som ger dig intyget efteråt.', en: 'Go through the laser cutter with one of its keepers, who gives you the certificate afterwards.' },
    groupId: laserGroup, spaceId: spaces.wood, categoryId: courses, durationMinutes: 90,
    participants: 'members', published: true, registration: 'required', maxSeats: 4, requiredCertificateId: intro,
    targetCertificateId: laser,
  };
  laserIntro._id = await makeActivity({ ...laserIntro, createdAt: days(-30) });
  const laserEvent = await makeEvent({ activity: laserIntro, start: at(6, 18), hostMemberIds: [personas.steering._id], createdAt: days(-10) });
  await makeRegistration(laserEvent, personas.base._id, { at: days(-1) });
  // An evening at the CNC mill, for lab members only: base, without lab, may not sign up.
  const millEvening = {
    name: { sv: 'CNC-kväll', en: 'CNC evening' },
    description: { sv: 'Fräsa egna projekt med hjälp av fräsansvariga. Kräver labbmedlemskap.', en: 'Mill your own projects with help from the mill keepers. Lab membership required.' },
    groupId: steeringGroups.metal, workshopId: workshops.metal, categoryId: courses, durationMinutes: 180,
    participants: 'lab', published: true, registration: 'required', maxSeats: 6,
  };
  millEvening._id = await makeActivity({ ...millEvening, createdAt: days(-20) });
  await makeEvent({ activity: millEvening, start: at(9, 18), createdAt: days(-6) });
  const weldingCourse = await makeActivity({
    name: { sv: 'Svetskurs', en: 'Welding course' }, groupId: steeringGroups.metal, workshopId: workshops.metal,
    categoryId: courses, durationMinutes: 240, published: false, createdAt: days(-10),
  });
  // Not planned yet, but wanted: those interested are told of its first event.
  await makeInterest(weldingCourse, personas.member._id, days(-5));
  for (const member of pickMembers(active, 6, [personas.member._id])) await makeInterest(weldingCourse, member._id, days(-random.int(1, 9)));
  await makeEvent({
    name: { sv: 'Städdag', en: 'Cleaning day' }, groupId: premisesGroup, spaceId: spaces.big,
    description: { sv: 'Vi städar lokalen tillsammans. Fika bjuds på.' }, participants: 'anyone', published: true, hostsPublished: true,
    start: at(24, 10), durationMinutes: 300, hostMemberIds: premisesMembers.slice(0, 2), createdAt: days(-7),
  });
  log('4 activities and their events');

  // --- Att göra: routines and tasks ------------------------------------------
  // The wood workshop's routines, one kept by the laser keepers and asking
  // for their certificate, and the premises group's; tasks in every step:
  // open, taken, to be confirmed (one returned once), proposed (one of no
  // group, for the board), drafts, closed, and a month of done ones.
  // Shown at the wood workshop through their groups, which belong to it.
  const wood = { groupId: steeringGroups.wood, spaceId: spaces.wood };
  const leader = personas.groupLeader._id;
  const maja = personas.member._id;
  const routine = async (fields) => ({ ...fields, _id: await makeRoutine(fields) });
  const sawdust = await routine({
    ...wood, name: 'Tömma spånsugen', estimate: '15m', level: 'anyone',
    instruction: 'Spånsugen står vid bandsågen. Töm säcken när den är mer än halvfull.',
    checklist: ['Stäng av spånsugen', 'Knyt ihop och lyft ur säcken', 'Sätt i en ny säck (hyllan bredvid)', 'Bär den fulla säcken till containern'],
    createdByMemberId: leader, createdAt: days(-120),
  });
  const sweep = await routine({
    ...wood, name: 'Sopa golvet', estimate: '15m', level: 'anyone',
    instruction: 'Sopa golvet i hela träverkstaden och töm sopskyffeln i brännbart.',
    checklist: ['Sopa under hyvelbänkarna', 'Sopa runt maskinerna', 'Töm i brännbart'],
    createdByMemberId: leader, createdAt: days(-120),
  });
  const sandpaper = await routine({
    ...wood, name: 'Inventera slippapper', estimate: '30m', level: 'experienced', confirmation: 'after', resultPhoto: 'optional',
    instruction: 'Räkna slippapperet per kornstorlek och köp in det som är slut. Spara kvittot.',
    doneMeans: 'Minst ett paket av varje kornstorlek i lådan, och kvittot uppladdat som utlägg.',
    createdByMemberId: leader, createdAt: days(-90),
  });
  const lens = await routine({
    groupId: laserGroup, spaceId: spaces.wood, name: 'Rengöra laserns lins och speglar',
    estimate: '30m', level: 'experienced', requiredCertificateId: laser, resultPhoto: 'required',
    instruction: 'Rengör linsen och de tre speglarna med linsduk och isopropanol enligt manualen i pärmen.',
    doneMeans: 'Inga fläckar på linsen, och ett foto av linsen i loggen.',
    createdByMemberId: personas.steering._id, createdAt: days(-60),
  });
  const trash = await routine({
    groupId: premisesGroup, spaceId: spaces.big, name: 'Gå ut med soporna', estimate: '5m', level: 'anyone',
    instruction: 'Töm soporna i köket och i stora rummet och bär ut dem till soprummet.',
    checklist: ['Köket', 'Stora rummet', 'Sätt i nya påsar'],
    createdByMemberId: premisesMembers[0], createdAt: days(-150),
  });
  const paper = await routine({
    groupId: premisesGroup, name: 'Fylla på papper på toaletterna', estimate: '5m', level: 'anyone',
    instruction: 'Toalettpapper och pappershanddukar finns i förrådet vid entrén.',
    checklist: ['Toalettpapper', 'Pappershanddukar'],
    createdByMemberId: premisesMembers[0], createdAt: days(-150),
  });
  // With choices: a toilet at a time (spaces), and the sewing machines (free choices).
  const toilets = await routine({
    groupId: premisesGroup, name: 'Städa en toalett', estimate: '15m', level: 'anyone',
    instruction: 'Städmaterial finns i städskåpet vid entrén. Välj vilken toalett du städar.',
    checklist: ['Torka av handfat och kranar', 'Rengör toalettstolen', 'Fyll på papper och tvål', 'Moppa golvet'],
    choices: toiletSpaces.map((spaceId, i) => ({ key: `wc${i + 1}`, spaceId })),
    createdByMemberId: premisesMembers[0], createdAt: days(-100),
  });
  const sewing = await routine({
    groupId: steeringGroups.textiles, spaceId: spaces.textiles, name: 'Översyn av symaskin', estimate: '30m', level: 'experienced',
    instruction: 'Rengör från ludd, olja enligt manualen och provsy på en tygbit.',
    doneMeans: 'Maskinen syr jämna stygn och är fri från ludd under stygnplåten.',
    choices: [{ key: 'brother1', label: 'Brother 1' }, { key: 'brother2', label: 'Brother 2' }, { key: 'husqvarna', label: 'Husqvarna' }, { key: 'overlock', label: 'Overlocken' }],
    createdByMemberId: personas.steering._id, createdAt: days(-80),
  });
  await makeRoutine({
    groupId: premisesGroup, name: 'Tömma kaffesumpen', estimate: '5m', level: 'anyone', status: 'archived',
    instruction: 'Töm kaffesumpen i komposten.', checklist: ['Töm', 'Skölj'],
    createdByMemberId: premisesMembers[0], createdAt: days(-300),
    log: [['published', premisesMembers[0], days(-300)], ['archived', premisesMembers[0], days(-40), 'Vi har ingen kompost längre.']],
  });
  await makeRoutine({
    ...wood, name: 'Olja hyvelbänkarna', estimate: '1h', level: 'experienced', status: 'proposed',
    instruction: 'Slipa lätt och olja bänkskivorna med linolja.', doneMeans: 'Alla fyra bänkskivor oljade och torra.',
    createdByMemberId: maja, createdAt: days(-4),
  });
  await makeRoutine({
    name: 'Avkalka kaffebryggaren', estimate: '15m', level: 'anyone', status: 'draft',
    instruction: 'Kör en kanna med avkalkningsmedel och sedan två med vatten.',
    createdByMemberId: maja, createdAt: days(-2),
  });

  // A month of done tasks of the routines, by members at random.
  const doers = pickMembers(active, 12);
  let doneCount = 0;
  for (let n = -40; n <= -1; n += 1) {
    for (const r of [sawdust, sweep, trash, paper]) {
      if (random.int(0, 3) !== 0) continue;
      const doneAt = at(n, random.int(12, 21), random.int(0, 59));
      const doer = doers[random.int(0, doers.length - 1)]._id;
      await makeTask({
        routine: r, status: 'done', createdByMemberId: doer, createdAt: doneAt, doneBy: doer, doneAt,
        log: [['done', doer, doneAt, random.int(0, 4) === 0 ? 'Var nästan full.' : undefined]],
      });
      doneCount += 1;
    }
  }
  // The toilets and sewing machines, done one or two at a time.
  for (let n = -30; n <= -1; n += 3) {
    const doer = doers[random.int(0, doers.length - 1)]._id;
    const doneAt = at(n, random.int(12, 21), random.int(0, 59));
    const first = random.int(1, 5);
    const keys = random.int(0, 2) === 0 ? [`wc${first}`, `wc${(first % 5) + 1}`] : [`wc${first}`];
    await makeTask({ routine: toilets, status: 'done', createdByMemberId: doer, createdAt: doneAt, doneBy: doer, doneAt, choiceKeys: keys, log: [['done', doer, doneAt]] });
    doneCount += 1;
  }
  await makeTask({
    routine: sewing, status: 'done', createdByMemberId: personas.steering._id, createdAt: days(-12), doneBy: personas.steering._id, doneAt: days(-12),
    choiceKeys: ['brother1', 'husqvarna'], log: [['done', personas.steering._id, days(-12), 'Husqvarnan behöver en ny nål snart.']],
  });
  // Under way: toilet 3 posted for anyone, toilet 4 taken by Maja.
  await makeTask({
    routine: toilets, status: 'open', createdByMemberId: premisesMembers[0], createdAt: days(-1), choiceKeys: ['wc3'],
    log: [['published', premisesMembers[0], days(-1), 'Någon har spillt färg på golvet.']],
  });
  await makeTask({
    routine: toilets, status: 'inProgress', createdByMemberId: maja, createdAt: days(0), takenBy: maja, choiceKeys: ['wc4'],
    log: [['took', maja, days(0)]],
  });

  // One of Maja's own, done this week.
  await makeTask({ routine: sweep, status: 'done', createdByMemberId: maja, createdAt: days(-2), doneBy: maja, doneAt: days(-2), log: [['done', maja, days(-2)]] });

  // Open: of their own, one an extra sweep before the open house.
  await makeTask({
    groupId: premisesGroup, spaceId: spaces.big, name: 'Byta lampa i entrén', estimate: '30m', level: 'anyone',
    instruction: 'Lysröret ovanför ytterdörren har gått. Nya rör finns i förrådet; stegen står i stora rummet.',
    checklist: ['Hämta stegen', 'Byt röret', 'Lämna det gamla i elavfallet'],
    status: 'open', createdByMemberId: premisesMembers[0], createdAt: days(-6),
    log: [['published', premisesMembers[0], days(-6)]],
  });
  await makeTask({
    ...wood, name: 'Bygga ny hylla för virke', estimate: 'days', level: 'own', confirmation: 'after', resultPhoto: 'required',
    instruction: 'Virkesstället vid väggen räcker inte. Bygg en hylla för spill och kortare bitar.',
    doneMeans: 'En hylla som tål virket, fäst i väggen, med plats för spillbitar under 1 meter.',
    contactMemberId: leader,
    status: 'open', createdByMemberId: leader, createdAt: days(-14),
    log: [['published', leader, days(-14)]],
  });
  await makeTask({
    ...wood, name: 'Sopa inför öppet hus', estimate: '15m', level: 'anyone',
    instruction: 'Öppet hus på lördag: sopa hela träverkstaden och torka av hyvelbänkarna.',
    status: 'open', createdByMemberId: leader, createdAt: days(-1),
    log: [['published', leader, days(-1)]],
  });

  // In progress: Maja has taken the sandpaper (the routine is locked meanwhile),
  // someone else is mending the band saw.
  await makeTask({
    routine: sandpaper, status: 'inProgress', createdByMemberId: maja, createdAt: days(-2), takenBy: maja,
    log: [['took', maja, days(-2)], ['comment', maja, days(-1), 'Beställt 120-korn, väntar på leverans.']],
  });
  const mender = doers[0]._id;
  await makeTask({
    ...wood, name: 'Laga bandsågens bord', estimate: 'halfDay', level: 'own', confirmation: 'after',
    instruction: 'Bordet på bandsågen glappar. Ta reda på varför och laga det.',
    doneMeans: 'Bordet sitter fast och går att vinkla och låsa igen.', contactMemberId: leader,
    status: 'inProgress', createdByMemberId: leader, createdAt: days(-10), takenBy: mender, takenAt: days(-8),
    log: [['published', leader, days(-10)], ['took', mender, days(-8)]],
  });

  // Shared: one has taken it and another helps; others may help too.
  const sorter = doers[2]._id;
  const helper = doers[3]._id;
  await makeTask({
    ...wood, name: 'Sortera virkesförrådet', estimate: 'day', level: 'anyone', sharing: 'shared',
    instruction: 'Sortera virket efter sort och längd, och lägg spillbitar i spillådan.',
    doneMeans: 'Hyllorna är märkta och virket ligger där märkningen säger.', contactMemberId: leader,
    status: 'inProgress', createdByMemberId: leader, createdAt: days(-6), takenBy: sorter, takenAt: days(-4), helpers: [helper],
    log: [
      ['published', leader, days(-6)],
      ['took', sorter, days(-4)],
      ['helped', helper, days(-3)],
      ['comment', helper, days(-3), 'Jag tar ek och bok, du tar furu.'],
    ],
  });

  // To be confirmed: one returned once for a receipt, then done again.
  const anna = doers[1]._id;
  await makeTask({
    ...wood, name: 'Köpa in slippapper', estimate: '1h', level: 'experienced', confirmation: 'after',
    instruction: 'Köp slippapper i korn 80, 120 och 240.', doneMeans: 'Papperet i lådan och kvittot uppladdat.',
    status: 'toConfirm', createdByMemberId: leader, createdAt: days(-9), takenBy: anna, takenAt: days(-8), doneBy: anna, doneAt: days(-3),
    log: [
      ['published', leader, days(-9)],
      ['took', anna, days(-8)],
      ['completed', anna, days(-6), 'Slut på 120-korn, köpte två paket.'],
      ['returned', personas.steering._id, days(-5), 'Kvittot saknas.'],
      ['comment', anna, days(-3), 'Kvittot uppladdat.'],
      ['completed', anna, days(-3)],
    ],
  });
  await makeTask({
    routine: lens, status: 'toConfirm', createdByMemberId: personas.steering._id, createdAt: days(-3),
    takenBy: personas.steering._id, doneBy: personas.steering._id, doneAt: days(-1),
    log: [['took', personas.steering._id, days(-3)], ['completed', personas.steering._id, days(-1), 'Linsen var ganska smutsig.']],
  });

  // Proposed: one to the wood workshop by someone who wants to do it, one of no group.
  await makeTask({
    ...wood, name: 'Märka upp alla tvingar', estimate: '1h', level: 'anyone', selfAssign: true,
    instruction: 'Märk tvingarna med föreningens namn så att de inte försvinner.',
    checklist: ['Köp märkpenna', 'Märk alla tvingar', 'Häng tillbaka dem på väggen'],
    status: 'proposed', createdByMemberId: personas.base._id, createdAt: days(-3),
    log: [['proposed', personas.base._id, days(-3)]],
  });
  await makeTask({
    name: 'Ordna en byteshylla', estimate: '2h', level: 'experienced',
    instruction: 'En hylla där man kan lämna och ta material och prylar man inte behöver.',
    doneMeans: 'En märkt hylla med en skylt om vad som gäller.',
    status: 'proposed', createdByMemberId: maja, createdAt: days(-5),
    log: [['proposed', maja, days(-5)]],
  });

  // A draft of Maja's, and a task closed as no longer needed.
  await makeTask({
    name: 'Fixa lådan med kablar', estimate: '30m', level: 'anyone',
    instruction: 'Sortera kablarna i lådan under elbänken.', status: 'draft', createdByMemberId: maja, createdAt: days(-1),
    log: [['created', maja, days(-1)]],
  });
  await makeTask({
    groupId: premisesGroup, name: 'Laga kylskåpets dörr', estimate: '1h', level: 'experienced',
    instruction: 'Kylskåpsdörren stänger inte ordentligt.', doneMeans: 'Dörren sluter tätt.',
    status: 'closed', createdByMemberId: premisesMembers[0], createdAt: days(-30),
    log: [['published', premisesMembers[0], days(-30)], ['closed', premisesMembers[0], days(-20), 'Vi har fått ett nytt kylskåp.']],
  });
  log(`10 routines and ${doneCount + 15} tasks`);

  // --- Web shop and purchases ---------------------------------------------
  const storeItem = (fields) => makeStoreItem({ createdAt: days(-400), ...fields });
  const clay = await storeItem({
    code: 'lera', name: { sv: 'Lera, 10 kg', en: 'Clay, 10 kg' }, price: 150,
    requiresMembership: true, bookkeepingAccount: '3010', workshopIds: [workshops.ceramics], sortOrder: 1,
  });
  const laserTime = await storeItem({
    code: 'laser', name: { sv: 'Lasertid, 1 timme', en: 'Laser time, 1 hour' }, price: 50,
    requiresMembership: true, bookkeepingAccount: '3011', workshopIds: [workshops.wood], sortOrder: 2,
  });
  const donation = await storeItem({
    code: 'gava', name: { sv: 'Gåva', en: 'Donation' }, minPrice: 20, maxPrice: 5000,
    commentRequired: false, bookkeepingAccount: '3990', sortOrder: 3,
  });
  const items = [
    { _id: clay, code: 'lera', price: 150 },
    { _id: laserTime, code: 'laser', price: 50 },
    { _id: donation, code: 'gava' },
  ];
  for (let n = 0; n < 60; n += 1) {
    const item = random.pick(items);
    await makePurchase(random.pick(active), item, {
      at: days(-random.int(1, 500)), amount: item.price || random.pick([50, 100, 200, 500]),
    });
  }

  // Paying for the wood workshop introduction: members 100 kr, others 200, in
  // the web shop. Maja has paid for the next one, Bertil for the past one.
  const memberFee = await storeItem({
    code: 'introm', name: { sv: 'Introduktion, medlem', en: 'Introduction, member' }, price: 100,
    requiresMembership: true, bookkeepingAccount: '3012', workshopIds: [workshops.wood], sortOrder: 4,
  });
  const fee = await storeItem({
    code: 'intro', name: { sv: 'Introduktion', en: 'Introduction' }, price: 200,
    bookkeepingAccount: '3012', workshopIds: [workshops.wood], sortOrder: 5,
  });
  await Activities.updateAsync(woodIntro._id, { $set: { memberStoreItemId: memberFee, nonMemberStoreItemId: fee } });
  await makePurchase(personas.member, { _id: memberFee, code: 'introm', price: 100 }, { at: days(-1), eventId: woodIntroEvents[0] });
  await makePurchase(personas.board, { _id: memberFee, code: 'introm', price: 100 }, { at: days(-12), eventId: woodIntroEvents[-14], comment: 'Till en vän' });

  // --- Bank rows waiting to be matched --------------------------------------
  const unmatched = [
    { type: 'bankgiro', amount: PRICES.memberBase, message: 'medlemsavgift', name: 'OKÄND BETALARE' },
    { type: 'bankgiro', amount: PRICES.memberLab, message: 'labb ' + random.pick(active).name.split(' ')[1] },
    { type: 'swish', amount: PRICES.memberBase, message: 'Medlemskap', name: people.person().name, mobile: '46701234567' },
    { type: 'swish', amount: 75, message: 'kaffe', name: people.person().name, mobile: '46739876543' },
  ];
  for (const row of unmatched) {
    await Payments.insertAsync({ hash: randomHex(), date: days(-random.int(1, 14)), ...row });
  }

  // --- Expense accounts, budgets and expenses -------------------------------
  const year = now.getFullYear();
  const accounts = {};
  for (const key of ['wood', 'metal', 'print', 'ceramics']) {
    const groupId = steeringGroups[key];
    const approvers = await GroupMemberships.find({ groupId, state: 'active' }).fetchAsync();
    accounts[key] = await ExpenseAccounts.insertAsync({
      name: workshopDefinitions.find((w) => w.key === key).sv,
      explanation: 'Förbrukningsmaterial och mindre inköp till verkstaden.',
      groupIds: [groupId], approverMemberIds: approvers.slice(0, 2).map((g) => g.memberId),
      approverGroupIds: [financeGroup], createdAt: days(-600),
    });
    for (const [budgetYear, amount] of [[year - 1, 8000], [year, 10000]]) {
      await ExpenseBudgets.insertAsync({
        expenseAccountId: accounts[key], year: budgetYear, amount, setAt: new Date(budgetYear, 0, 15),
        setBy: personas.treasurer._id, createdAt: new Date(budgetYear, 0, 15),
      });
    }
  }
  const receiptSvg = (place, amount, date) => Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420" viewBox="0 0 300 420">`
    + `<rect width="300" height="420" fill="#fffef8" stroke="#ccc"/>`
    + `<text x="150" y="50" font-family="monospace" font-size="20" text-anchor="middle">${place}</text>`
    + `<text x="20" y="120" font-family="monospace" font-size="14">Datum: ${date.toISOString().substring(0, 10)}</text>`
    + `<text x="20" y="160" font-family="monospace" font-size="14">Diverse material</text>`
    + `<text x="20" y="360" font-family="monospace" font-size="18">Summa: ${amount} kr</text>`
    + `<text x="150" y="400" font-family="monospace" font-size="11" text-anchor="middle" fill="#999">DEMO</text></svg>`,
  );
  const places = ['Bauhaus', 'Clas Ohlson', 'Biltema', 'Jula', 'Kjell & Company', 'Panduro'];
  const statuses = ['pending', 'submitted', 'submitted', 'confirmed', 'confirmed', 'reimbursed', 'reimbursed', 'reimbursed', 'rejected'];
  let receiptsStored = 0;
  for (let n = 0; n < 30; n += 1) {
    const key = random.pick(Object.keys(accounts));
    const groupMembers = await GroupMemberships.find({ groupId: steeringGroups[key], state: 'active' }).fetchAsync();
    const status = random.pick(statuses);
    const date = days(-random.int(3, 300));
    const amount = random.int(49, 2400);
    const place = random.pick(places);
    let driveFileId = `demo/receipt-${n}.svg`;
    try {
      driveFileId = await uploadImage({ buffer: receiptSvg(place, amount, date), baseName: `demo-receipt-${n}`, mimeType: 'image/svg+xml', date });
      receiptsStored += 1;
    } catch (error) {
      // No receipt store configured: the expense is still there, without a picture.
    }
    const at = (offset) => new Date(date.getTime() + offset * DAY_MS);
    await Expenses.insertAsync({
      memberId: random.pick(groupMembers).memberId, type: random.chance(0.85) ? 'receipt' : 'invoice',
      driveFileId, mimeType: 'image/svg+xml', status, date, createdAt: date, amount,
      expenseAccountId: accounts[key], place, note: 'Förbrukningsmaterial',
      ...(status !== 'pending' ? { submittedAt: at(1) } : {}),
      ...(['confirmed', 'reimbursed'].includes(status) ? { confirmedAt: at(3), confirmedBy: personas.groupLeader._id } : {}),
      ...(status === 'rejected' ? { rejectedAt: at(3), rejectedBy: personas.board._id, rejectionReason: 'Kvittot går inte att läsa.' } : {}),
      ...(status === 'reimbursed' ? { reimbursedAt: at(10), reimbursedBy: personas.treasurer._id, reimbursedDate: at(10), bookkeepingAccount: '5010' } : {}),
    });
  }
  // From a member in no group with an account, agreed beforehand: one sent in
  // as general, for the board to put on an account, and one on the wood
  // workshop's account, marked for its approvers (outsideAccount).
  const outsider = personas.base._id;
  for (const [place, note, accountId] of [
    ['Jula', 'Lim till verkstaden, styrelsen sa ok', null],
    ['Bauhaus', 'Sandpapper, Gustav sa ok innan', accounts[Object.keys(accounts)[0]]],
  ]) {
    const date = days(-4);
    await Expenses.insertAsync({
      memberId: outsider, type: 'receipt', driveFileId: `demo/receipt-outside-${place}.svg`, mimeType: 'image/svg+xml',
      status: 'submitted', date, createdAt: date, submittedAt: days(-3), amount: 189, place, note, outsideAccount: true,
      ...(accountId ? { expenseAccountId: accountId } : {}),
    });
  }
  log(`32 expenses, ${receiptsStored} with a receipt picture`);

  // --- A course: the Saturday courses ---------------------------------------
  // A course (kursverksamhet) with its steering group, two of its courses on
  // Saturdays without registration, the semester under way and the last one,
  // the semester fee `lk`, and the children added by name to families enrolled:
  // some paid, one with the fee waived, one not yet paid.
  const saturdayGroup = await groupWithMembers({
    name: { sv: 'Styrgrupp lördagskurser', en: 'Saturday courses steering group' }, type: 'steering',
    joinPolicy: 'request-responsible', allowJoinRequests: true,
  }, { members: [personas.steering, ...pickMembers(active, 2, [personas.steering._id])] });
  const saturday = await Workshops.insertAsync({
    name: { sv: 'Lördagskurser', en: 'Saturday courses' }, kind: 'course', status: 'established',
    description: { sv: 'Kurser för unga på lördagar: Blender, OpenSCAD, programmering och matlagning. Man anmäler sig till terminen och går på de kurser man vill.' },
    groupId: saturdayGroup, createdAt: days(-400),
  });
  const saturdayFee = await storeItem({
    code: 'lk', name: { sv: 'Terminsavgift lördagskurser', en: 'Semester fee - saturday courses' }, price: 300,
    requiresMembership: true, bookkeepingAccount: '3013', workshopIds: [saturday], sortOrder: 6,
  });
  const lastSemester = await Semesters.insertAsync({
    courseId: saturday, name: { sv: 'HT', en: 'Autumn' }, start: days(-200), end: days(-90), storeItemId: saturdayFee, enrolmentOpen: false, createdAt: days(-230),
  });
  const thisSemester = await Semesters.insertAsync({
    courseId: saturday, name: { sv: 'VT', en: 'Spring' }, start: days(-40), end: days(60), storeItemId: saturdayFee, enrolmentOpen: true, createdAt: days(-60),
  });
  for (const [sv, en] of [['Blender', 'Blender'], ['Programmering', 'Programming']]) {
    const saturdayCourse = { name: { sv, en }, groupId: saturdayGroup, durationMinutes: 120, registration: 'none', published: true };
    saturdayCourse._id = await makeActivity({ ...saturdayCourse, createdAt: days(-300) });
    for (const offset of [-160, -130, -100, -30, -16, -2, 12, 26]) {
      await makeEvent({ activity: saturdayCourse, start: days(offset), hostMemberIds: [personas.steering._id] });
    }
  }
  const youngsters = await Members.find({ addedBy: { $exists: true } }, { limit: 6 }).fetchAsync();
  for (const [n, child] of youngsters.entries()) {
    for (const semesterId of [lastSemester, thisSemester]) {
      const fee = semesterId === lastSemester || n < 3 ? 'paid' : n === 3 ? 'waived' : 'unpaid';
      const paymentId = fee === 'paid'
        ? await makePurchase(await Members.findOneAsync(child.infamily), { _id: saturdayFee, code: 'lk', price: 300 }, {
          at: days(semesterId === lastSemester ? -195 : -35), courseSemesterId: semesterId, participantIds: [child._id],
        })
        : null;
      await CourseEnrolments.insertAsync({
        semesterId, courseId: saturday, memberId: child._id, payerMemberId: child.infamily, enrolledAt: days(semesterId === lastSemester ? -198 : -38),
        ...(paymentId ? { paymentId } : {}), ...(fee === 'waived' ? { feeWaived: true } : {}),
      });
    }
  }
  log(`the Saturday courses, ${youngsters.length} children enrolled`);

  // --- Announcements and mails ---------------------------------------------
  const sendMail = async (subject, template, sentAt) => Mails.insertAsync({
    from: 'kansliet@example.org', recipients: 'members', family: true,
    to: active.map((m) => m.email).filter(Boolean), subject, senddate: sentAt, template, formatted: true,
  });
  for (const [subjectSv, bodySv, offset] of [
    ['Nyhetsbrev våren', '# Nyheter\n\nVi har fått en ny laserskärare och keramikverkstaden har öppnat på prov.', -200],
    ['Nyhetsbrev hösten', '# Nyheter\n\nÅrsmötet hålls i mars. Välkommen på städdag i november!', -30],
  ]) {
    const sentAt = days(offset);
    const mailId = await sendMail(subjectSv, bodySv, sentAt);
    await Announcements.insertAsync({
      type: 'newsletter', subjectSv, bodySv, status: 'sent', createdAt: new Date(sentAt.getTime() - 2 * DAY_MS), sentAt, mailId,
    });
  }
  await Announcements.insertAsync({
    type: 'information', subjectSv: 'Stängt under jul', subjectEn: 'Closed over Christmas',
    bodySv: 'Lokalen är stängd 23 december till 2 januari.', bodyEn: 'The premises are closed 23 December to 2 January.',
    status: 'draft', createdAt: days(-2),
  });
  await sendMail('Påminnelse om städdag', 'Hej!\n\nGlöm inte städdagen på lördag.', days(-12));

  // --- Comments on members -------------------------------------------------
  for (const [member, text] of [
    [personas.pending, 'Betalade via Swish, väntar på att styrelsen godkänner.'],
    [personas.excluded, 'Utesluten efter styrelsebeslut. Se protokoll.'],
    [personas.family, 'Har frågat om att lägga till ett tredje barn i familjen.'],
    ...pickMembers(active, 5).map((m) => [m, 'Har lånat nyckel till förrådet.']),
  ]) {
    await Comments.insertAsync({ about: member._id, text, created: days(-random.int(1, 300)) });
  }

  // --- Door unlocks over the last year ------------------------------------
  // Each lab member comes as often as their habit says: a few several times a
  // week, most now and then, some only for a stretch of a few months (a
  // project), a few hardly ever. The member page's Activity tab charts them.
  const doors = ['outerDoor', 'upperFloor'];
  const habits = {
    frequent: { perWeek: 3, weight: 2 },
    regular: { perWeek: 1, weight: 3 },
    occasional: { perWeek: 0.3, weight: 3 },
    stretch: { perWeek: 2, weight: 1 },
    rare: { perWeek: 0.05, weight: 1 },
  };
  const habitNames = Object.entries(habits).flatMap(([name, { weight }]) => Array(weight).fill(name));
  // When in the day people come: mostly evenings, some daytime, hardly at
  // night (hour 0-23, local time). The door statistics chart it per hour.
  const hourWeights = [1, 0, 0, 0, 0, 0, 1, 2, 4, 6, 7, 7, 6, 7, 8, 10, 13, 17, 22, 24, 19, 12, 5, 2];
  const hourTotal = hourWeights.reduce((a, b) => a + b, 0);
  const pickHour = () => {
    let left = random.next() * hourTotal;
    return hourWeights.findIndex((w) => (left -= w) < 0);
  };
  for (const member of labMembers) {
    const habit = random.pick(habitNames);
    // Days ago the habit runs between: the whole year, or a stretch of two to
    // four months somewhere in it.
    const from = habit === 'stretch' ? random.int(90, 365) : 365;
    const to = habit === 'stretch' ? Math.max(0, from - random.int(60, 120)) : 0;
    const count = Math.round((habits[habit].perWeek * (from - to)) / 7);
    for (let n = 0; n < count; n += 1) {
      const timestamp = new Date(now.getTime() - (to + Math.floor(random.next() * (from - to))) * DAY_MS);
      timestamp.setHours(pickHour(), random.int(0, 59), random.int(0, 59), 0);
      if (timestamp > now) continue;
      await DoorUnlocks.insertAsync({ timestamp, door: random.chance(0.8) ? doors[0] : doors[1], memberid: member._id, method: random.chance(0.9) ? 'app' : 'danalock' });
    }
  }

  // --- Storage ---------------------------------------------------------------
  // --- The fake bank (settings "bankproxy": "fake") ------------------------
  // Deposits from the last few days, not yet in Payments: what synchronizing
  // the bank finds.
  await makeFakeBank(pickMembers(active, 4).map((member, i) => ({
    amount: [PRICES.memberBase, PRICES.memberLab, 75, PRICES.memberBase][i], date: days(-(i + 1)),
    swish: { name: member.name, mobile: `4670${String(1000000 + i)}`, message: i === 2 ? 'kaffe' : `Medlemskap ${member.name.split(' ')[0]}` },
  })));

  // --- The fake door lock (settings "lockApi": "fake") -------------------
  // Most lab members with the right end date and some door openings; a few
  // a month short, a few invited without an account yet.
  // The lock knows one by email: a child added without one has no account.
  const lockMembers = pickMembers(labMembers.filter((m) => m.email), 30, [personas.member._id, personas.discounted._id]);
  await makeFakeLock([
    { member: personas.member, visits: [1, 3, 8, 15, 30] },
    { member: personas.discounted, end: -30 },
    ...lockMembers.map((member, i) => ({
      member,
      ...(i % 10 === 3 ? { end: -31 } : {}),
      ...(i % 10 === 7 ? { account: false } : {}),
      visits: Array.from({ length: random.int(0, 25) }, () => random.int(0, 180)),
    })),
  ], { now });
  log(`${lockMembers.length + 2} members with a fake lock account`);

  // Last, so that the storage hooks see the members' final dates.
  const walls = await makeStorageWalls([
    { _id: 'demo-wall-1', name: 'Våning 1, vägg 1', floor: 'floor1', column_count: 8, row_count: 6 },
    { _id: 'demo-wall-2', name: 'Våning 1, vägg 2', floor: 'floor1', column_count: 4, row_count: 5 },
    { _id: 'demo-wall-3', name: 'Våning 2, vägg 1', floor: 'floor2', column_count: 4, row_count: 6 },
  ], { now });
  const lastPosition = walls[walls.length - 1].end;
  const positions = random.shuffle(Array.from({ length: lastPosition }, (_, i) => i + 1));
  const unitName = (position) => String(1000 + position);
  const owners = [personas.member, personas.family, personas.storage, ...pickMembers(labMembers, 40,
    [personas.member._id, personas.family._id, personas.storage._id])];
  for (const owner of owners) {
    const position = positions.pop();
    await makeStorageUnit(walls, {
      name: unitName(position), position, status: 'occupied', owner: owner._id,
      assignedAt: days(-random.int(10, 600)), now,
    });
  }
  // One expired owner with a warning, one waiting for clearance.
  const warned = personas.expired;
  const warnedPosition = positions.pop();
  await makeStorageUnit(walls, {
    name: unitName(warnedPosition), position: warnedPosition, status: 'occupied', owner: warned._id,
    assignedAt: days(-500), now,
    fields: { warning: { id: 'demo-warning', warned_at: days(-20), warned_by: '__seed__', deadline_at: days(10) } },
  });
  const clearancePosition = positions.pop();
  await makeStorageUnit(walls, {
    name: unitName(clearancePosition), position: clearancePosition, status: 'awaiting_clearance',
    owner: pickMembers(allMembers.filter((m) => m.member && m.member < now), 1)[0]._id, now,
  });
  for (const position of positions) {
    await makeStorageUnit(walls, { name: unitName(position), position, status: random.chance(0.06) ? 'unavailable' : 'available', now });
  }
  for (const owner of [personas.discounted, ...pickMembers(labMembers, 5, owners.map((o) => o._id))]) {
    await StorageRequests.insertAsync({
      owner: owner._id, request_type: 'allocation', requested_at: days(-random.int(1, 60)),
      preference: { floor: random.pick(['floor1', 'floor2']), height: random.pick(['low', 'high']) },
      request_status: 'waiting', createdAt: days(-30), updatedAt: days(-30),
    });
  }
  log(`${lastPosition} storage units, ${owners.length + 2} in use`);

  return { personas, loginUserIds };
};

/** Lines printed after seeding, so that whoever started the demo knows how to log in. */
export const demoLoginSummary = () => [
  `Admin: username "admin", password from settings (adminpassword)`,
  `All logins below use the password "${PASSWORD}":`,
  ...PERSONAS.map(({ email, roles, description }) =>
    `  ${email.padEnd(34)} ${roles?.length ? `[${roles.join(', ')}] ` : ''}${description}`),
];
