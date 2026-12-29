import React, { useState, useEffect, useRef, useContext } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MemberInfoContext } from "/imports/context/MemberInfoContext";
import { AppDataContext } from "/imports/context/AppDataContext";
import { ArrowTopRightOnSquareIcon } from "@heroicons/react/24/outline";

export const HamburgerMenu = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { memberInfo } = useContext(MemberInfoContext);
  const hasMember = !!memberInfo?.member;
  const expensesAllowed = !!memberInfo?.expensesAllowed;
  const { canImpersonate } = useContext(AppDataContext);
  const menuRef = useRef(null);

  // Close menu when clicking outside
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  // The admin account usually has no member, but still needs the way to
  // switch user (and to log out).
  if (!hasMember && !canImpersonate) {
    return null;
  }

  const toggleMenu = () => {
    setIsOpen(!isOpen);
  };

  const handleLogout = () => {
    Meteor.logout(() => {
      navigate("/login");
    });
  };

  // Under headings: what is one's own, what there is to find, and the app
  // itself; the heading says "mine", so the items do not (Konto, Hyllplats).
  // The profile, purchases and the liability agreement are on Mitt
  // konto, installing among the settings, the map on Verkstäder.
  const sections = [
    ...(canImpersonate ? [{ heading: "menuAdmin", items: [{ to: "/impersonate", label: "impersonationMenu" }] }] : []),
    ...(!hasMember ? [] : [
      {
        heading: "menuMine",
        items: [
          { to: "/account", label: "menuAccount" },
          { to: "/messages", label: "messages" },
          { to: "/certificates", label: "certificates" },
          { to: "/storage", label: "menuBox" },
          ...(expensesAllowed ? [{ to: "/expenses", label: "expenses" }] : []),
        ],
      },
      {
        heading: "menuDiscover",
        items: [
          { to: "/groups", label: "groups" },
          { to: "/tool", label: "menuTools" },
          { to: "/store", label: "store" },
          { href: "https://tutorial.uppsalamakerspace.se", label: "tutorials" },
        ],
      },
    ]),
    { heading: "menuApp", items: hasMember ? [{ to: "/settings", label: "settings" }, { to: "/contact", label: "contactUs" }] : [] },
  ];

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-[100]"
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen(false);
          }}
        />
      )}
      <nav ref={menuRef} className="relative cursor-pointer z-[150]">
        <button
          className="border-none text-2xl leading-none cursor-pointer bg-transparent p-0 w-7 text-center"
          onClick={toggleMenu}
        >
          {isOpen ? "✖" : "☰"}
        </button>
        <ul className={`${isOpen
          ? "block absolute top-full left-0 bg-white border border-gray-200 rounded shadow-md py-2 list-none min-w-[220px] max-h-[calc(100svh-4rem)] overflow-y-auto z-[200]"
          : "hidden"
        }`}>
          {sections.map(({ heading, items }, i) => (
            <li key={heading} className={i > 0 ? "mt-2 pt-2 border-t border-gray-200" : ""}>
              <span className="block mx-4 mt-1 mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">{t(heading)}</span>
              <ul className="list-none p-0 m-0">
                {items.map(({ to, href, label }) => (
                  <li key={to || href} className="text-lg font-bold mx-4 my-2 cursor-pointer">
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="no-underline text-black inline-flex items-center gap-2">
                        {t(label)}
                        <ArrowTopRightOnSquareIcon className="w-4 h-4 text-gray-500" aria-hidden="true" />
                      </a>
                    ) : location.pathname === to ? (
                      <span className="text-brand-green cursor-default">{t(label)}</span>
                    ) : (
                      <Link to={to} className="no-underline text-black">{t(label)}</Link>
                    )}
                  </li>
                ))}
                {heading === "menuApp" && (
                  <li className="text-lg font-bold mx-4 my-2 cursor-pointer">
                    <button onClick={handleLogout} className="all-unset text-black cursor-pointer bg-transparent border-none p-0 font-bold text-lg">
                      {t("logout")}
                    </button>
                  </li>
                )}
              </ul>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
};
