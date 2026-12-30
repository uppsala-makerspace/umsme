import { RFID_PATTERN, RFID_MAX } from "./rfid";
import { LOG_TYPES, ROUTINE_STATUSES, TASK_STATUSES } from "./todoRules";

export const getRoleOptions = () => {
  if (typeof Meteor !== 'undefined' && Meteor.roles) {
    return Meteor.roles.find().map(role => ({
      label: role._id,
      value: role._id
    }));
  }
  return [];
};

// Roles a group may sync its membership to. The admin role is excluded: it is
// bootstrap-managed (see admin/server/adminAvailable.js) and must never be
// granted through group membership.
export const getLinkableRoleOptions = () =>
  getRoleOptions().filter((o) => o.value !== "admin");


// A text in Swedish and English, as the workshop's name: an object and its two parts.
const bilingual = (key, label, max, { optional = true, textarea = false } = {}) => {
  const autoform = textarea ? { autoform: { type: "textarea", rows: 8 } } : {};
  return {
    [key]: { label, type: Object, blackbox: true, optional },
    [`${key}.sv`]: { label: `${label} (Swedish)`, type: String, max, optional, ...autoform },
    [`${key}.en`]: { label: `${label} (English)`, type: String, max, optional: true, ...autoform },
  };
};

/**
 * What an activity is described by, and an event too: on an event of an
 * activity each field overrides the activity's (empty is as the activity),
 * on a free-standing event they are its own (resolveEvent in activityRules.js).
 * On an event everything is optional; a free one must still have a name,
 * which the domain functions ask for.
 */
const activityFields = ({ required }) => ({
  ...bilingual("name", "Name", 100, { optional: !required }),
  ...bilingual("description", "Description", 5000, { textarea: true }),
  categoryId: { label: "Category", type: String, max: 50, optional: true },
  // The language it is held in (LANGUAGES in activityRules.js). Unset is not stated.
  language: { label: "Language", type: String, allowedValues: ["sv", "en", "svOrEn", "svAndEn"], optional: true },
  imageFileId: { label: "Image file", type: String, optional: true, autoform: { omit: true } },
  imageMimeType: { label: "Image type", type: String, optional: true, autoform: { omit: true } },
  // Who owns it (may edit); empty is the association's, board and admin only.
  groupId: { label: "Owning group", type: String, max: 50, optional: true },
  // Where it is shown: a workshop or an area of interest. Empty means
  // something of the whole association, so it is never filled in from groupId.
  workshopId: { label: "Shown at workshop", type: String, max: 50, optional: true },
  spaceId: { label: "Space", type: String, max: 50, optional: true },
  slackChannel: { label: "Slack channel", type: String, max: 80, optional: true },
  contactEmail: { label: "Contact email", type: String, max: 200, optional: true },
  durationMinutes: { label: "Duration (minutes)", type: Number, min: 1, optional: true },
  // What taking part costs: the web shop item members pay with, and the one
  // others pay with; none is free for that group (storeItemFor in activityRules.js).
  memberStoreItemId: { label: "Web shop item for members", type: String, max: 50, optional: true },
  nonMemberStoreItemId: { label: "Web shop item for non-members", type: String, max: 50, optional: true },
  // Who may take part: anyone, members, or lab members (always members too);
  // for lab members signing up is refused without a current lab membership
  // (registrations.js), unless board or admin adds them. PARTICIPANTS.
  participants: { label: "Who may take part", type: String, allowedValues: ["anyone", "members", "lab"], optional: true },
  published: { label: "Shown on the website", type: Boolean, optional: true },
  // Whether the hosts' first names go to the website with the event; never
  // anything else about them. Unset means no.
  hostsPublished: { label: "Hosts' first names on the website", type: Boolean, optional: true },
  // Registration (plan/activities.md, stage 2): whether one signs up, how
  // many may, how few make it happen, a queue when full, what one must hold.
  registration: { label: "Registration", type: String, allowedValues: ["none", "optional", "required"], optional: true },
  minSeats: { label: "Fewest participants", type: Number, min: 0, optional: true },
  maxSeats: { label: "Seats", type: Number, min: 1, optional: true },
  queueAllowed: { label: "Queue when full", type: Boolean, optional: true },
  infoRequired: { label: "Asks for information", type: Boolean, optional: true },
  infoPlaceholder: { label: "What to tell", type: String, max: 200, optional: true },
  requiredCertificateId: { label: "Required certificate", type: String, max: 50, optional: true },
  // Stage 5: the certificate it gives, by a host who may certify it to those
  // who came, or in the certificate's own flow when one asks for it.
  targetCertificateId: { label: "Certificate it gives", type: String, max: 50, optional: true },
  // Check-in (stage 3): confirming beforehand that one comes, in a window
  // that opens and closes some days before the start at a time of day: the
  // default (the day before, 03:00 to 15:00), or a custom one.
  checkIn: { label: "Check-in", type: String, allowedValues: ["none", "default", "custom"], optional: true },
  checkInOpensDaysBefore: { label: "Check-in opens, days before", type: Number, min: 0, optional: true },
  checkInOpensAt: { label: "Check-in opens at", type: String, regEx: /^\d{2}:\d{2}$/, optional: true },
  checkInClosesDaysBefore: { label: "Check-in closes, days before", type: Number, min: 0, optional: true },
  checkInClosesAt: { label: "Check-in closes at", type: String, regEx: /^\d{2}:\d{2}$/, optional: true },
  createdBy: { label: "Created by", type: String, optional: true, autoform: { omit: true } },
  createdAt: { label: "Created", type: Date, optional: true, autoform: { omit: true } },
  updatedAt: { label: "Updated", type: Date, optional: true, autoform: { omit: true } },
});

/**
 * What a routine and a task are described by (SHARED_FIELDS in todoRules.js).
 * All optional here: a draft needs only what saveMissing asks for, a published
 * one what publishMissing does, which the domain functions check.
 */
const todoFields = () => ({
  name: { label: "Name", type: String, max: 120, optional: true },
  instruction: { label: "Instruction", type: String, max: 5000, optional: true },
  imageFileId: { label: "Image file", type: String, optional: true },
  imageMimeType: { label: "Image type", type: String, optional: true },
  checklist: { label: "Checklist", type: Array, optional: true },
  "checklist.$": { type: String, max: 300 },
  // Where it is shown follows its group (the workshop, area of interest or
  // course the group belongs to); a space only makes the place precise.
  spaceId: { label: "Space", type: String, max: 50, optional: true },
  estimate: { label: "Estimated time", type: String, allowedValues: ["5m", "15m", "30m", "1h", "2h", "halfDay", "day", "days"], optional: true },
  level: { label: "Level", type: String, allowedValues: ["anyone", "experienced", "own"], optional: true },
  doneMeans: { label: "What done means", type: String, max: 2000, optional: true },
  contactMemberId: { label: "Whom to ask", type: String, max: 50, optional: true },
  requiredCertificateId: { label: "Required certificate", type: String, max: 50, optional: true },
  requiredGroupId: { label: "Required group", type: String, max: 50, optional: true },
  confirmation: { label: "Confirmation", type: String, allowedValues: ["none", "after"], optional: true },
  resultPhoto: { label: "Photo of the result", type: String, allowedValues: ["none", "optional", "required"], optional: true },
  // Whether others may help the one who took it.
  sharing: { label: "Sharing", type: String, allowedValues: ["single", "shared"], optional: true },
});

