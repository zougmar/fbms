import { useEffect, useRef, useState } from 'react';

export function useRowSelection(rows) {
  const [selected, setSelected] = useState([]);
  const allBox = useRef(null);
  const ids = rows.map((row) => row._id).filter(Boolean);
  const allSelected = ids.length > 0 && ids.every((id) => selected.includes(id));
  const someSelected = ids.some((id) => selected.includes(id));

  useEffect(() => {
    if (allBox.current) allBox.current.indeterminate = someSelected && !allSelected;
  }, [someSelected, allSelected]);

  const toggleAll = (checked) => {
    setSelected((current) => (checked
      ? [...new Set([...current, ...ids])]
      : current.filter((id) => !ids.includes(id))));
  };

  const toggleOne = (id, checked) => {
    setSelected((current) => (checked ? [...new Set([...current, id])] : current.filter((item) => item !== id)));
  };

  return { selected, setSelected, allBox, allSelected, toggleAll, toggleOne };
}

export function SelectAll({ boxRef, checked, onChange, label }) {
  return (
    <input
      ref={boxRef}
      className="row-check"
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
    />
  );
}

export function RowCheck({ checked, onChange, label }) {
  return (
    <input
      className="row-check"
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
    />
  );
}

export function SelectionBar({ count, label, children }) {
  if (!count) return null;
  return (
    <div className="card flex flex-wrap items-center gap-2 p-3">
      <span className="text-sm">{count} {label}</span>
      {children}
    </div>
  );
}

export async function eachSelected(ids, action) {
  const errors = [];
  for (const id of ids) {
    try {
      await action(id);
    } catch (error) {
      errors.push(error.response?.data?.message || error.message);
    }
  }
  return errors;
}
