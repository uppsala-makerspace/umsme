import { Meteor } from 'meteor/meteor';
import { Mongo } from 'meteor/mongo';
import 'meteor/aldeed:collection2/static';
import { schemas } from '/imports/common/lib/schemas';

// The log of every task and routine: lines only ever added (common/server/todo/log.js).
export const TaskLog = new Mongo.Collection('taskLog');
TaskLog.attachSchema(schemas.taskLog);

if (Meteor.isServer) {
  Meteor.startup(async () => {
    try {
      await TaskLog.rawCollection().createIndex({ taskId: 1, at: 1 });
      await TaskLog.rawCollection().createIndex({ routineId: 1, at: 1 });
    } catch (e) {
      console.error('TaskLog index creation failed', e);
    }
  });
}
