import { Meteor } from 'meteor/meteor';
import { Mongo } from 'meteor/mongo';
import 'meteor/aldeed:collection2/static';
import { schemas } from '/imports/common/lib/schemas';

export const Routines = new Mongo.Collection('routines');
Routines.attachSchema(schemas.routine);
// No allow rules: every write goes through methods (common/server/todo/).

if (Meteor.isServer) {
  Meteor.startup(async () => {
    try {
      await Routines.rawCollection().createIndex({ status: 1, groupId: 1 });
      await Routines.rawCollection().createIndex({ workshopId: 1 });
    } catch (e) {
      console.error('Routines index creation failed', e);
    }
  });
}
