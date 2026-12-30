/** Examples for the stories of Att göra, as the methods give them. */

const wood = { workshopId: "w1", workshopName: { sv: "Träverkstaden", en: "Wood workshop" }, groupId: "g1", groupName: { sv: "Styrgrupp Träverkstaden" } };
const premises = { workshopId: null, workshopName: null, groupId: "g2", groupName: { sv: "Lokalgruppen", en: "Premises group" } };

const row = (fields) => ({
  confirmation: "none", resultPhoto: "none", actions: [], routineId: null, selfAssign: false,
  takenByName: null, doneByName: null, doneAt: null, requiredCertificateName: null, requiredGroupName: null, ...fields,
});

const daysAgo = (n, hour = 14) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 32, 0, 0);
  return d;
};

export const sawdust = row({ _id: "t1", kind: "task", status: "open", routineId: "r4", name: "Tömma spånsugen", estimate: "15m", level: "anyone", ...wood, actions: ["take", "done"] });
export const sandpaper = row({
  _id: "t2", kind: "task", status: "open", name: "Köpa slippapper", estimate: "1h", level: "experienced", confirmation: "after", ...wood, actions: ["take"],
});
export const trash = row({ _id: "r1", kind: "routine", status: "published", name: "Gå ut med soporna", estimate: "5m", level: "anyone", ...premises, actions: ["take", "done"] });
export const lens = row({
  _id: "r2", kind: "routine", status: "published", name: "Rengöra laserns lins och speglar", estimate: "30m", level: "experienced",
  resultPhoto: "required", requiredCertificateName: { sv: "Laserskärare" }, ...wood, actions: [],
});
// Routines with a task under way: the row says where it is instead of a button.
export const paperPosted = row({
  _id: "r5", kind: "routine", status: "published", name: "Fylla på papper på toaletterna", estimate: "5m", level: "anyone", ...premises,
  actions: [], underway: { taskId: "t13", status: "open" }, blocked: true,
});
export const sandpaperTaken = row({
  _id: "r3", kind: "routine", status: "published", name: "Inventera slippapper", estimate: "30m", level: "experienced", confirmation: "after", ...wood,
  actions: [], underway: { taskId: "t4", status: "inProgress" }, blocked: true,
});
// A routine with choices: five toilets, two under way, and the sewing machines.
export const toiletChoices = [
  { key: "c1", spaceId: "s11", label: { sv: "Toalett 1" }, busy: null, lastDoneAt: daysAgo(6), spaceMap: { spaceId: "wc1", floor: "floor1" } },
  { key: "c2", spaceId: "s12", label: { sv: "Toalett 2" }, busy: { taskId: "t15", status: "inProgress" }, lastDoneAt: daysAgo(2) },
  { key: "c3", spaceId: "s13", label: { sv: "Toalett 3" }, busy: { taskId: "t16", status: "open" }, lastDoneAt: daysAgo(9) },
  { key: "c4", spaceId: "s14", label: { sv: "Toalett 4" }, busy: null, lastDoneAt: null },
  { key: "c5", spaceId: "s15", label: { sv: "Toalett 5" }, busy: null, lastDoneAt: daysAgo(1) },
];
export const toilets = row({
  _id: "r6", kind: "routine", status: "published", name: "Städa en toalett", estimate: "15m", level: "anyone", ...premises,
  actions: ["take", "done", "post"], choices: toiletChoices,
});
export const toiletsAllBusy = { ...toilets, _id: "r7", actions: [], blocked: true, choices: toiletChoices.map((c, i) => ({ ...c, busy: c.busy || { taskId: `t2${i}`, status: "inProgress" } })) };
export const toiletTask = row({
  _id: "t15", kind: "task", status: "inProgress", routineId: "r6", name: "Städa en toalett", estimate: "15m", level: "anyone", ...premises,
  takenByName: "Maja Medlem", mine: true, others: [], actions: ["complete", "release", "comment"],
  choices: [{ key: "c2", spaceId: "s12", label: { sv: "Toalett 2" }, spaceMap: { spaceId: "wc2", floor: "floor1" } }, { key: "c4", spaceId: "s14", label: { sv: "Toalett 4" } }],
});
export const sewingDone = row({
  _id: "t17", kind: "task", status: "done", routineId: "r8", name: "Översyn av symaskin", estimate: "30m", level: "experienced", ...wood,
  doneByName: "Bo Bas", doneAt: daysAgo(0, 10), choices: [{ key: "k1", label: "Brother 1" }, { key: "k2", label: "Husqvarna" }],
});
export const shelf = row({ _id: "t3", kind: "task", status: "inProgress", name: "Bygga ny hylla", estimate: "days", level: "own", takenByName: "Erik Ek", ...wood });
// Shared: Erik took it, Bo helps; one may help too.
export const sharedTaken = row({
  _id: "t14", kind: "task", status: "inProgress", name: "Sortera virkesförrådet", estimate: "day", level: "anyone", sharing: "shared",
  takenByName: "Erik Ek", helperNames: ["Bo Bas"], helperMemberIds: ["m-bo"], others: ["Erik Ek", "Bo Bas"], ...wood, actions: [],
});
// The same with oneself helping.
export const sharedHelping = { ...sharedTaken, mine: true, helperNames: ["Bo Bas", "Maja Medlem"], helperMemberIds: ["m-bo", "m-maja"], others: ["Erik Ek", "Bo Bas"], actions: ["complete", "leave", "comment"] };
export const mineTaken = row({ _id: "t4", kind: "task", status: "inProgress", routineId: "r3", name: "Inventera slippapper", estimate: "30m", level: "experienced", takenByName: "Maja Medlem", mine: true, others: [], ...wood, actions: ["complete", "release", "comment"] });
export const waiting = row({
  _id: "t5", kind: "task", status: "toConfirm", name: "Köpa in slippapper", estimate: "1h", level: "experienced", confirmation: "after", doneByName: "Anna Andersson", doneAt: daysAgo(1), ...wood,
});
export const proposal = row({ _id: "t6", kind: "task", status: "proposed", name: "Ordna en byteshylla", estimate: "2h", level: "experienced", groupId: null, groupName: null, workshopId: null, workshopName: null });
export const draft = row({ _id: "t7", kind: "task", status: "draft", name: "Fixa lådan med kablar", estimate: "30m", level: "anyone", mine: true, groupId: null, groupName: null, workshopId: null, workshopName: null });
export const doneToday = row({ _id: "t8", kind: "task", status: "done", routineId: "r1", name: "Gå ut med soporna", estimate: "5m", level: "anyone", doneByName: "Maja Medlem", mine: true, others: [], doneAt: daysAgo(0), ...premises });
export const doneYesterday = row({ _id: "t9", kind: "task", status: "done", name: "Fylla på papper", estimate: "5m", level: "anyone", doneByName: "En medlem", doneAt: daysAgo(1), ...premises });
export const doneEarlier = row({ _id: "t10", kind: "task", status: "done", name: "Tömma spånsugen", estimate: "15m", level: "anyone", doneByName: "Bo Bas", doneAt: daysAgo(6), ...wood });

