import assert from "assert";
import "./accounting.tests";
import "./categoriesMigration.tests";
import "./rfid.tests";
import "./liabilityDates.tests";
import "./eventPayments.tests";
import "./expenseAccountSet.tests";
import "./family.tests";
import "./courses.tests";
import "./userMerge.tests";
import "./mergeRequests.tests";
import "./stats.tests";
import "./expenseApproval.tests";
import "./expenseBudget.tests";
import "./expenseType.tests";
import "./recipientGuard.tests";
import "./certificateRfid.tests";
import "./slug.tests";
import "./publicDirectory.tests";
import "./storeRules.tests";
import "./familyRules.tests";
import "./revenueSeries.tests";
import "./groupRules.tests";
import "./activityRules.tests";
import "./todoRules.tests";
import "./todo.tests";
import "./activities.tests";
import "./registrations.tests";
import "./linking.tests";
import "./calendarSync.tests";
import "./targetCertificates.tests";
import "./areaOfInterestMigration.tests";
import "./storageRules.tests";
import "./storageDigest.tests";
import "./storageMessages.tests";
import "./storageService.tests";
import "./storageServiceDb.tests";
import "./storageIndexes.tests";
import "./storagePresentation.tests";
import "./clientWriteRules.tests";
import "./memberMerge.tests";
import "./expenseFilters.tests";
import "./storeRevenue.tests";
import "./userPublications.tests";
import "./seed.tests";
import "./liability.tests";
import "./messageTemplates.tests";
import "./storeItems.tests";
import "./spaces.tests";
import "./groups.tests";
import "./certificates.tests";
import "./announcements.tests";
import "./memberList.tests";
import "./memberStats.tests";
import "./lockOverview.tests";
import "./doorUnlocks.tests";
import "./memberActivity.tests";
import "./doorVisitStats.tests";
import "./migrateUnlocks.tests";
import "./expenseAccounts.tests";
import "./payments.tests";
import "./messages.tests";
import "./members.tests";
import "./users.tests";
import "./mails.tests";
import "./memberBatches.tests";
import "./churn.tests";
import "./dates.tests";

describe("umsme", function () {
  it("package.json has correct name", async function () {
    const { name } = await import("../package.json");
    assert.strictEqual(name, "umsme");
  });

  if (Meteor.isClient) {
    it("client is not server", function () {
      assert.strictEqual(Meteor.isServer, false);
    });
  }

  if (Meteor.isServer) {
    it("server is not client", function () {
      assert.strictEqual(Meteor.isClient, false);
    });
  }
});
