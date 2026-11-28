import assert from 'assert';
import { Activities } from '/imports/common/collections/activities';
import { Events } from '/imports/common/collections/events';
import { Payments } from '/imports/common/collections/payments';
import { initiatedPayments as InitiatedPayments } from '/imports/common/collections/initiatedPayments';
import { Members } from '/imports/common/collections/members';
import { StoreItems } from '/imports/common/collections/storeItems';
import { zonedDayAt } from '/imports/common/lib/days';
import {
  eventsForItem, checkEventForItem, paidBy, eventPayers, eventPrices, eventPaymentFor,
} from '/imports/common/server/activities/eventPayments';

// Paying for an event in the web shop: which events an item is for, who has
// paid, and what it costs. Raw inserts, as the fixtures need no checks.
const prefix = 'evpay-';
const HOUR = 3600000;
const raw = (c) => c.rawCollection();

describe('event payments', function () {
  const now = zonedDayAt(new Date(), 0, '12:00');
  const ids = {};

  before(async function () {
    await raw(StoreItems).insertMany([
      { _id: `${prefix}m`, code: 'evpaym', name: { sv: 'Medlem' }, price: 100, status: 'available', bookkeepingAccount: '1' },
      { _id: `${prefix}n`, code: 'evpayn', name: { sv: 'Övriga' }, status: 'available', bookkeepingAccount: '1' },
      { _id: `${prefix}x`, code: 'evpayx', name: { sv: 'Annan' }, price: 5, status: 'available', bookkeepingAccount: '1' },
    ]);
    await raw(Activities).insertOne({ _id: `${prefix}a`, name: { sv: 'Kurs' }, memberStoreItemId: `${prefix}m`, nonMemberStoreItemId: `${prefix}n` });
    const event = (id, start, fields = {}) => ({ _id: `${prefix}${id}`, activityId: `${prefix}a`, start, end: new Date(start.getTime() + 2 * HOUR), status: 'confirmed', ...fields });
    await raw(Events).insertMany([
      event('today', new Date(now.getTime() - HOUR)),
      event('later', new Date(now.getTime() + 4 * HOUR)),
      event('off', new Date(now.getTime() + HOUR), { status: 'cancelled' }),
      event('next', new Date(now.getTime() + 10 * 24 * HOUR)),
      event('past', new Date(now.getTime() - 3 * 24 * HOUR)),
      event('own', new Date(now.getTime() + 2 * HOUR), { memberStoreItemId: `${prefix}x` }),
    ]);
    await raw(Members).insertMany([
      { _id: `${prefix}anna`, mid: 'EP1', name: 'Anna Betalar' },
      { _id: `${prefix}bo`, mid: 'EP2', name: 'Bo Vän' },
    ]);
    await raw(Payments).insertMany([
      { _id: `${prefix}p1`, member: `${prefix}anna`, amount: 100, date: new Date(now.getTime() - 2 * HOUR), storeItem: `${prefix}m`, eventId: `${prefix}today` },
      { _id: `${prefix}p2`, member: `${prefix}bo`, amount: 100, date: new Date(now.getTime() - HOUR), storeItem: `${prefix}m`, eventId: `${prefix}today`, comment: 'För Cilla' },
    ]);
    Object.assign(ids, { m: { _id: `${prefix}m` }, n: { _id: `${prefix}n` }, x: { _id: `${prefix}x` } });
  });

  after(async function () {
    for (const c of [StoreItems, Activities, Events, Members, Payments]) await raw(c).deleteMany({ _id: { $regex: `^${prefix}` } });
  });

  it('offers the day\'s events using the item, not called off, earliest first', async function () {
    const events = await eventsForItem(ids.m, { now });
    assert.deepStrictEqual(events.map((e) => e._id), [`${prefix}today`, `${prefix}later`]);
    // The event that names another item for members still uses the activity's for others.
    assert.deepStrictEqual((await eventsForItem(ids.n, { now })).map((e) => e._id), [`${prefix}today`, `${prefix}own`, `${prefix}later`]);
  });

  it('adds the event one came from on another day, while it is still to be paid for', async function () {
    const events = await eventsForItem(ids.m, { now, eventId: `${prefix}next` });
    assert.strictEqual(events[0]._id, `${prefix}next`);
    assert.strictEqual((await eventsForItem(ids.m, { now, eventId: `${prefix}past` })).some((e) => e._id === `${prefix}past`), false);
  });

  it('checks the event a purchase is for', async function () {
    assert.strictEqual((await checkEventForItem(`${prefix}today`, ids.m, now))._id, `${prefix}today`);
    for (const [eventId, item] of [['off', ids.m], ['past', ids.m], ['own', ids.m], ['nothing', ids.m]]) {
      await assert.rejects(checkEventForItem(`${prefix}${eventId}`, item, now), /bad-event/, eventId);
    }
  });

  it('tells who has paid, and lists the payers with their comments', async function () {
    assert.deepStrictEqual([...(await paidBy([`${prefix}today`, `${prefix}later`], `${prefix}anna`))], [`${prefix}today`]);
    const payers = await eventPayers(`${prefix}today`);
    assert.deepStrictEqual(payers.map((p) => [p.name, p.comment]), [['Anna Betalar', null], ['Bo Vän', 'För Cilla']]);
  });

  it('gives the prices for members and others', async function () {
    assert.deepStrictEqual(await eventPrices({ memberStoreItemId: `${prefix}m`, nonMemberStoreItemId: `${prefix}n` }),
      { members: { amount: 100 }, nonMembers: { chosen: true } });
    assert.deepStrictEqual(await eventPrices({}), { members: null, nonMembers: null });
  });

  it('gives a non-member the others\' item, and whether they have paid', async function () {
    const anna = await Members.findOneAsync(`${prefix}anna`);
    const today = { _id: `${prefix}today`, start: new Date(now.getTime() - HOUR), status: 'confirmed', memberStoreItemId: `${prefix}m`, nonMemberStoreItemId: `${prefix}n` };
    assert.deepStrictEqual(await eventPaymentFor(today, anna, now), { paid: true, code: 'evpayn', name: { sv: 'Övriga' } });
    const free = { ...today, _id: `${prefix}later`, nonMemberStoreItemId: null };
    assert.strictEqual(await eventPaymentFor(free, anna, now), null);
  });
});

