/**
 * Payment processing logic shared across payment mechanisms.
 * This module handles payment records, membership creation, and member updates.
 */

import { Email } from "meteor/email";
import { Payments } from "/imports/common/collections/payments";
import { Members } from "/imports/common/collections/members";
import { Memberships } from "/imports/common/collections/memberships";
import { Messages } from "/imports/common/collections/messages";
import { StoreItems } from "/imports/common/collections/storeItems";
import { enrolmentsFromPayment } from "/imports/common/server/courses/courses";
import { membershipFromPayment, memberStatus } from "/imports/common/lib/utils";
import { findBestTemplate, messageData } from "/imports/common/lib/message";
import { isEmailAllowed } from "/imports/common/server/emailGuard";
import { pushMessage } from "/imports/common/server/push";
import { publishManagerEvent, ManagerEventType, blockquote } from "/imports/common/server/managerEvents";
import { randomUUID } from 'crypto';

/**
 * Add payment record to database.
 * Returns complete payment object including _id.
 *
 * @param {Object} paymentData - Payment data (type, amount, date, etc.)
 * @returns {Promise<Object>} The created payment document with _id
 */
export async function addPayment(paymentData) {
  const hash = randomUUID().replace(/-/g, "").substring(0, 40);
  const doc = {
    ...paymentData,
    hash,
  };

  const id = await Payments.insertAsync(doc);

  return {
    _id: id,
    ...doc,
  };
}

/**
 * Process a successful payment and create membership if applicable.
 * This is the main entry point for payment processing after a payment is confirmed.
 *
 * @param {Object} payment - The payment record (from addPayment)
 * @param {Object} member - The member object
 * @param {string} paymentType - The payment type key (e.g., 'memberBase', 'memberLab')
 * @returns {Promise<Object|null>} Result with membership id, or error, or null if unknown type
 */
export async function processPayment(payment, member, paymentType) {
  // quarterly: a quarterly-lab member upgrading to yearly lab is treated as an
  // S1 upgrade (see membershipFromPayment).
  const { quarterly } = await memberStatus(member);
  const result = membershipFromPayment(
    payment.date,
    paymentType,
    member,
    { quarterly }
  );

  // If paymentType wasn't recognized, don't create membership
  if (!result) {
    return null;
  }

  // Handle error cases - set error on member, don't create membership
  if (result.error) {
    await Members.updateAsync(
      { _id: member._id },
      { $set: { paymentError: result.error } }
    );
    return { error: result.error };
  }

  const doc = {
    mid: member._id,
    pid: payment._id,
    type: result.type,
    family: result.family,
    discount: result.discount,
    labend: result.labend,
    memberend: result.memberend,
    amount: payment.amount,
    start: result.start,
  };

  const membershipId = await Memberships.insertAsync(doc);

  // Link payment to the new membership
  await Payments.updateAsync(payment._id, { $set: { membership: membershipId } });

  // Update denormalized fields on member and family members
  await updateMemberDenormalizedFields(member._id, result);

  // Send automatic confirmation email
  await sendConfirmationEmail(member, membershipId, result.type);

  // Tell the manager-events dispatcher (quarterly-lab beats first/renewal
  // because it's the more specific signal the dedicated subscriber wants).
  const priorMemberships = await Memberships.find({
    mid: member._id,
    _id: { $ne: membershipId },
  }).countAsync();
  const eventType = paymentType === "memberQuarterlyLab"
    ? ManagerEventType.QUARTERLY_LAB_PAYMENT
    : priorMemberships === 0
      ? ManagerEventType.NEW_MEMBER_PAYMENT
      : ManagerEventType.MEMBERSHIP_RENEWED;
  const subjects = {
    [ManagerEventType.NEW_MEMBER_PAYMENT]: "New member payment",
    [ManagerEventType.MEMBERSHIP_RENEWED]: "Membership renewed",
    [ManagerEventType.QUARTERLY_LAB_PAYMENT]: "Quarterly lab paid",
  };
  await publishManagerEvent(eventType, {
    subject: subjects[eventType],
    body: `*${member.name}* (${member.email || "no email"}) paid ${payment.amount} kr — \`${paymentType}\`.`,
  });

  return {
    id: membershipId,
    mid: doc.mid,
  };
}

/**
 * Record a settled webshop purchase: tell the managers, mail the buyer a receipt.
 *
 * There is no membership to create — the payment already carries `storeItem`,
 * `itemCode` and the buyer's comment (set in swish.js), which is what makes it a
 * purchase for admin, the member's history and the bookkeeping export.
 *
 * @param {Object} payment   the payment record (from addPayment)
 * @param {Object} member
 * @param {Object} initiated the initiatedPayment, for the item and comment
 */
