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
      text="Säg vad som saknas. Uppgiften går tillbaka till den som gjorde den." />
  ),
};

export const Assign = {
  render: (args) => (
    <ActionDialog {...args} title="Fördela" confirmLabel="Fördela" text="Välj gruppen som ska ta hand om förslaget."
      groups={[{ value: "g1", label: "Styrgrupp Träverkstaden" }, { value: "g2", label: "Lokalgruppen" }]} />
  ),
};

export const Remove = {
  render: (args) => (
    <ActionDialog {...args} title="Ta bort" confirmLabel="Ta bort" text="Fixa lådan med kablar tas bort helt." noComment />
  ),
};
