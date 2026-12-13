import { Meteor } from 'meteor/meteor';
import { Mongo } from 'meteor/mongo';
import 'meteor/aldeed:collection2/static';
import { schemas } from '/imports/common/lib/schemas';

export const Semesters = new Mongo.Collection('semesters');
Semesters.attachSchema(schemas.semester);
// No allow rules: every write goes through methods (common/server/courses/).

if (Meteor.isServer) {
  Meteor.startup(async () => {
    try {
      await Semesters.rawCollection().createIndex({ courseId: 1, start: 1 });
      await Semesters.rawCollection().createIndex({ storeItemId: 1 });
    } catch (e) {
      console.error('Semesters index creation failed', e);
    }
  });
}
