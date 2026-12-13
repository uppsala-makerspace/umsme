import { paidSemesterSummary } from "/imports/common/server/courses/courses";
import { Meteor } from "meteor/meteor";
import { randomUUID } from "crypto";
import { getSwishClient } from "./swish-client.js";
import { Buffer } from "buffer";
import { check, Match } from "meteor/check";
import { initiatedPayments } from "/imports/common/collections/initiatedPayments.js";
import { StoreItems } from "/imports/common/collections/storeItems";
import { purchasedItem } from "./store";
import { paidEventSummary } from "/imports/common/server/activities/eventPayments";
import { findMemberForUser, sanitizeForSwish } from "/server/methods/utils";
import { loadJson } from "/imports/common/server/configLoader";
import { memberStatus } from "/imports/common/lib/utils";
import {
  getSwishConfig,
  isSwishDisabled,
  checkPaymentServiceAlive,
  requestSwishPayment,
} from "./swishRequest";

const getPaymentOptions = () => loadJson("paymentOptionsPath", "paymentOptions.json");

/**
 * Get payment types as a map of paymentType -> option object.
 */
let _paymentTypes = null;
const getPaymentTypes = async () => {
  if (!_paymentTypes) {
    const options = await getPaymentOptions();
    _paymentTypes = options.reduce((acc, opt) => {
      acc[opt.paymentType] = opt;
      return acc;
    }, {});
  }
  return _paymentTypes;
};

Meteor.methods({
  /**
   * Get payment options configuration.
   * @returns {Object} The payment options config with all options
   */
  async "payment.getOptions"() {
    return await getPaymentOptions();
  },

  /**
   * Initiate a Swish payment.
   *
   * @param {string} paymentType - The type of payment (e.g., "memberBase", "memberLab")
   * @returns {Object} Object with paymentrequesttoken, externalId, and deepLink
   */
  async "payment.initiate"(paymentType, expectedStatus) {
    check(paymentType, String);
    check(expectedStatus, Match.Optional({
      memberEnd: Match.Optional(Match.OneOf(Date, null, undefined)),
      labEnd: Match.Optional(Match.OneOf(Date, null, undefined)),
    }));

    // Refuse to initiate if the payment service isn't responding — otherwise
    // Swish's callback would land on a dead host after the user has paid.
    await checkPaymentServiceAlive();

    // Check if Swish payments are disabled
    if (isSwishDisabled()) {
      throw new Meteor.Error("swish-disabled", "Swish payments are currently disabled");
    }

    // Validate payment type
    const paymentTypes = await getPaymentTypes();
    if (!paymentTypes[paymentType]) {
      throw new Meteor.Error("invalid-type", "Invalid payment type");
    }

    const member = await findMemberForUser();
    if (!member) {
      throw new Meteor.Error("member-not-found", "No member record found");
    }

    if (member.excluded) {
      throw new Meteor.Error("member-excluded", "membership-suspended");
    }

    if (!member.name) {
      throw new Meteor.Error("no-name", "Member name is required");
    }

    const allowList = Meteor.settings?.private?.swish?.allowList;
    if (allowList?.length > 0 && !allowList.includes(member.email)) {
      throw new Meteor.Error("swish-disabled", "Swish payments are not available for your account");
    }

    // Verify that the client's view of membership status is current
    if (expectedStatus) {
      const status = await memberStatus(member);
      const serverMemberEnd = status.memberEnd?.getTime();
      const serverLabEnd = status.labEnd?.getTime();
      const clientMemberEnd = expectedStatus.memberEnd?.getTime();
      const clientLabEnd = expectedStatus.labEnd?.getTime();

      if (serverMemberEnd !== clientMemberEnd || serverLabEnd !== clientLabEnd) {
        throw new Meteor.Error("status-changed", "Membership status has changed");
      }
    }

    const { amount } = paymentTypes[paymentType];
    const externalId = randomUUID().replace(/-/g, "").toUpperCase();

    await initiatedPayments.insertAsync({
      externalId,
      member: member._id,
      status: "INITIATED",
      amount,
      createdAt: new Date(),
      kind: "membership",
      paymentType,
    });

    return requestSwishPayment({
      externalId,
      amount,
      message: sanitizeForSwish(`pt:${paymentType} mid:${member.mid} ${member.name}`),
    });
  },

  /**
   * Get QR code image for a Swish payment.
   *
   * @param {string} token - The payment request token
   * @returns {string} Base64-encoded PNG image data URL
   */
  async "payment.getQrCode"(token) {
    check(token, String);

    const config = getSwishConfig();

    const data = {
      token,
      size: 300,
      format: "png",
      border: "0",
    };

    try {
      const swishClient = await getSwishClient();
      const response = await swishClient.post(
        config.api.qrCode,
        data,
        { responseType: "arraybuffer" }
      );

      if (response.status === 200) {
        const base64 = Buffer.from(response.data, "binary").toString("base64");
        return `data:image/png;base64,${base64}`;
      }

      throw new Meteor.Error("qr-failed", "Failed to generate QR code");
    } catch (error) {
      console.error("QR code generation error:", error);
      if (error instanceof Meteor.Error) {
        throw error;
      }
      throw new Meteor.Error("qr-error", "Failed to generate QR code");
    }
  },

  /**
   * Get payment status by external ID.
   *
   * @param {string} externalId - The payment external ID
   * @returns {Object} Payment status object
   */
  async "payment.getStatus"(externalId) {
    check(externalId, String);

    const member = await findMemberForUser();
    if (!member) {
      throw new Meteor.Error("member-not-found", "No member record found");
    }

    const payment = await initiatedPayments.findOneAsync({
      externalId,
      member: member._id,
    });

    if (!payment) {
      throw new Meteor.Error("payment-not-found", "Payment not found");
    }

    // What the payment is for, so that the payment page can say it: a
    // membership, or an item of the webshop with the buyer's comment.
    const kind = payment.kind || "membership";
    const item = kind === "storeItem" && payment.storeItem
      ? purchasedItem(await StoreItems.findOneAsync(payment.storeItem))
      : null;

    return {
      status: payment.status,
      amount: payment.amount,
      paymentType: payment.paymentType,
      kind,
      ...(kind === "storeItem" ? {
        item,
        comment: payment.comment || null,
        event: payment.eventId ? await paidEventSummary(payment.eventId) : null,
        // A course semester's fee: the semester and whom it paid for.
        semesterFee: await paidSemesterSummary(payment),
      } : {}),
      createdAt: payment.createdAt,
      resolvedAt: payment.resolvedAt,
      error: payment.error,
    };
  },

  async getQrCode(token) {
    check(token, String);
    return Meteor.callAsync("payment.getQrCode", token);
  },

  async getPaymentStatus(instructionId) {
    check(instructionId, String);
    const payment = await initiatedPayments.findOneAsync({
      externalId: instructionId,
    });
    if (!payment) {
      throw new Meteor.Error("payment-not-found", "Ingen betalning hittades.");
    }
    if (payment.status === "PAID") {
      return true;
    }
    return false;
  },
});
