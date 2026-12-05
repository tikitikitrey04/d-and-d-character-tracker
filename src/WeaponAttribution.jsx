import React from "react";
import { WikiAttribution, useRules } from "./Rules.jsx";
export default function WeaponAttribution() {
  const { edition } = useRules();
  return (
    <>
      <WikiAttribution />
      {edition !== "5e-2014" && <LegacyWeaponAttribution />}
    </>
  );
}
export function LegacyWeaponAttribution() {
  return (
    <p className="spell-attribution">
      This work includes material from the System Reference Document 5.2.1 (“SRD
      5.2.1”) by Wizards of the Coast LLC, available at{" "}
      <a href="https://www.dndbeyond.com/srd" target="_blank" rel="noreferrer">
        https://www.dndbeyond.com/srd
      </a>
      . The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0
      International License, available at{" "}
      <a
        href="https://creativecommons.org/licenses/by/4.0/legalcode"
        target="_blank"
        rel="noreferrer"
      >
        https://creativecommons.org/licenses/by/4.0/legalcode
      </a>
      . Weapon table fields are transcribed from pages 91–92; property and
      mastery reminders are summarized for this app.
    </p>
  );
}