export async function processStorePurchase(payment, member, initiated) {
  const item = await StoreItems.findOneAsync(initiated.storeItem);
  const itemName = item?.name?.sv || item?.name?.en || initiated.itemCode;

  await publishManagerEvent(ManagerEventType.STORE_PURCHASE, {
    subject: "Webshop purchase",
    body:
      `*${member.name}* (${member.email || "no email"}) bought ${itemName} ` +
      `for ${payment.amount} kr — \`${initiated.itemCode}\`.` +
      (initiated.comment ? `\n${blockquote(initiated.comment)}` : ""),
  });

  // A course semester's fee: the payment joined to each participant's
  // enrolment, enrolling who was not (common/server/courses/courses.js).
  // A failure here must not lose the payment, which is recorded already.
  if (payment.courseSemesterId) {
    try {
      await enrolmentsFromPayment(payment);
    } catch (err) {
      console.error(`[Store] enrolments for payment ${payment._id} failed:`, err);
    }
  }

  await sendPurchaseReceipt(member, payment, item);

  return { pid: payment._id, storeItem: initiated.storeItem };
}

/**
 * Mail the buyer a receipt, from a `purchase` template.
 *
 * Twin of sendConfirmationEmail: fails silently for the same reason — a broken
 * mail must not fell payment processing, the money has already moved.
 */
async function sendPurchaseReceipt(member, payment, item) {
  try {
    const tpl = await findBestTemplate({ auto: true, type: 'purchase' });
    if (!tpl) {
      console.log('[Email] No auto purchase template found');
      return;
    }

    const data = await messageData(member._id, tpl._id, { paymentId: payment._id });
    if (!data.to) {
      console.log(`[Email] No email address for member ${member._id}`);
      return;
    }
    if (!isEmailAllowed(data.to)) {
      console.log(`[Email] Receipt to ${data.to} blocked by whitelist`);
      return;
    }

    const from = Meteor.settings?.noreply || "no-reply@uppsalamakerspace.se";
    await Email.sendAsync({ to: data.to, from, subject: data.subject, text: data.messagetext });
    console.log(`[Email] Purchase receipt sent to ${data.to}`);

    const messageId = await Messages.insertAsync({
      template: tpl._id,
      member: member._id,
      payment: payment._id,
      type: 'purchase',
      to: data.to,
      subject: data.subject,
      senddate: new Date(),
      messagetext: data.messagetext,
    });

    await pushMessage(messageId);
  } catch (err) {
    console.error('[Email] Failed to send purchase receipt:', err);
  }
}

/**
 * Update denormalized fields (member, lab, family) on the member object
 * and all family members who have infamily pointing to this member.
 *
 * @param {string} memberId - The primary member's _id
 * @param {Object} result - The membership result with memberend, labend, family, type
 */
async function updateMemberDenormalizedFields(memberId, result) {
  const { memberend, labend, family, type } = result;

  // Build the update object based on membership type
  const updateFields = {
    family: family,
  };

  // Update member date based on type
  // - 'member' type: only memberend
  // - 'lab' type (quarterly): both labend and potentially memberend (if extended)
  // - 'labandmember' type: both memberend and labend
  if (type === 'member' || type === 'labandmember') {
    updateFields.member = memberend;
  }

  if (type === 'lab' || type === 'labandmember') {
    updateFields.lab = labend;
    // For quarterly lab, memberend might have been extended to match labend
    if (type === 'lab' && memberend) {
      updateFields.member = memberend;
    }
  }

  // Clear any previous payment error
  updateFields.paymentError = null;

  // Update the primary member. The family-cascade hook
  // (common/server/familyCascade.js) propagates member/lab/family to any
  // dependents (Members with infamily === memberId), so no explicit
  // multi-update is needed here.
  await Members.updateAsync(
    { _id: memberId },
    { $set: updateFields }
  );
}

/**
 * Send automatic confirmation email after membership creation.
 * Fails silently — email errors should not break payment processing.
 */
async function sendConfirmationEmail(member, membershipId, membershipType) {
  try {
    const membertype = member.family ? 'family' : (member.youth ? 'youth' : 'normal');
    const tpl = await findBestTemplate({
      auto: true, type: 'confirmation', membershiptype: membershipType, membertype
    });
    if (!tpl) {
      console.log(`[Email] No auto confirmation template found for ${membershipType}/${membertype}`);
      return;
    }

    const data = await messageData(member._id, tpl._id, { membershipId });
    if (!data.to) {
      console.log(`[Email] No email address for member ${member._id}`);
      return;
    }

    if (!isEmailAllowed(data.to)) {
      console.log(`[Email] Confirmation to ${data.to} blocked by whitelist`);
      return;
    }

    const from = Meteor.settings?.noreply || "no-reply@uppsalamakerspace.se";
    await Email.sendAsync({ to: data.to, from, subject: data.subject, text: data.messagetext });
    console.log(`[Email] Confirmation sent to ${data.to}`);

    const messageId = await Messages.insertAsync({
      template: tpl._id,
      member: member._id,
      membership: membershipId,
      type: 'confirmation',
      to: data.to,
      subject: data.subject,
      senddate: new Date(),
      messagetext: data.messagetext,
    });

    await pushMessage(messageId);
  } catch (err) {
    console.error('[Email] Failed to send confirmation:', err);
  }
}