describe('activity cost migration', function () {
  const prefix = 'costmig-';
  after(async function () {
    await Activities.rawCollection().deleteMany({ _id: { $regex: `^${prefix}` } });
    await Events.rawCollection().deleteMany({ _id: { $regex: `^${prefix}` } });
  });

  it('drops the cost from activities and events, and leaves the rest', async function () {
    const { activityCostGone } = await import('../server/migrations');
    await Activities.rawCollection().insertOne({ _id: `${prefix}a`, name: { sv: 'Kurs' }, cost: 50, durationMinutes: 60 });
    await Events.rawCollection().insertOne({ _id: `${prefix}e`, activityId: `${prefix}a`, start: new Date(), end: new Date(), cost: 20 });
    await activityCostGone();
    const activity = await Activities.rawCollection().findOne({ _id: `${prefix}a` });
    assert.strictEqual('cost' in activity, false);
    assert.strictEqual(activity.durationMinutes, 60);
    assert.strictEqual('cost' in (await Events.rawCollection().findOne({ _id: `${prefix}e` })), false);
  });
});

describe('payment event migration', function () {
  const prefix = 'payevmig-';
  after(async function () {
    await Payments.rawCollection().deleteMany({ _id: { $regex: `^${prefix}` } });
    await InitiatedPayments.rawCollection().deleteMany({ _id: { $regex: `^${prefix}` } });
  });

  it('puts the event of the initiated payment on its payment, once', async function () {
    const { paymentEventFromInitiated } = await import('../server/migrations');
    await InitiatedPayments.rawCollection().insertMany([
      { _id: `${prefix}i1`, eventId: 'ev1', status: 'PAID' },
      { _id: `${prefix}i2`, status: 'PAID' },
    ]);
    await Payments.rawCollection().insertMany([
      { _id: `${prefix}p1`, initiatedBy: `${prefix}i1`, amount: 100 },
      { _id: `${prefix}p2`, initiatedBy: `${prefix}i2`, amount: 100 },
      { _id: `${prefix}p3`, initiatedBy: `${prefix}i1`, amount: 100, eventId: 'other' },
    ]);
    await paymentEventFromInitiated();
    await paymentEventFromInitiated();
    const eventOf = async (id) => (await Payments.rawCollection().findOne({ _id: `${prefix}${id}` })).eventId;
    assert.strictEqual(await eventOf('p1'), 'ev1');
    assert.strictEqual(await eventOf('p2'), undefined);
    assert.strictEqual(await eventOf('p3'), 'other');
  });
});
