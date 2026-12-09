import React from "react";
import { BookOpen } from "lucide-react";

export default function CharacterJournal({ notes, onChange }) {
  return (
    <section className="panel">
      <div className="panel-title">
        <h3>A story worth keeping</h3>
        <BookOpen size={18} />
      </div>
      <p className="muted">
        Session notes, unlikely allies, unfinished business. It all belongs
        here.
      </p>
      <textarea
        className="journal-input"
        rows={22}
        maxLength={20000}
        value={notes}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Our story begins…"
      />
      <div className="journal-footer">
        <span>{notes.length.toLocaleString()} / 20,000 characters</span>
        <span>Changes save automatically after a short pause</span>
      </div>
    </section>
  );
}
