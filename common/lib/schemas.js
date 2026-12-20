import { models } from './models';
import SimpleSchema from "meteor/aldeed:simple-schema";

//import SimpleSchema from 'simpl-schema';
SimpleSchema.extendOptions(['autoform']);

models.member.email.regEx = SimpleSchema.RegEx.Email;
models.invites.email.regEx = SimpleSchema.RegEx.Email;

export const schemas = {
  member: new SimpleSchema(models.member),
  message: new SimpleSchema(models.message),
  membership: new SimpleSchema(models.membership),
  template: new SimpleSchema(models.template),
  payment: new SimpleSchema(models.payment),
  lockusers: new SimpleSchema(models.lockusers),
  mails: new SimpleSchema(models.mail),
  comments: new SimpleSchema(models.comment),
  unlocks: new SimpleSchema(models.unlocks),
  doorunlocks: new SimpleSchema(models.doorunlocks),
  users: new SimpleSchema(models.users),
  initiatedPayments: new SimpleSchema(models.initiatedPayments),
  liabilityDocument: new SimpleSchema(models.liabilityDocument),
  certificate: new SimpleSchema(models.certificate),
  attestation: new SimpleSchema(models.attestation),
  announcement: new SimpleSchema(models.announcement),
  testAttempt: new SimpleSchema(models.testAttempt),
  expenseAccount: new SimpleSchema(models.expenseAccount),
  expense: new SimpleSchema(models.expense),
  expenseBudget: new SimpleSchema(models.expenseBudget),
  group: new SimpleSchema(models.group),
  workshop: new SimpleSchema(models.workshop),
  storeItem: new SimpleSchema(models.storeItem),
  groupMembership: new SimpleSchema(models.groupMembership),
  space: new SimpleSchema(models.space),
  storageWall: new SimpleSchema(models.storageWall),
  storageUnit: new SimpleSchema(models.storageUnit),
  storageRequest: new SimpleSchema(models.storageRequest),
  storageOffer: new SimpleSchema(models.storageOffer),
  storageEvent: new SimpleSchema(models.storageEvent),
  activity: new SimpleSchema(models.activity),
  event: new SimpleSchema(models.event),
  category: new SimpleSchema(models.category),
  eventRegistration: new SimpleSchema(models.eventRegistration),
  semester: new SimpleSchema(models.semester),
  courseEnrolment: new SimpleSchema(models.courseEnrolment),
  activityInterest: new SimpleSchema(models.activityInterest),
  calendarRemoval: new SimpleSchema(models.calendarRemoval),
  routine: new SimpleSchema(models.routine),
  task: new SimpleSchema(models.task),
  taskLog: new SimpleSchema(models.taskLog),
};
