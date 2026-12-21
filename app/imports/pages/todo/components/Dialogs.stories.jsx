import { ReportDialog, ActionDialog } from "./Dialogs";

export default {
  title: "Pages/Todo/Dialogs",
  component: ReportDialog,
  args: { onSubmit: () => {}, onCancel: () => {} },
};

export const Report = { args: { name: "Tömma spånsugen", photo: "none" } };
export const ReportPhotoRequired = { args: { name: "Rengöra laserns lins och speglar", photo: "required" } };
export const ReportError = { args: { name: "Tömma spånsugen", photo: "optional", error: "Någon hann före. Sidan är uppdaterad." } };
export const Return = {
  render: (args) => (
    <ActionDialog {...args} title="Komplettera" confirmLabel="Komplettera" commentRequired
      text="Säg vad som saknas. Ärendet går tillbaka till den som gjorde det." />
  ),
};
