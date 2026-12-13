import { Meteor } from 'meteor/meteor';
import { Mongo } from 'meteor/mongo';
import 'meteor/aldeed:collection2/static';
import { schemas } from '/imports/common/lib/schemas';

export const CourseEnrolments = new Mongo.Collection('courseEnrolments');
CourseEnrolments.attachSchema(schemas.courseEnrolment);
// No allow rules: every write goes through methods (common/server/courses/).

if (Meteor.isServer) {
  Meteor.startup(async () => {
    try {
      await CourseEnrolments.rawCollection().createIndex({ semesterId: 1, memberId: 1 }, { unique: true });
      await CourseEnrolments.rawCollection().createIndex({ memberId: 1 });
    } catch (e) {
      console.error('CourseEnrolments index creation failed', e);
    }
  });
}