export const models = {
  initiatedPayments: {
    externalId: {
      type: String,
    },
    member: { label: "Member", type: String, max: 20, optional: true },
    status: { label: "status", type: String },
    amount: { label: "amount", type: String },
    createdAt: { label: "createdAt", type: Date, autoform: { type: "datetime-local" } },
    resolvedAt: { label: "resolvedAt", type: Date, optional: true, autoform: { type: "datetime-local" } },
    // What the payment is for. Defaults to membership so documents written
    // before the webshop existed keep validating.
    kind: {
      label: "Kind",
      type: String,
      allowedValues: ["membership", "storeItem"],
      defaultValue: "membership",
    },
    // Optional because a webshop purchase has no payment type. Required in
    // practice for kind "membership" — enforced by the caller, not the schema,
    // since SimpleSchema cannot express "required when a sibling equals X"
    // without a custom function.
    paymentType: { label: "Payment type", type: String, optional: true },
    storeItem: { label: "Store item", type: String, max: 20, optional: true },
    itemCode: { label: "Item code", type: String, max: 12, optional: true },
    comment: { label: "Comment", type: String, max: 200, optional: true },
    // The event a purchase pays for, when the buyer chose one (common/server/activities/eventPayments.js).
    eventId: { label: "Event", type: String, max: 50, optional: true },
    // A course semester's fee: the semester, and whom the purchase pays for
    // (one each, the amount the price times their number).
    courseSemesterId: { label: "Course semester", type: String, max: 50, optional: true },
    participantIds: { label: "Pays for", type: Array, optional: true },
    "participantIds.$": { type: String, max: 50 },
    errorCode: { label: "Error code", type: String, max: 20, optional: true },
    errorMessage: { label: "Error message", type: String, max: 200, optional: true },
  },
  member: {
    mid: {
      label: "Id",
      type: String,
      max: 10,
      autoform: {
        readonly: true,
        placeholder: "Will be generated automatically",
      },
    },
    name: { label: "Name", type: String, max: 200 },
    birthyear: {
      label: "Year of birth", type: Number, optional: true
    },
    gender: { label: "Gender", type: String, optional: true, allowedValues: ["male", "female", "undisclosed"] },
    rfid: { label: "RFID", type: String, max: RFID_MAX, optional: true, regEx: RFID_PATTERN },
    bankName: { label: "Bank", type: String, max: 100, optional: true },
    bankClearing: { label: "Clearing number", type: String, max: 6, optional: true },
    bankAccountNumber: { label: "Account number", type: String, max: 20, optional: true },
    bankAccountHolder: { label: "Account holder", type: String, max: 200, optional: true },
    email: {
      label: "Email",
      type: String,
      max: 200,
      autoform: {
        type: "email",
      },
      optional: true,
      autoValue: function () {
        if (this.isSet && typeof this.value === "string") {
          const lower = this.value.toLowerCase();
          if (lower !== this.value) return lower;
        }
      },
    },
    family: {
      label: "Family",
      type: Boolean,
      max: 10,
      optional: true,
      autoform: { readonly: true },
    },
    lock: { label: "Lock", type: String, optional: true },
    youth: {
      label: "Youth",
      type: Boolean,
      optional: true,
      max: 10,
      autoform: { defaultValue: false },
    },
    liability: {
      label: "Liability",
      type: Boolean,
      optional: true,
      autoform: { defaultValue: false },
    },
    liabilityDate: {
      label: "Liability version approved",
      type: Date,
      optional: true,
      autoform: { readonly: false },
    },
    member: {
      label: "Member date",
      type: Date,
      optional: true,
      autoform: { readonly: true, omit: true },
    },
    lab: {
      label: "Lab date",
      type: Date,
      optional: true,
      autoform: { readonly: true, omit: true },
    },
    reminder: {
      label: "Reminder",
      type: Date,
      optional: true,
      autoform: { readonly: true, omit: true },
    },
    infamily: {
      label: "Paying family member",
      type: String,
      max: 50,
      autoform: {
        omit: true,
      },
      optional: true,
    },
    // Where a member added by name comes from: the family whose payer added
    // them, and when (common/server/members/family.js). Never changes, so a
    // member without an email taken out of the family can still be traced.
    addedBy: { label: "Added by", type: Object, optional: true, autoform: { omit: true } },
    "addedBy.payerId": { label: "Added by the family of", type: String, max: 50 },
    "addedBy.at": { label: "Added", type: Date },
    storage: { label: "Storage box number", type: Number, optional: true },
    storagequeue: {
      label: "In queue for storage",
      type: Boolean,
      max: 10,
      optional: true,
    },
    storagerequest: {
      label: "Storage request",
      type: String,
      max: 30,
      optional: true,
      autoform: {
        type: "select",
        options: {
          floor1: "Floor 1 - anywhere",
          floor2: "Floor 2 - anywhere",
          floor1L: "Floor 1 - bottom shelf",
          floor2L: "Floor 2 - bottom shelf",
          floor1U: "Floor 1 - upper shelf",
          floor2U: "Floor 2 - upper shelf",
          none: "No box needed",
        },
      },
    },
    mobile: { label: "Mobile", type: String, max: 20, optional: true },
    paymentError: {
      label: "Payment Error",
      type: String,
      max: 50,
      optional: true,
      autoform: { readonly: true },
    },
    registered: {
      label: "Registered",
      type: Boolean,
      optional: true,
      autoform: { readonly: true },
    },
    excluded: {
      label: "Excluded",
      type: Boolean,
      optional: true,
      autoform: { omit: true },
    },
    notificationPrefs: {
      type: Object,
      optional: true,
      blackbox: true,
      autoform: { omit: true },
    },
    lastExpiryNotification: {
      type: Object,
      optional: true,
      blackbox: true,
      autoform: { omit: true },
    },
    // Set when admin changes the member, and compared on its next change there.
    updatedAt: { label: "Updated", type: Date, optional: true, autoform: { omit: true } },
  },
  membership: {
    mid: {
      label: "Member id",
      type: String,
      max: 50,
      autoform: {
        omit: true,
        readonly: true,
        placeholder: "Must be provided as parameter",
      },
    },
    pid: {
      label: "Payment id",
      type: String,
      max: 50,
      optional: true,
      autoform: {
        omit: true,
        placeholder: "Must be provided as parameter",
      },
    },
    amount: { label: "Amount", type: Number, optional: true },
    start: { label: "Start", type: Date },
    type: {
      label: "Type",
      type: String,
      max: 30,
      autoform: {
        noselect: true,
        type: "select-radio",
        options: {
          member: "Membership",
          lab: "Lab membership (requires existing membership)",
          labandmember: "Membership & Lab membership",
        },
      },
    },
    discount: { label: "Discount", type: Boolean, optional: true },
    family: { label: "Family", type: Boolean, optional: true },
    memberend: { label: "Membership end", type: Date, optional: true },
    labend: { label: "Lab membership end", type: Date, optional: true },
    // Set by the domain functions on every admin write, and compared on update.
    updatedAt: { label: "Updated", type: Date, optional: true, autoform: { omit: true } },
  },
  note: {
    _id: { label: "Id", type: String, max: 10 },
    referrsto: { label: "Entity", type: String, max: 50 },
    message: { label: "Message", type: String, max: 500 },
    created: { label: "Created", type: Date },
  },
  message: {
    template: {
      label: "Template",
      type: String,
      max: 20,
      autoform: { omit: true },
    },
    member: {
      label: "Member",
      type: String,
      max: 50,
      autoform: { omit: true },
    },
    membership: {
      label: "Membership",
      type: String,
      max: 20,
      optional: true,
      autoform: { omit: true },
    },
    // A purchase receipt traces to its payment the way a membership mail traces
    // to its membership.
    payment: {
      label: "Payment",
      type: String,
      max: 20,
      optional: true,
      autoform: { omit: true },
    },
    // And an activity message to its event, which the app links to.
    event: {
      label: "Event",
      type: String,
      max: 50,
      optional: true,
      autoform: { omit: true },
    },
    type: {
      label: "Message type",
      type: String,
      max: 20,
      autoform: {
        readonly: true,
        type: "select-radio-inline",
        options: {
          welcome: "Welcome",
          confirmation: "Confirmation",
          purchase: "Purchase receipt",
          reminder: "Reminder",
          status: "Status",
          invite: "Invite",
          storage: "Storage",
          activity: "Activity",
        },
      },
    },
    to: { label: "To", type: String, max: 200 },
    subject: { label: "Subject", type: String, max: 200 },
    senddate: {
      label: "Sent",
      type: Date,
      autoform: { readonly: true, type: "datetime-local" },
    },
    messagetext: {
      label: "Text",
      type: String,
      max: 10000,
      autoform: {
        type: "textarea",
      },
    }
  },
  mail: {
    from: {
      label: "From",
      type: String,
      max: 50,
    },
    recipients: {
      label: "Recipient type",
      type: String,
      max: 20,
      autoform: {
        type: "select-radio-inline",
        options: {
          members: "Current members",
          labmembers: "Current labmembers",
          yearmembers: "Members current year",
          recentmembers: "Members last year",
        },
      },
    },
    family: { label: "Include family members", type: Boolean },
    to: { label: "To", type: Array, autoform: { type: "recipients" } },
    "to.$": { label: "Mail", type: String, max: 200 },
    failed: {
      label: "Failed",
      type: Array,
      optional: true,
      autoform: { type: "recipients" },
    },
    "failed.$": { label: "Mail", type: String, max: 200 },
    subject: { label: "Subject", type: String, max: 200 },
    senddate: {
      label: "Sent",
      type: Date,
      autoform: { readonly: true, type: "datetime-local" },
    },
    template: {
      label: "Text",
      type: String,
      max: 10000,
      autoform: {
        type: "textarea",
        rows: 25,
      },
    },
    formatted: { label: "Formatted", type: Boolean, optional: true },
    // Group mail goes out in the background: "sending" while it does,
    // "review" when it has been through everyone but failed for some and
    // waits for a decision (try again, or OK), then "sent". Older mails have
    // no status and were sent. `active` while sending or waiting: one mail
    // at a time. `queue` (still to go), `retry` (failed, to try again) and
    // `source`/`format` (what each mail is rendered from) only while active.
    status: { label: "Status", type: String, optional: true, allowedValues: ["sending", "review", "sent"] },
    active: { label: "Under way", type: Boolean, optional: true },
    total: { label: "Recipients", type: Number, optional: true },
    queue: { label: "Still to go", type: Array, optional: true },
    "queue.$": { type: Object, blackbox: true },
    retry: { label: "To try again", type: Array, optional: true },
    "retry.$": { type: Object, blackbox: true },
    source: { label: "Template", type: String, optional: true, max: 10000 },
    format: { label: "Format", type: String, optional: true, allowedValues: ["raw", "markdown", "plaintext"] },
    announcementId: { label: "Announcement", type: String, optional: true },
  },
  template: {
    name: { label: "Template name", type: String, max: 50 },
    type: {
      label: "Message type",
      type: String,
      max: 25,
      autoform: {
        type: "select",
        firstOption: "(Select a type)",
        options: {
          welcome: "Welcome",
          confirmation: "Confirmation",
          purchase: "Purchase receipt",
          reminder: "Reminder",
          status: "Status",
          invite: "Invite",
          // Automatic storage messages, one per confirmed storage decision.
          // The server picks the template by type; see
          // common/server/storageMessages/templates.js.
          storageAssignment: "Storage: assignment",
          storageMove: "Storage: move offer",
          storageWarning: "Storage: warning",
          storageReminder: "Storage: reminder",
          storageReclamation: "Storage: reclamation",
          storageRelease: "Storage: voluntary release",
          // Automatic activity messages: registrations, the queue, check-in.
          // See common/server/activities/notify.js.
          activityRegistered: "Activity: registered",
          activityQueued: "Activity: in the queue",
          activitySeatFree: "Activity: a seat is free",
          activityCancelled: "Activity: event called off",
          activityConfirmed: "Activity: event happens",
          activityNewEvent: "Activity: new event",
          activityCheckInOpen: "Activity: check in",
          activityCheckInLastCall: "Activity: check in, last call",
          activityMissedCheckIn: "Activity: missed check-in",
          activityReminderDayBefore: "Activity: reminder, day before",
          activityReminderSoon: "Activity: reminder, two hours before",
          activityHostDayBefore: "Activity: hosts, day before",
          activityHostSoon: "Activity: hosts, two hours before",
        },
      },
    },
    membershiptype: {
      label: "Membership type",
      type: String,
      max: 15,
      autoform: {
        type: "select-radio-inline",
        options: {
          "": "Any",
          member: "Member",
          lab: "Lab",
          labandmember: "Lab and member",
        },
      },
      optional: true
    },
    membertype: {
      label: "Member type",
      type: String,
      max: 15,
      autoform: {
        type: "select-radio-inline",
        options: {
          "": "Any",
          normal: "Member",
          family: "Family",
          youth: "Youth",
        },
      },
      optional: true
    },
    subject: { label: "Subject", type: String, max: 100 },
    messagetext: {
      label: "Text",
      type: String,
      max: 10000,
      autoform: {
        type: "textarea",
      },
    },
    deprecated: { label: "Deprecated", type: Boolean },
    auto: { label: "Automatic", type: Boolean, optional: true },
    created: {
      label: "Created",
      type: Date,
      autoform: { readonly: true, type: "datetime-local" },
    },
    modified: {
      label: "Modifed",
      type: Date,
      autoform: { readonly: true, type: "datetime-local" },
    },
  },
  payment: {
    hash: { label: "Hash", type: String, max: 40, autoform: { omit: true } },
    type: {
      label: "Type",
      type: String,
      max: 20,
      autoform: {
        noselect: true,
        type: "select-radio-inline",
        options: {
          bankgiro: "Bankgiro",
          swish: "Swish",
        },
        readonly: true,
      },
    },
    amount: { label: "Amount", type: Number },
    date: { label: "Date", type: Date, autoform: { type: "datetime-local" } },
    message: { label: "Message", type: String, max: 200, optional: true },
    name: { label: "Name", type: String, max: 200, optional: true },
    mobile: { label: "Mobile", type: String, max: 20, optional: true },
    other: { label: "Other purpose", type: Boolean, optional: true },
    clarification: {
      label: "Clarification",
      type: String,
      max: 200,
      optional: true,
    },
    member: { label: "Member", type: String, max: 20, optional: true },
    membership: { label: "Membership", type: String, max: 20, optional: true },
    externalId: { label: "External ID", type: String, max: 40, optional: true, autoform: { readonly: true } },
    initiatedBy: { label: "Initiated by", type: String, max: 20, optional: true, autoform: { readonly: true } },
    // Set for a webshop purchase. This — not the `ws:` prefix in the message —
    // is what makes a payment a purchase: the message can be truncated, and a
    // buyer paying by hand can write anything in theirs.
    storeItem: { label: "Store item", type: String, max: 20, optional: true, autoform: { readonly: true } },
    itemCode: { label: "Item code", type: String, max: 12, optional: true, autoform: { readonly: true } },
    comment: { label: "Buyer comment", type: String, max: 200, optional: true },
    // The event a purchase pays for, carried over from the initiated payment.
    eventId: { label: "Event", type: String, max: 50, optional: true, autoform: { readonly: true } },
    // A course semester's fee, carried over from the initiated payment: the
    // semester, and whom it pays for (common/server/courses/enrolments.js).
    courseSemesterId: { label: "Course semester", type: String, max: 50, optional: true, autoform: { readonly: true } },
    participantIds: { label: "Pays for", type: Array, optional: true, autoform: { omit: true } },
    "participantIds.$": { type: String, max: 50 },
  },
  lockusers: {
    name: { label: "Member", type: String, max: 40 },
    member: {
      label: "Memberid",
      type: String,
      max: 40,
      autoform: { omit: true },
    },
    email: {
      label: "Email",
      type: String,
      max: 80,
      autoform: { readonly: true },
      optional: true,
    },
    lockid: {
      label: "User id",
      type: String,
      max: 40,
      autoform: { omit: true },
      optional: true,
    },
    lockusername: {
      label: "Username",
      type: String,
      max: 80,
      autoform: { readonly: true },
      optional: true,
    },
    labdate: {
      label: "Lab end date",
      type: Date,
      autoform: { readonly: true },
    },
    lockaccess: {
      label: "Lock end date",
      type: Date,
      autoform: { readonly: true },
      optional: true,
    },
    infamily: { label: "In family", type: Boolean, autoform: { omit: true } },
    lockstatus: {
      label: "Status",
      type: String,
      max: 40,
      optional: true,
      autoform: {
        noselect: true,
        type: "select-radio-inline",
        options: {
          noaccount: "No account",
          invited: "Invited",
          wrong: "Wrong",
          correct: "Correct",
          forever: "No end date",
          admin: "Admin",
          old: "Old account",
        }
      },
    },
  },
  unlocks: {
    timestamp: { label: "Timestamp", type: Date },
    username: { label: "Username", type: String, max: 50 },
    user: { label: "User", type: String, max: 25 },
  },
  doorunlocks: {
    timestamp: { label: "Timestamp", type: Date },
    door: { label: "Door", type: String, max: 50 },
    memberid: { label: "Member ID", type: String, max: 25, optional: true },
    extid: { label: "External ID", type: String, max: 100, optional: true },
    method: { label: "Method", type: String, allowedValues: ['app', 'danalock'] },
  },
  comment: {
    text: { label: "Text", type: String, max: 2000, optional: true },
    created: { label: "Date", type: Date },
    modified: { label: "Date", type: Date, optional: true },
    about: { label: "Kommentar på", type: String, max: 20 },
  },
  users: {
    username: { label: "Username", type: String, max: 50, optional: true },
    emails: { label: "Email", type: Array },
    "emails.$": { label: "Mail", type: Object, optional: true },
    "emails.$.address": {
      label: "Mail",
      type: String,
      max: 80,
      optional: true,
    },
    "emails.$.verified": { label: "Verified", type: Boolean, optional: true },
    // When the user was last in the member app (common/server/users/lastSeen.js).
    lastSeenAt: { label: "Last in the app", type: Date, optional: true },
  },
  invites: {
    email: {
      label: "Email",
      type: String,
      max: 200,
      autoform: {
        type: "email",
      }
    },
    infamily: {
      label: "Invited to family",
      type: String,
      max: 50,
      autoform: {
        omit: true,
      }
    },
    // The member the family's payer added, whom the invitation is for: who
    // accepts becomes that member (common/server/members/family.js). Absent on
    // an invitation to someone with a member of their own.
    memberId: { label: "Member", type: String, max: 50, optional: true, autoform: { omit: true } },
  },
  liabilityDocument: {
    title: { label: "Title", type: String, max: 200 },
    date: { label: "Date", type: Date },
    // Set by the domain functions on every write, and compared on update so
    // that a save cannot silently overwrite someone else's change.
    updatedAt: { label: "Updated", type: Date, optional: true, autoform: { omit: true } },
    text: {
      label: "Document text",
      type: Object,
      blackbox: true,
    },
    "text.sv": {
      label: "Document text (Swedish)",
      type: String,
      max: 50000,
      optional: true,
      autoform: {
        type: "textarea",
      },
    },
    "text.en": {
      label: "Document text (English)",
      type: String,
      max: 50000,
      optional: true,
      autoform: {
        type: "textarea",
      },
    },
  },
  certificate: {
    name: {
      label: "Name",
      type: Object,
      blackbox: true,
    },
    "name.sv": {
      label: "Name (Swedish)",
      type: String,
      max: 200,
    },
    "name.en": {
      label: "Name (English)",
      type: String,
      max: 200,
      optional: true,
    },
    description: {
      label: "Description",
      type: Object,
      blackbox: true,
      optional: true,
    },
    "description.sv": {
      label: "Description (Swedish)",
      type: String,
      max: 1000,
      optional: true,
      autoform: {
        type: "textarea",
        rows: 10,
      },
    },
    "description.en": {
      label: "Description (English)",
      type: String,
      max: 1000,
      optional: true,
      autoform: {
        type: "textarea",
        rows: 10,
      },
    },
    defaultValidityDays: {
      label: "Default validity (days)",
      type: Number,
      optional: true,
    },
    prerequisites: {
      label: "Prerequisites",
      type: Array,
      optional: true,
      autoform: { omit: true },
    },
    "prerequisites.$": { type: String, autoform: { omit: true } },
    certifiers: {
      label: "Certifiers",
      type: Array,
      optional: true,
      autoform: { omit: true },
    },
    "certifiers.$": { type: String, autoform: { omit: true } },
    certifierRole: {
      label: "Certifier role",
      type: String,
      max: 100,
      optional: true,
      autoform: {
        type: "select",
        firstOption: "(Select a role)",
        options: getRoleOptions,
      },
    },
    // The machines whose RFID readers let the certificate's holders in, and
    // in what role (common/lib/certificateRfid.js, machineExport).
    machines: {
      label: "Machines",
      type: Array,
      optional: true,
      autoform: { omit: true },
    },
    "machines.$": { type: String, max: 60, regEx: /^[a-z0-9][a-z0-9_-]*$/ },
    machineRole: {
      label: "Role on the machines",
      type: String,
      optional: true,
      allowedValues: ["user", "admin"],
      autoform: { omit: true },
    },
    // Workshop (verkstad) this certificate belongs to, e.g. the laser
    // certificate under the wood workshop. Picked in admin, so omitted here.
    workshopId: {
      label: "Workshop",
      type: String,
      max: 50,
      optional: true,
      autoform: { omit: true },
    },
    mandatory: {
      label: "Mandatory for membership",
      type: Boolean,
      optional: true,
      autoform: {
        omit: true,
      },
    },
    test: {
      label: "Test settings",
      type: Object,
      optional: true,
      autoform: { omit: true },
    },
    "test.testId": {
      label: "Test id",
      type: String,
      max: 100,
    },
    "test.maxAttempts": {
      label: "Max attempts",
      type: Number,
      min: 1,
    },
    "test.maxErrors": {
      label: "Max errors allowed",
      type: Number,
      min: 0,
    },
    // Set by the domain functions on every write, and compared on update.
    updatedAt: { label: "Updated", type: Date, optional: true, autoform: { omit: true } },
    createdAt: { label: "Created", type: Date, optional: true, autoform: { omit: true } },
  },
  attestation: {
    certificateId: {
      label: "Certificate",
      type: String,
      max: 50,
    },
    memberId: {
      label: "Member",
      type: String,
      max: 50,
    },
    certifierId: {
      label: "Certified by",
      type: String,
      max: 50,
      optional: true,
    },
    startDate: {
      label: "Start date",
      type: Date,
    },
    endDate: {
      label: "End date",
      type: Date,
      optional: true,
    },
    comment: {
      label: "Comment",
      type: String,
      max: 1000,
      optional: true,
      autoform: {
        type: "textarea",
      },
    },
    privateComment: {
      label: "Private comment",
      type: String,
      max: 1000,
      optional: true,
      autoform: {
        type: "textarea",
      },
    },
    attempt: {
      label: "Attempt",
      type: Number,
      optional: true,
      autoform: { omit: true },
    },
    confirmedAt: {
      label: "Confirmed at",
      type: Date,
      optional: true,
      autoform: { omit: true },
    },
  },
  announcement: {
    type: {
      label: "Type",
      type: String,
      max: 20,
      autoform: {
        type: "select",
        options: {
          newsletter: "Newsletter",
          information: "Information",
        },
      },
    },
    subjectSv: { label: "Ämne (Svenska)", type: String, max: 200 },
    subjectEn: { label: "Subject (English)", type: String, max: 200, optional: true },
    bodySv: {
      label: "Innehåll (Svenska)",
      type: String,
      max: 50000,
      autoform: { type: "textarea", rows: 25 },
    },
    bodyEn: {
      label: "Content (English)",
      type: String,
      max: 50000,
      optional: true,
      autoform: { type: "textarea", rows: 25 },
    },
    status: {
      label: "Status",
      type: String,
      max: 10,
      autoform: { readonly: true },
    },
    createdAt: {
      label: "Created",
      type: Date,
      autoform: { readonly: true, type: "datetime-local" },
    },
    sentAt: {
      label: "Sent",
      type: Date,
      optional: true,
      autoform: { readonly: true, type: "datetime-local" },
    },
    mailId: {
      label: "Mail",
      type: String,
      max: 20,
      optional: true,
      autoform: { readonly: true },
    },
    // Set by the domain functions on every write, and compared on update.
    updatedAt: { label: "Updated", type: Date, optional: true, autoform: { omit: true } },
  },
  testAttempt: {
    memberId: { type: String, max: 50 },
    certificateId: { type: String, max: 50 },
    testId: { type: String, max: 100 },
    attemptNumber: { type: Number, min: 1 },
    state: { type: String, allowedValues: ["active", "passed", "failed"] },
    startedAt: { type: Date },
    completedAt: { type: Date, optional: true },
    usedQuestionIds: { type: Object, blackbox: true },
    session: { type: Object, blackbox: true, optional: true },
    result: { type: Object, blackbox: true, optional: true },
  },
  expenseAccount: {
    name: { label: "Name", type: String, max: 200 },
    explanation: {
      label: "Explanation",
      type: String,
      max: 2000,
      autoform: { type: "textarea", rows: 5 },
    },
    // Dimension → object-code map for SIE tagging (Phase 2), e.g. { "1": "MEDLEM" }.
    // Keys are the dimension numbers configured in settings.accounting.dimensions;
    // the admin UI builds and validates this, so it's blackbox + omitted from AutoForm.
    dimensions: {
      label: "Dimensions",
      type: Object,
      optional: true,
      blackbox: true,
      autoform: { omit: true },
    },
    // Groups (grupper) this account belongs to. Members of any of these groups
    // may make expenses on the account, and approvers are picked from their
    // members. Optional in the schema, but the guideline requires at least one.
    groupIds: {
      label: "Groups",
      type: Array,
      optional: true,
      autoform: { omit: true },
    },
    "groupIds.$": { type: String, autoform: { omit: true } },
    // Members allowed to approve expenses on this account (guideline: at least
    // two); see common/lib/expenseApproval.js.
    approverMemberIds: {
      label: "Expense approvers",
      type: Array,
      optional: true,
      autoform: { omit: true },
    },
    "approverMemberIds.$": { type: String, autoform: { omit: true } },
    // Groups whose active members may all approve expenses on this account,
    // in addition to approverMemberIds. Any group, not only the account's own
    // (e.g. a finance group approving for several accounts).
    approverGroupIds: {
      label: "Approver groups",
      type: Array,
      optional: true,
      autoform: { omit: true },
    },
    "approverGroupIds.$": { type: String, autoform: { omit: true } },
    createdAt: {
      label: "Created",
      type: Date,
      optional: true,
      autoform: { omit: true },
    },
    // Set by the domain functions on every write, and compared on update.
    updatedAt: { label: "Updated", type: Date, optional: true, autoform: { omit: true } },
  },
  // One revision of an expense account's budget for a calendar year. Revisions
  // are never edited, only added (or removed to fix a mistake): the one with the
  // latest setAt (createdAt breaks ties) is the budget in force, the rest are
  // its history. See common/lib/expenseBudget.js.
  expenseBudget: {
    expenseAccountId: { label: "Expense account", type: String, max: 50 },
    year: { label: "Year", type: Number, min: 2000, max: 2100 },
    amount: { label: "Budget (kr)", type: Number, min: 0 },
    setAt: { label: "Date", type: Date },
    comment: { label: "Comment", type: String, max: 1000, optional: true },
    // Member _id of whoever set it; omitted for actors without a member record.
    setBy: { label: "Set by", type: String, max: 50, optional: true },
    createdAt: { label: "Created", type: Date },
  },
  expense: {
    memberId: { label: "Member", type: String, max: 50 },
    // A receipt (kvitto: the member has paid and is reimbursed) or an invoice
    // (faktura: the association pays the supplier). The workflow is the same;
    // for an invoice the final `reimbursed` status means "paid". Missing means
    // receipt, so expenses from before the field existed need no migration.
    type: {
      label: "Type",
      type: String,
      allowedValues: ["receipt", "invoice"],
      defaultValue: "receipt",
      optional: true,
    },
    // The receipt photo or invoice document (an image, or a PDF for invoices).
    driveFileId: { label: "Document file id", type: String, max: 200 },
    mimeType: { label: "Document mime type", type: String, max: 100 },
    status: {
      label: "Status",
      type: String,
      max: 20,
      defaultValue: "pending",
      allowedValues: ["pending", "submitted", "confirmed", "rejected", "reimbursed"],
    },
    // Receipt date, or invoice date for an invoice.
    date: { label: "Document date", type: Date },
    // When an invoice must be paid. Required to submit an invoice; unused for receipts.
    dueDate: { label: "Due date", type: Date, optional: true },
    createdAt: {
      label: "Created",
      type: Date,
      autoform: { omit: true },
    },
    amount: { label: "Amount", type: Number, optional: true },
    // None on a submitted expense: a general one, sent in without knowing the
    // account; admin, board or the treasurer set it before it can be approved.
    expenseAccountId: {
      label: "Expense account",
      type: String,
      max: 50,
      optional: true,
    },
    // Chosen as general (no account) by its submitter while a draft: sent in
    // so; gone once an account is chosen or set.
    general: { label: "General", type: Boolean, optional: true, autoform: { omit: true } },
    // Set when submitted: the submitter had no right to the account through
    // their groups, or sent it in as general. Such an expense needs to have
    // been agreed beforehand; the reviewers are told so.
    outsideAccount: { label: "Outside the submitter's accounts", type: Boolean, optional: true, autoform: { omit: true } },
    // Place of purchase, or the supplier for an invoice.
    place: {
      label: "Place of purchase / supplier",
      type: String,
      max: 200,
      optional: true,
    },
    note: {
      label: "Note",
      type: String,
      max: 2000,
      optional: true,
      autoform: { type: "textarea" },
    },
    rejectionReason: {
      label: "Rejection reason",
      type: String,
      max: 2000,
      optional: true,
      autoform: { type: "textarea" },
    },
    submittedAt: { label: "Submitted at", type: Date, optional: true, autoform: { omit: true } },
    confirmedAt: { label: "Confirmed at", type: Date, optional: true, autoform: { omit: true } },
    confirmedBy: { label: "Confirmed by", type: String, max: 50, optional: true, autoform: { omit: true } },
    rejectedAt: { label: "Rejected at", type: Date, optional: true, autoform: { omit: true } },
    rejectedBy: { label: "Rejected by", type: String, max: 50, optional: true, autoform: { omit: true } },
    reimbursedAt: { label: "Reimbursed at", type: Date, optional: true, autoform: { omit: true } },
    reimbursedBy: { label: "Reimbursed by", type: String, max: 50, optional: true, autoform: { omit: true } },
    // Chosen BAS ledger account for this expense, set by the treasurer at
    // reimbursement (from settings.accounting.expense.accountOptions). Distinct
    // from expenseAccountId, which references the ExpenseAccount category.
    bookkeepingAccount: { label: "Bookkeeping account", type: String, max: 50, optional: true, autoform: { omit: true } },
    // Actual reimbursement payment date (the Phase 2 verification date), set by
    // the treasurer at reimbursement. Distinct from the reimbursedAt audit timestamp.
    reimbursedDate: { label: "Reimbursed date", type: Date, optional: true, autoform: { omit: true } },
  },
  // A group (grupp) per the workshops-and-groups guideline: an organised set
  // of members with a shared responsibility. Steering groups own a workshop or
  // an area of interest; responsibility groups are subgroups of a steering group.
  group: {
    name: {
      label: "Name",
      type: Object,
      blackbox: true,
    },
    "name.sv": {
      label: "Name (Swedish)",
      type: String,
      max: 100,
    },
    "name.en": {
      label: "Name (English)",
      type: String,
      max: 100,
      optional: true,
    },
    // Categories (the shared list in `categories`), the public website's
    // filter; activities have one each, this may have several.
    categoryIds: {
      label: "Categories",
      type: Array,
      optional: true,
      autoform: { omit: true },
    },
    "categoryIds.$": { type: String, autoform: { omit: true } },
    description: {
      label: "Description",
      type: Object,
      blackbox: true,
      optional: true,
    },
    "description.sv": {
      label: "Description (Swedish, markdown)",
      type: String,
      max: 5000,
      optional: true,
      autoform: { type: "textarea", rows: 10 },
    },
    "description.en": {
      label: "Description (English, markdown)",
      type: String,
      max: 5000,
      optional: true,
      autoform: { type: "textarea", rows: 10 },
    },
    // Rules text (bilingual markdown), shown on its own page linked from a
    // card when present.
    rules: {
      label: "Rules",
      type: Object,
      blackbox: true,
      optional: true,
    },
    "rules.sv": {
      label: "Rules (Swedish, markdown)",
      type: String,
      max: 10000,
      optional: true,
      autoform: { type: "textarea", rows: 10 },
    },
    "rules.en": {
      label: "Rules (English, markdown)",
      type: String,
      max: 10000,
      optional: true,
      autoform: { type: "textarea", rows: 10 },
    },
    type: {
      label: "Type",
      type: String,
      allowedValues: ["steering", "function", "responsibility"],
      autoform: {
        type: "select",
        firstOption: "(Select a type)",
        options: [
          { label: "Steering group (styrgrupp)", value: "steering" },
          { label: "Function group (funktionsgrupp)", value: "function" },
          { label: "Responsibility group (ansvarsgrupp)", value: "responsibility" },
        ],
      },
    },
    slackChannel: {
      label: "Slack channel",
      type: String,
      max: 80,
      optional: true,
    },
    // Link to guides/tutorials. Shown as a card on function group pages, like
    // workshops. (Steering and responsibility groups get guides via their
    // connected workshop or area of interest instead.)
    guidesUrl: {
      label: "Guides URL",
      type: String,
      max: 500,
      optional: true,
    },
    // The one person responsible for the group (gruppansvarig). Picked with a
    // member selector in admin, so omitted from AutoForm.
    responsibleMemberId: {
      label: "Group responsible",
      type: String,
      max: 50,
      optional: true,
      autoform: { omit: true },
    },
    // Required for responsibility groups; must reference a steering group.
    // Enforced by deny rules on the collection (schema can't do async checks).
    parentGroupId: {
      label: "Parent group",
      type: String,
      max: 50,
      optional: true,
      autoform: { omit: true },
    },
    // Workshops and areas of interest this group is related to (e.g. a function
    // group that partly operates in a workshop). Listed on their pages in the
    // app.
    relatedWorkshopIds: {
      label: "Related workshops",
      type: Array,
      optional: true,
      autoform: { omit: true },
    },
    "relatedWorkshopIds.$": { type: String, autoform: { omit: true } },
    // Other groups this group is related to. The relation is mutual: each side
    // is shown on the other's page, so only one side needs to record it. Any
    // group type may relate to any other (edited in admin).
    relatedGroupIds: {
      label: "Related groups",
      type: Array,
      optional: true,
      autoform: { omit: true },
    },
    "relatedGroupIds.$": { type: String, autoform: { omit: true } },
    // How many active members the group wants: below minMembers it is looking
    // for members, at maxMembers or more it is full (staffingOf in
    // groupRules.js). Shown to members, never enforced on joining.
    minMembers: { label: "Members wanted, at least", type: Number, min: 1, optional: true },
    maxMembers: { label: "Members, at most", type: Number, min: 1, optional: true },
    // Whether members may ask to join at all. Separate from joinPolicy, which
    // says who approves: a steering group is closed to requests but still needs
    // a policy naming who may add people to it.
    allowJoinRequests: {
      label: "Members may ask to join",
      type: Boolean,
      defaultValue: true,
    },
    joinPolicy: {
      label: "Join policy",
      type: String,
      allowedValues: ["open", "request-any", "request-responsible"],
      defaultValue: "request-responsible",
      autoform: {
        type: "select",
        options: [
          { label: "Open — anyone can join", value: "open" },
          { label: "Request — any group member approves", value: "request-any" },
          { label: "Request — only group responsible approves", value: "request-responsible" },
        ],
      },
    },
    // Representative image, stored via common/server/workshopImageStore.js
    // (the same local store as workshop images).
    imageFileId: {
      label: "Image file id",
      type: String,
      max: 200,
      optional: true,
      autoform: { omit: true },
    },
    imageMimeType: {
      label: "Image mime type",
      type: String,
      max: 100,
      optional: true,
      autoform: { omit: true },
    },
    // Map spaces (ytor) this group is responsible for or active in: one
    // primary and any number of secondary. Picked in admin.
    primarySpaceId: {
      label: "Primary space",
      type: String,
      max: 50,
      optional: true,
      autoform: { omit: true },
    },
    secondarySpaceIds: {
      label: "Secondary spaces",
      type: Array,
      optional: true,
      autoform: { omit: true },
    },
    "secondarySpaceIds.$": { type: String, autoform: { omit: true } },
    // Meteor role kept in sync from this group's active membership (the group
    // is the source of truth; see common/server/linkedRoleSync.js). Never
    // 'admin', and not allowed together with an open join policy — enforced
    // by deny rules on the collection.
    linkedRole: {
      label: "Linked role",
      type: String,
      max: 100,
      optional: true,
      autoform: {
        type: "select",
        firstOption: "(No linked role)",
        options: getLinkableRoleOptions,
      },
    },
    // Set by the domain functions on every write, and compared on update.
    updatedAt: { label: "Updated", type: Date, optional: true, autoform: { omit: true } },
    createdAt: {
      label: "Created",
      type: Date,
      optional: true,
      autoform: { omit: true },
    },
  },
  // A workshop (verkstad): a space with tools and machines for a certain kind
  // of making. Always cared for by exactly one steering group.
  //
  // The same document also describes an area of interest (intresseområde, kind
  // "areaOfInterest"): something coordinated around an interest that may span
  // several workshops' spaces. Nobody joins either one; the people who run it
  // are its steering group. See groupRules.js for where the two differ.
  workshop: {
    name: {
      label: "Name",
      type: Object,
      blackbox: true,
    },
    "name.sv": {
      label: "Name (Swedish)",
      type: String,
      max: 100,
    },
    "name.en": {
      label: "Name (English)",
      type: String,
      max: 100,
      optional: true,
    },
    // Categories (the shared list in `categories`), the public website's
    // filter; activities have one each, this may have several.
    categoryIds: {
      label: "Categories",
      type: Array,
      optional: true,
      autoform: { omit: true },
    },
    "categoryIds.$": { type: String, autoform: { omit: true } },
    description: {
      label: "Description",
      type: Object,
      blackbox: true,
      optional: true,
    },
    "description.sv": {
      label: "Description (Swedish, markdown)",
      type: String,
      max: 5000,
      optional: true,
      autoform: { type: "textarea", rows: 10 },
    },
    "description.en": {
      label: "Description (English, markdown)",
      type: String,
      max: 5000,
      optional: true,
      autoform: { type: "textarea", rows: 10 },
    },
    // Rules text (bilingual markdown), shown on its own page linked from a
    // card when present.
    rules: {
      label: "Rules",
      type: Object,
      blackbox: true,
      optional: true,
    },
    "rules.sv": {
      label: "Rules (Swedish, markdown)",
      type: String,
      max: 10000,
      optional: true,
      autoform: { type: "textarea", rows: 10 },
    },
    "rules.en": {
      label: "Rules (English, markdown)",
      type: String,
      max: 10000,
      optional: true,
      autoform: { type: "textarea", rows: 10 },
    },
    // Missing on documents that predate areas of interest, which are workshops.
    kind: {
      label: "Kind",
      type: String,
      allowedValues: ["workshop", "areaOfInterest", "course"],
      defaultValue: "workshop",
      autoform: {
        type: "select",
        options: [
          { label: "Workshop (verkstad)", value: "workshop" },
          { label: "Area of interest (intresseområde)", value: "areaOfInterest" },
          { label: "Course (kursverksamhet)", value: "course" },
        ],
      },
    },
    status: {
      label: "Status",
      type: String,
      allowedValues: ["established", "trial", "forming", "decommissioned"],
      defaultValue: "forming",
      autoform: {
        type: "select",
        options: [
          { label: "Established (etablerad)", value: "established" },
          { label: "Trial (på prov)", value: "trial" },
          { label: "Forming (blivande)", value: "forming" },
          { label: "Decommissioned (avvecklad)", value: "decommissioned" },
        ],
      },
    },
    slackChannel: {
      label: "Slack channel",
      type: String,
      max: 80,
      optional: true,
    },
    // The responsible steering group (1:1). Optional in the schema so a
    // workshop can be drafted first; required for completeness (groupRules).
    groupId: {
      label: "Responsible group",
      type: String,
      max: 50,
      optional: true,
      autoform: { omit: true },
    },
    // Representative image, stored via common/server/workshopImageStore.js.
    imageFileId: {
      label: "Image file id",
      type: String,
      max: 200,
      optional: true,
      autoform: { omit: true },
    },
    imageMimeType: {
      label: "Image mime type",
      type: String,
      max: 100,
      optional: true,
      autoform: { omit: true },
    },
    guidesUrl: {
      label: "Guides URL",
      type: String,
      max: 500,
      optional: true,
    },
    // Map spaces (ytor) this workshop occupies: one primary and any number of
    // secondary. Picked in admin, so omitted from AutoForm.
    primarySpaceId: {
      label: "Primary space",
      type: String,
      max: 50,
      optional: true,
      autoform: { omit: true },
    },
    secondarySpaceIds: {
      label: "Secondary spaces",
      type: Array,
      optional: true,
      autoform: { omit: true },
    },
    "secondarySpaceIds.$": { type: String, autoform: { omit: true } },
    // Set by the domain functions on every write, and compared on update.
    updatedAt: { label: "Updated", type: Date, optional: true, autoform: { omit: true } },
    createdAt: {
      label: "Created",
      type: Date,
      optional: true,
      autoform: { omit: true },
    },
  },
  // Something buyable in the app's webshop: clay, a t-shirt, a Saturday course,
  // a donation. Managed in admin, bought in the app, paid through Swish like a
  // membership — see plan/webshop.md.
  storeItem: {
    // The item's public identity: it goes in the Swish message as `ws:<code>`
    // and is how the app looks an item up. Short on purpose — Swish truncates
    // the message at 50 characters (sanitizeForSwish), and the code has to
    // survive that even when the buyer's name does not.
    code: {
      label: "Code",
      type: String,
      max: 12,
      regEx: /^[a-z0-9-]+$/,
    },
    name: {
      label: "Name",
      type: Object,
      blackbox: true,
    },
    "name.sv": { label: "Name (Swedish)", type: String, max: 100 },
    "name.en": { label: "Name (English)", type: String, max: 100, optional: true },
    description: {
      label: "Description",
      type: Object,
      blackbox: true,
      optional: true,
    },
    "description.sv": {
      label: "Description (Swedish, markdown)",
      type: String,
      max: 5000,
      optional: true,
      autoform: { type: "textarea", rows: 6 },
    },
    "description.en": {
      label: "Description (English, markdown)",
      type: String,
      max: 5000,
      optional: true,
      autoform: { type: "textarea", rows: 6 },
    },
    // Absent price means the buyer sets the amount: clay weighed by the member,
    // a donation. Expressed as the absence of a price rather than a separate
    // flag, so the two can never contradict each other.
    price: {
      label: "Price (kr) — leave empty to let the buyer set it",
      type: Number,
      min: 1,
      optional: true,
    },
    minPrice: {
      label: "Minimum (kr) — only for a buyer-set price",
      type: Number,
      min: 1,
      optional: true,
    },
    maxPrice: {
      label: "Maximum (kr) — only for a buyer-set price",
      type: Number,
      min: 1,
      optional: true,
    },
    requiresMembership: {
      label: "Requires membership",
      type: Boolean,
      defaultValue: false,
    },
    commentRequired: {
      label: "Comment required",
      type: Boolean,
      defaultValue: false,
    },
    // Tells the buyer what the comment is for: "Namn på kursdeltagaren".
    commentPlaceholder: {
      label: "Comment placeholder",
      type: Object,
      blackbox: true,
      optional: true,
    },
    "commentPlaceholder.sv": { label: "Placeholder (Swedish)", type: String, max: 100, optional: true },
    "commentPlaceholder.en": { label: "Placeholder (English)", type: String, max: 100, optional: true },
    // Where the income lands in the SIE export. Required: without it a purchase
    // becomes an unclassified payment in every month's bank reconciliation.
    bookkeepingAccount: {
      label: "Bookkeeping account",
      type: String,
      max: 10,
    },
    // The workshops and areas of interest the item is sold for. Their steering
    // groups see the item's sales in the app; an item shared by several shows
    // its full sales to each. Set on the item's admin page.
    workshopIds: {
      label: "Workshops / areas of interest",
      type: Array,
      optional: true,
      autoform: { omit: true },
    },
    "workshopIds.$": { type: String, autoform: { omit: true } },
    // Same shape as settings.accounting.standardIncome.codes[].dimension:
    // { "6": "KERAMIK" }.
    dimension: {
      label: "Dimension",
      type: Object,
      blackbox: true,
      optional: true,
      autoform: { omit: true },
    },
    // Representative image, stored via common/server/workshopImageStore.js.
    imageFileId: {
      label: "Image file id",
      type: String,
      max: 200,
      optional: true,
      autoform: { omit: true },
    },
    imageMimeType: {
      label: "Image mime type",
      type: String,
      max: 100,
      optional: true,
      autoform: { omit: true },
    },
    // Hidden rather than removed: a payment pointing at a missing item breaks
    // the purchase history and the bookkeeping export.
    status: {
      label: "Status",
      type: String,
      allowedValues: ["available", "hidden"],
      defaultValue: "available",
      autoform: {
        type: "select",
        options: [
          { label: "Available", value: "available" },
          { label: "Hidden", value: "hidden" },
        ],
      },
    },
    sortOrder: {
      label: "Sort order",
      type: Number,
      optional: true,
    },
    createdAt: {
      label: "Created",
      type: Date,
      optional: true,
      autoform: { omit: true },
    },
    // Set by the domain functions on every write, and compared on update.
    updatedAt: { label: "Updated", type: Date, optional: true, autoform: { omit: true } },
  },
  // A space (yta) in the premises, shown on the app's map. Imported from
  // rooms.json once and managed in admin thereafter. spaceId + floor tie the
  // space to the map: the floor SVGs contain elements named
  // `${spaceId}-marker` and `${spaceId}-floor`.
  space: {
    spaceId: {
      label: "Space id (map key)",
      type: String,
      max: 100,
    },
    floor: {
      label: "Floor",
      type: String,
      allowedValues: ["floor1", "floor2"],
      autoform: {
        type: "select",
        options: [
          { label: "Floor 1", value: "floor1" },
          { label: "Floor 2", value: "floor2" },
        ],
      },
    },
    name: {
      label: "Name",
      type: Object,
      blackbox: true,
    },
    "name.sv": {
      label: "Name (Swedish)",
      type: String,
      max: 100,
    },
    "name.en": {
      label: "Name (English)",
      type: String,
      max: 100,
      optional: true,
    },
    description: {
      label: "Description",
      type: Object,
      blackbox: true,
      optional: true,
    },
    "description.sv": {
      label: "Description (Swedish)",
      type: String,
      max: 2000,
      optional: true,
      autoform: { type: "textarea", rows: 5 },
    },
    "description.en": {
      label: "Description (English)",
      type: String,
      max: 2000,
      optional: true,
      autoform: { type: "textarea", rows: 5 },
    },
    // Channel names with or without '#', as in rooms.json. Edited via a
    // comma-separated field in admin, so omitted from AutoForm.
    slackChannels: {
      label: "Slack channels",
      type: Array,
      optional: true,
      autoform: { omit: true },
    },
    "slackChannels.$": { type: String, autoform: { omit: true } },
    // Uploaded map icon (SVG/PNG), stored via common/server/mapIconStore.js,
    // and its rendered size on the map.
    iconFileId: {
      label: "Icon file id",
      type: String,
      max: 200,
      optional: true,
      autoform: { omit: true },
    },
    iconMimeType: {
      label: "Icon mime type",
      type: String,
      max: 100,
      optional: true,
      autoform: { omit: true },
    },
    iconSize: {
      label: "Icon size",
      type: Number,
      optional: true,
    },
    createdAt: {
      label: "Created",
      type: Date,
      optional: true,
      autoform: { omit: true },
    },
    // Set by the domain functions on every write, and compared on update.
    updatedAt: { label: "Updated", type: Date, optional: true, autoform: { omit: true } },
  },
  // Member <-> group link with a join/approval workflow, mirroring how
  // attestations link members to certificates.
  groupMembership: {
    groupId: { label: "Group", type: String, max: 50 },
    memberId: { label: "Member", type: String, max: 50 },
    state: {
      label: "State",
      type: String,
      allowedValues: ["pending", "active"],
      defaultValue: "pending",
    },
    requestedAt: { label: "Requested at", type: Date },
    approvedAt: { label: "Approved at", type: Date, optional: true },
    // memberId of the approver, or '__system__' for open joins / admin edits.
    approvedBy: { label: "Approved by", type: String, max: 50, optional: true },
  },
  storageWall: {
    name: { label: "Storage wall name", type: String, max: 200 },
    floor: {
      label: "Floor",
      type: String,
      allowedValues: ["floor1", "floor2"],
    },
    display_order: { label: "Display order", type: Number, min: 1 },
    column_count: { label: "Columns", type: Number, min: 1 },
    row_count: { label: "Rows", type: Number, min: 1 },
    note: { label: "Internal note", type: String, max: 5000, optional: true },
    active: { label: "Active", type: Boolean },
    createdAt: { label: "Created", type: Date },
    updatedAt: { label: "Updated", type: Date },
  },
  storageUnit: {
    name: { label: "Storage unit name", type: String, max: 100 },
    owner: { label: "Owner", type: String, max: 50, optional: true },
    floor: {
      label: "Floor",
      type: String,
      allowedValues: ["floor1", "floor2"],
    },
    // Derived from row and the wall's row count by storage server methods.
    height: {
      label: "Height",
      type: String,
      allowedValues: ["low", "high"],
    },
    wall_id: { label: "Wall", type: String, max: 200 },
    column: { label: "Column", type: Number, min: 1 },
    row: { label: "Row", type: Number, min: 1 },
    availability_status: {
      label: "Availability",
      type: String,
      allowedValues: [
        "available",
        "occupied",
        "reserved",
        "awaiting_clearance",
        "unavailable",
      ],
    },
    assigned_at: { label: "Assigned", type: Date, optional: true },
    assigned_by: { label: "Assigned by", type: String, max: 100, optional: true },
    source_request: { label: "Source request", type: String, max: 100, optional: true },
    warning: { label: "Warning", type: Object, optional: true },
    "warning.id": { label: "Warning id", type: String, max: 100 },
    "warning.warned_at": { label: "Warned", type: Date },
    "warning.warned_by": { label: "Warned by", type: String, max: 100 },
    "warning.deadline_at": { label: "Warning deadline", type: Date },
    "warning.reminded_at": { label: "Reminder sent", type: Date, optional: true },
    "warning.message_id": { label: "Warning message", type: String, max: 250, optional: true },
    exemption: { label: "Exemption", type: Object, optional: true },
    "exemption.reason": { label: "Exemption reason", type: String, max: 5000 },
    "exemption.exempt_until": { label: "Exempt until", type: Date, optional: true },
    "exemption.created_at": { label: "Exemption created", type: Date },
    "exemption.created_by": { label: "Exemption created by", type: String, max: 100 },
    note: { label: "Internal note", type: String, max: 5000, optional: true },
    createdAt: { label: "Created", type: Date },
    updatedAt: { label: "Updated", type: Date },
  },
  storageRequest: {
    owner: { label: "Owner", type: String, max: 50 },
    request_type: {
      label: "Request type",
      type: String,
      allowedValues: ["allocation", "move", "release"],
    },
    requested_at: { label: "Requested", type: Date },
    preference: { label: "Preference", type: Object, optional: true },
    "preference.floor": {
      label: "Preferred floor",
      type: String,
      allowedValues: ["floor1", "floor2"],
      optional: true,
    },
    "preference.height": {
      label: "Preferred height",
      type: String,
      allowedValues: ["low", "high"],
      optional: true,
    },
    source_unit: {
      label: "Source unit",
      type: String,
      max: 100,
      optional: true,
    },
    request_status: {
      label: "Request status",
      type: String,
      allowedValues: [
        "waiting",
        "paused_ineligible",
        "in_progress",
        "fulfilled",
        "cancelled",
      ],
    },
    fulfilled_at: { label: "Fulfilled", type: Date, optional: true },
    cancelled_at: { label: "Cancelled", type: Date, optional: true },
    createdAt: { label: "Created", type: Date },
    updatedAt: { label: "Updated", type: Date },
  },
  storageOffer: {
    owner: { label: "Owner", type: String, max: 50 },
    request: { label: "Request", type: String, max: 100 },
    from_unit: { label: "Source unit", type: String, max: 100 },
    to_unit: { label: "Destination unit", type: String, max: 100 },
    offered_at: { label: "Offered", type: Date },
    offered_by: { label: "Offered by", type: String, max: 100 },
    deadline_at: { label: "Deadline", type: Date },
    requires_inspection: { label: "Requires inspection", type: Boolean, defaultValue: false },
    createdAt: { label: "Created", type: Date },
    updatedAt: { label: "Updated", type: Date },
  },
  storageEvent: {
    entity_type: { label: "Entity type", type: String, max: 100 },
    entity_id: { label: "Entity", type: String, max: 200 },
    event_type: { label: "Event type", type: String, max: 100 },
    actor_type: {
      label: "Actor type",
      type: String,
      allowedValues: ["member", "administrator", "system"],
    },
    actor: { label: "Actor", type: String, max: 100, optional: true },
    member: { label: "Member", type: String, max: 50, optional: true },
    unit: { label: "Storage unit", type: String, max: 100, optional: true },
    related_unit: { label: "Related storage unit", type: String, max: 100, optional: true },
    occurred_at: { label: "Occurred", type: Date },
    reason: { label: "Reason", type: String, max: 5000, optional: true },
    details: { label: "Details", type: Object, blackbox: true, optional: true },
  },
  // Something we usually do (plan/activities.md).
  activity: {
    ...activityFields({ required: true }),
    // When its events usually start and end, without a day: filled in for
    // each new event of it, which then only needs its day.
    startsAt: { label: "Usually starts at", type: String, regEx: /^\d{2}:\d{2}$/, optional: true },
    endsAt: { label: "Usually ends at", type: String, regEx: /^\d{2}:\d{2}$/, optional: true },
    // Who may create and change its events: every active member of its group
    // (empty is so), or only those who may change the activity itself.
    eventBookers: { label: "Who books events", type: String, allowedValues: ["groupMembers", "activityEditors"], optional: true },
  },
  // One time it happens: of an activity, or free-standing.
  event: {
    ...activityFields({ required: false }),
    activityId: { label: "Activity", type: String, max: 50, optional: true },
    start: { label: "Start", type: Date },
    end: { label: "End", type: Date },
    hostMemberIds: { label: "Hosts", type: Array, optional: true },
    "hostMemberIds.$": { type: String, max: 50 },
    // awaiting: fewer registered than its fewest participants, so far.
    status: { label: "Status", type: String, allowedValues: ["awaiting", "confirmed", "cancelled"], defaultValue: "confirmed" },
    // Registrations holding a seat (approved, checked in, attended), kept by
    // the registration functions: the count a seat is taken against, atomically.
    seatsTaken: { label: "Seats taken", type: Number, min: 0, optional: true, autoform: { omit: true } },
    // What the scheduled jobs have done, so that each is done once.
    checkInReminderSentAt: { type: Date, optional: true, autoform: { omit: true } },
    checkInLastCallSentAt: { type: Date, optional: true, autoform: { omit: true } },
    checkInDeadlinePassedAt: { type: Date, optional: true, autoform: { omit: true } },
    // The reminders before the event, to those with a seat and to the hosts.
    reminderDayBeforeSentAt: { type: Date, optional: true, autoform: { omit: true } },
    reminderSoonSentAt: { type: Date, optional: true, autoform: { omit: true } },
    attendanceClosedAt: { type: Date, optional: true, autoform: { omit: true } },
    // Opened again by its hosts after being closed or its day over: open until closed again.
    attendanceReopenedAt: { type: Date, optional: true, autoform: { omit: true } },
    // The Google calendar event it was imported from, or is mirrored to.
    googleEventId: { label: "Google calendar event", type: String, max: 200, optional: true },
    // What was last written to the calendar (a hash of it), and why the last
    // write failed: kept by common/server/activities/calendarSync.js.
    calendarHash: { type: String, max: 100, optional: true, autoform: { omit: true } },
    calendarError: { type: String, max: 1000, optional: true, autoform: { omit: true } },
  },
  // One member's registration to an event (plan/activities.md).
  eventRegistration: {
    eventId: { type: String, max: 50 },
    memberId: { type: String, max: 50 },
    registeredAt: { type: Date },
    info: { type: String, max: 1000, optional: true },
    state: {
      type: String,
      allowedValues: ["approved", "queued", "checkedIn", "attended", "missedCheckIn", "noShow", "withdrawn", "cancelled"],
    },
    stateChangedAt: { type: Date },
    // When the member last gave up a seat: they may not sign up again at once (registerAgainAt).
    seatReleasedAt: { type: Date, optional: true },
    // Marked as come at an event of a course, from the semester's participants,
    // without having signed up: it holds no seat, and taking it back removes it.
    roster: { type: Boolean, optional: true },
  },
  // A semester (termin) of a course (a workshop of kind course): one enrols in
  // the course for it as a whole (common/server/courses/). Without a store
  // item it is free.
  semester: {
    courseId: { type: String, max: 50 },
    name: { type: Object },
    "name.sv": { type: String, max: 100 },
    "name.en": { type: String, max: 100, optional: true },
    start: { type: Date },
    end: { type: Date },
    storeItemId: { type: String, max: 50, optional: true },
    enrolmentOpen: { type: Boolean, optional: true },
    createdAt: { type: Date },
    updatedAt: { type: Date, optional: true },
  },
  // One member enrolled in a course for a semester. Enrolling is apart from
  // paying: the payment is joined to it when it comes in (`paymentId`); one
  // who cannot afford it still goes, and may have the fee waived (seen only by
  // the course's steering group and admin).
  courseEnrolment: {
    semesterId: { type: String, max: 50 },
    courseId: { type: String, max: 50 },
    memberId: { type: String, max: 50 },
    // Who enrolled them: themselves, or the payer of their family.
    payerMemberId: { type: String, max: 50, optional: true },
    paymentId: { type: String, max: 50, optional: true },
    feeWaived: { type: Boolean, optional: true },
    enrolledAt: { type: Date },
    enrolledBy: { type: String, max: 50, optional: true },
  },
  // A calendar event of a removed event, to be removed from the calendar too.
  calendarRemoval: {
    googleEventId: { type: String, max: 200 },
    removedAt: { type: Date },
  },
  // A member who would like an activity to happen, before it has an event.
  activityInterest: {
    activityId: { type: String, max: 50 },
    memberId: { type: String, max: 50 },
    createdAt: { type: Date },
  },
  // Att göra (plan/todo.md): something that needs doing again and again.
  routine: {
    ...todoFields(),
    groupId: { label: "Responsible group", type: String, max: 50, optional: true },
    // What a task of it is for, picked when taking, doing or posting it: a
    // space (`spaceId`) or a free choice (`label`), in this order. `key`
    // stays when a choice is renamed, so that what was done follows it.
    choices: { label: "Choices", type: Array, optional: true },
    "choices.$": { type: Object },
    "choices.$.key": { type: String, max: 30 },
    "choices.$.spaceId": { type: String, max: 50, optional: true },
    "choices.$.label": { type: String, max: 100, optional: true },
    // Removed from the routine, kept for the tasks done of it to be named.
    "choices.$.removed": { type: Boolean, optional: true },
    status: { label: "Status", type: String, allowedValues: ROUTINE_STATUSES },
    createdByMemberId: { label: "Created by", type: String, max: 50 },
    createdAt: { label: "Created", type: Date },
    updatedAt: { label: "Updated", type: Date },
    statusChangedAt: { label: "Status changed", type: Date },
  },
  // One time something is done: of a routine (routineId), whose fields it
  // takes where it has none of its own (resolveTask in todoRules.js), or on
  // its own. A task of a routine is always the routine's group's.
  task: {
    ...todoFields(),
    routineId: { label: "Routine", type: String, max: 50, optional: true },
    groupId: { label: "Responsible group", type: String, max: 50, optional: true },
    // The keys of the routine's choices it is for (routine.choices), named
    // as the routine names them.
    choiceKeys: { label: "Choices", type: Array, optional: true },
    "choiceKeys.$": { type: String, max: 30 },
    status: {
      label: "Status", type: String,
      allowedValues: TASK_STATUSES,
    },
    // A proposal whose proposer wants to do it: approved, it is theirs at once.
    selfAssign: { label: "Proposer does it", type: Boolean, optional: true },
    createdByMemberId: { label: "Created by", type: String, max: 50 },
    // Who has taken it, while in progress or to be confirmed.
    takenByMemberId: { label: "Taken by", type: String, max: 50, optional: true },
    takenAt: { label: "Taken", type: Date, optional: true },
    // Those helping the one who took it, on a shared task; kept once done,
    // with the one who took it if a helper said it was done.
    helperMemberIds: { label: "Helpers", type: Array, optional: true },
    "helperMemberIds.$": { type: String, max: 50 },
    // Who did it and when, as they said: kept once done.
    doneByMemberId: { label: "Done by", type: String, max: 50, optional: true },
    doneAt: { label: "Done", type: Date, optional: true },
    createdAt: { label: "Created", type: Date },
    updatedAt: { label: "Updated", type: Date },
    statusChangedAt: { label: "Status changed", type: Date },
  },
  // One line in the log of a task or a routine: a transition, an edit or a
  // comment. Only ever added, never changed.
  taskLog: {
    taskId: { type: String, max: 50, optional: true },
    routineId: { type: String, max: 50, optional: true },
    type: {
      type: String,
      allowedValues: LOG_TYPES,
    },
    memberId: { type: String, max: 50, optional: true },
    at: { type: Date },
    comment: { type: String, max: 2000, optional: true },
    imageFileId: { type: String, optional: true },
    imageMimeType: { type: String, optional: true },
    from: { type: String, max: 20, optional: true },
    to: { type: String, max: 20, optional: true },
    // The fields an edit changed.
    fields: { type: Array, optional: true },
    "fields.$": { type: String, max: 50 },
    // The keys of the choices one said done without doing, left for another task.
    choicesLeft: { type: Array, optional: true },
    "choicesLeft.$": { type: String, max: 30 },
  },
  // The public website's filter, shared by groups, workshops, areas of
  // interest, activities and events: a list board and admin keep. The slug is
  // its id on the website, so it stays put when the name changes.
  category: {
    ...bilingual("name", "Name", 60, { optional: false }),
    slug: { label: "Slug", type: String, max: 60, regEx: /^[a-z0-9]+(-[a-z0-9]+)*$/ },
    sortOrder: { label: "Sort order", type: Number, optional: true },
    updatedAt: { label: "Updated", type: Date, optional: true },
  },
};
