import React from "react";
import { HamburgerMenu } from "./HamburgerMenu";
import { MemberInfoContext } from "/imports/context/MemberInfoContext";
import { AppDataContext } from "/imports/context/AppDataContext";

// The menu under its headings; press ☰ to open it.
const withContext = ({ member = true, expensesAllowed = false, canImpersonate = false }) => (Story) => (
  <AppDataContext.Provider value={{ canImpersonate }}>
    <MemberInfoContext.Provider value={{ memberInfo: member ? { member: { name: "Maja Medlem" }, expensesAllowed } : null }}>
      <div className="p-4 min-h-[700px]"><Story /></div>
    </MemberInfoContext.Provider>
  </AppDataContext.Provider>
);

export default {
  title: "Components/HamburgerMenu",
  component: HamburgerMenu,
};

export const Member = { decorators: [withContext({})] };
export const WithExpenses = { decorators: [withContext({ expensesAllowed: true })] };
export const AdminAccount = { decorators: [withContext({ member: false, canImpersonate: true })] };
