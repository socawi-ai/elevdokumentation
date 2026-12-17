import { useState, type FormEvent } from "react";

// Text that turns into an input on "Byt namn"; Enter saves, Escape cancels.
export default function RenameableText({ value, onSave }: { value: string; onSave: (name: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  if (!editing) {
    return (
      <>
        <span className="renameable-text">{value}</span>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => {
            setDraft(value);
            setEditing(true);
          }}
          aria-label={`Byt namn på ${value}`}
          title="Byt namn"
        >
          ✎
        </button>
      </>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const name = draft.trim();
    if (name && name !== value) await onSave(name);
    setEditing(false);
  }

  return (
    <form className="inline-form" style={{ flex: 1 }} onSubmit={submit}>
      <input
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
      />
      <button className="btn btn-primary btn-sm" type="submit">
        Spara
      </button>
    </form>
  );
}
