import { Meteor } from 'meteor/meteor';
import { Mongo } from 'meteor/mongo';
import 'meteor/aldeed:collection2/static';
import { schemas } from '/imports/common/lib/schemas';

export const Tasks = new Mongo.Collection('tasks');
Tasks.attachSchema(schemas.task);
// No allow rules: every write goes through methods (common/server/todo/).

if (Meteor.isServer) {
  Meteor.startup(async () => {
    try {
      await Tasks.rawCollection().createIndex({ status: 1, groupId: 1 });
      await Tasks.rawCollection().createIndex({ routineId: 1, status: 1 });
      await Tasks.rawCollection().createIndex({ takenByMemberId: 1 });
      await Tasks.rawCollection().createIndex({ helperMemberIds: 1 });
      await Tasks.rawCollection().createIndex({ createdByMemberId: 1 });
      await Tasks.rawCollection().createIndex({ status: 1, doneAt: -1 });
    } catch (e) {
      console.error('Tasks index creation failed', e);
    }
  });
}
