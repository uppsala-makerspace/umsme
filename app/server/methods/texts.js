import { Meteor } from "meteor/meteor";
import { loadText, loadJson } from "/imports/common/server/configLoader";
import { Spaces } from "/imports/common/collections/spaces";
import { Workshops } from "/imports/common/collections/workshops";
import { Groups } from "/imports/common/collections/groups";
import { GroupMemberships } from "/imports/common/collections/groupMemberships";
import {
  spaceIconUrlFor,
  workshopImageUrlFor,
  groupImageUrlFor,
} from "/imports/common/server/workshopImage";

const TERMS_DEFAULT_ASSET = {
  termsOfPurchaseMembershipEn: "termsOfPurchaseMembership.en.md",
  termsOfPurchaseMembershipSv: "termsOfPurchaseMembership.sv.md",
  termsOfPurchaseStoreEn: "termsOfPurchaseStore.en.md",
  termsOfPurchaseStoreSv: "termsOfPurchaseStore.sv.md",
};

Meteor.methods({
  /**
   * Get terms of purchase for membership purchases.
   * @param {string} lang - Language code ('en' or 'sv')
   * @returns {string} Markdown content
   */
  async "texts.termsOfPurchaseMembership"(lang = "en") {
    const settingKey = lang === "sv" ? "termsOfPurchaseMembershipSv" : "termsOfPurchaseMembershipEn";
    return await loadText(settingKey, TERMS_DEFAULT_ASSET[settingKey]);
  },

  /**
   * Terms of purchase for webshop items. Separate from the membership terms:
   * these cover goods sold to non-members, where the consumer right of
   * withdrawal applies.
   * @param {string} lang - Language code ('en' or 'sv')
   * @returns {string} Markdown content
   */
  async "texts.termsOfPurchaseStore"(lang = "en") {
    const settingKey = lang === "sv" ? "termsOfPurchaseStoreSv" : "termsOfPurchaseStoreEn";
    return await loadText(settingKey, TERMS_DEFAULT_ASSET[settingKey]);
  },

  /**
   * Map data for the app, in the shape the map component expects
   * ({ floor1: { spaceId: {...} }, floor2: {...} }). Built solely from the
   * Spaces collection (managed in admin, seeded via its import) — before the
   * import has run the map simply has no markers. Each room also carries
   * preview data for the workshops, areas of interest and groups linked to the
   * space, shown in the map popup.
   */
  async "data.rooms"() {
    const spaces = await Spaces.find({}).fetchAsync();

    // Resolve linked workshops/groups once and index them by space _id
    // (the linking fields store space document ids).
    const linkSelector = {
      $or: [{ primarySpaceId: { $exists: true } }, { secondarySpaceIds: { $exists: true } }],
    };
    const bySpace = {};
    const addLink = (kind, spaceDbId, entry) => {
      if (!spaceDbId) return;
      bySpace[spaceDbId] = bySpace[spaceDbId] || { workshops: [], areasOfInterest: [], groups: [] };
      bySpace[spaceDbId][kind].push(entry);
    };
    // Areas of interest and courses share the collection but never become a
    // space's hero: they span several spaces and live in other workshops' rooms.
    for (const workshop of await Workshops.find(linkSelector).fetchAsync()) {
      const kind = ["areaOfInterest", "course"].includes(workshop.kind) ? "areasOfInterest" : "workshops";
      const entry = {
        _id: workshop._id,
        kind: workshop.kind || "workshop",
        name: workshop.name,
        description: workshop.description,
        status: workshop.status,
        imageUrl: workshopImageUrlFor(workshop),
      };
      addLink(kind, workshop.primarySpaceId, entry);
      for (const id of workshop.secondarySpaceIds || []) addLink(kind, id, entry);
    }
    // Steering groups are represented by their workshop or area of interest; the
    // popup previews function/responsibility groups.
    for (const group of await Groups.find({ ...linkSelector, type: { $ne: "steering" } }).fetchAsync()) {
      const entry = {
        _id: group._id,
        name: group.name,
        description: group.description,
        type: group.type,
        imageUrl: groupImageUrlFor(group),
        memberCount: await GroupMemberships.find({
          groupId: group._id,
          state: "active",
        }).countAsync(),
      };
      addLink("groups", group.primarySpaceId, entry);
      for (const id of group.secondarySpaceIds || []) addLink("groups", id, entry);
    }
    const byName = (a, b) => (a.name?.sv || "").localeCompare(b.name?.sv || "", "sv");

    const rooms = { floor1: {}, floor2: {} };
    for (const space of spaces) {
      const links = bySpace[space._id] || { workshops: [], areasOfInterest: [], groups: [] };
      rooms[space.floor] = rooms[space.floor] || {};
      rooms[space.floor][space.spaceId] = {
        name: space.name,
        description: space.description,
        slackChannels: space.slackChannels,
        iconUrl: spaceIconUrlFor(space),
        iconSize: space.iconSize,
        // A space corresponds to at most one workshop; it becomes the
        // popup's hero and replaces the space's own information.
        workshop: [...links.workshops].sort(byName)[0] || null,
        areasOfInterest: [...links.areasOfInterest].sort(byName),
        groups: [...links.groups].sort(byName),
      };
    }
    return rooms;
  },

  async "data.slackChannels"() {
    return await loadJson("slackChannelsPath", "slack-channels.json");
  },
});