/** A task as its page has it: a row, its details and its log. */
export const taskPage = {
  ...waiting,
  _id: "t5",
  actions: ["confirm", "return", "comment"],
  instruction: "Köp slippapper i korn 80, 120 och 240.\nLägg det i lådan under hyvelbänken.",
  checklist: [],
  doneMeans: "Papperet i lådan och kvittot uppladdat.",
  spaceName: { sv: "Träverkstaden" },
  spaceMap: { spaceId: "woodworkshop", floor: "floor1" },
  contactName: "Gustav Gruppledare",
  createdByName: "Gustav Gruppledare",
  routineName: null,
  imageUrl: null,
  manages: true,
  log: [
    { _id: "l1", type: "published", at: daysAgo(9), memberName: "Gustav Gruppledare" },
    { _id: "l2", type: "took", at: daysAgo(8), memberName: "Anna Andersson" },
    { _id: "l3", type: "completed", at: daysAgo(6), memberName: "Anna Andersson", comment: "Slut på 120-korn, köpte två paket." },
    { _id: "l4", type: "returned", at: daysAgo(5), memberName: "Sara Styrgrupp", comment: "Kvittot saknas." },
    { _id: "l5", type: "comment", at: daysAgo(3), memberName: "Anna Andersson", comment: "Kvittot uppladdat.", imageUrl: "https://placehold.co/300x200?text=Kvitto" },
    { _id: "l6", type: "completed", at: daysAgo(3), memberName: "Anna Andersson" },
  ],
};

/** A routine as its page has it. */
export const routinePage = {
  ...trash,
  instruction: "Töm soporna i köket och i stora rummet och bär ut dem till soprummet.",
  checklist: ["Köket", "Stora rummet", "Sätt i nya påsar"],
  doneMeans: "",
  spaceName: { sv: "Stora rummet" },
  spaceMap: { spaceId: "bigroom", floor: "floor1" },
  contactName: null,
  createdByName: "Lena Lokal",
  imageUrl: "https://placehold.co/600x300?text=Soprummet",
  actions: ["done", "take", "post"],
  underway: null,
  tasks: {
    rows: [
      { taskId: "t11", status: "inProgress", byName: "Maja Medlem", at: daysAgo(0, 11) },
      { taskId: "t8", status: "done", byName: "Bo Bas", at: daysAgo(1, 9) },
      { taskId: "t12", status: "done", byName: "Anna Andersson", at: daysAgo(4, 18) },
      { taskId: "t13", status: "closed", byName: null, at: daysAgo(9, 12) },
    ],
    more: true,
  },
  manages: false,
  log: [{ _id: "l1", type: "published", at: daysAgo(150), memberName: "Lena Lokal" }],
};
