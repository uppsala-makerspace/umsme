import NewExpense from "./NewExpense";

export default {
  title: "UMSAPP/NewExpense",
  component: NewExpense,
};

const accounts = [
  { _id: "a1", name: "Keramik", explanation: "Lera och glasyr", mine: true },
  { _id: "a2", name: "Trä", explanation: "Virke", mine: false },
];

const actions = {
  accounts,
  onChooseAccount: (account) => console.log("Account", account),
  onChooseType: (type) => console.log("Chose", type),
  onCapture: (file) => console.log("Captured", file.mimeType),
};

// No account chosen yet: receipt and invoice are greyed out.
export const ChooseAccount = { args: { ...actions } };

export const ChooseType = { args: { ...actions, account: "a1" } };

// Another group's account: the warning right below the select.
export const OutsideAccount = { args: { ...actions, account: "a2" } };

export const General = { args: { ...actions, account: "general" } };

export const Receipt = { args: { ...actions, type: "receipt" } };

export const Invoice = { args: { ...actions, type: "invoice" } };

export const Uploading = { args: { ...actions, type: "invoice", busy: true } };
