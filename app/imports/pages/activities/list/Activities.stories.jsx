import React, { useState } from "react";
import Activities from "./Activities";
import { intro, fika } from "../components/fixtures";

const Filtered = ({ place: initialPlace, categoryIds: initialCategories, ...props }) => {
  const [filter, setFilter] = useState({ place: initialPlace, categoryIds: initialCategories });
  return <Activities {...props} place={filter.place} categoryIds={filter.categoryIds} onFilter={setFilter} />;
};

export default {
  title: "Pages/Activities/List",
  component: Activities,
  render: (args) => <Filtered {...args} />,
  args: {
    place: "",
    categoryIds: [],
    activities: [
      { ...intro, categoryId: "c1", imageUrl: "https://placehold.co/600x300?text=Introduktion", plannedEvents: 2 },
      { ...fika, categoryId: "c2", plannedEvents: 0 },
    ],
    categories: [{ _id: "c1", name: { sv: "Kurs och introduktion" } }, { _id: "c2", name: { sv: "Socialt" } }],
    places: {
      areas: [{ _id: "w1", name: { sv: "Träverkstaden" }, groupId: "g1" }, { _id: "w2", name: { sv: "Keramik" }, groupId: "g3" }],
      groups: [
        { _id: "g1", name: { sv: "Styrgrupp Träverkstaden" }, type: "steering" },
        { _id: "g2", name: { sv: "Fikagruppen" }, type: "function" },
        { _id: "g5", name: { sv: "Laseransvariga" }, type: "responsibility" },
      ],
    },
    canCreateActivity: true,
  },
};

export const All = {};
export const OfNoGroup = { args: { place: "none" } };
export const ReadOnly = { args: { canCreateActivity: false } };
export const Empty = { args: { activities: [] } };
export const Loading = { args: { loading: true } };
