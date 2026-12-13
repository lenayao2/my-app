interface TypeCheckboxesProps {
  /** Every type the shelf offers, in its order. */
  types: string[]
  /** The ones ticked. */
  chosen: string[]
  onChange: (chosen: string[]) => void
}

/** Tick boxes for shelves where an item can have several types, like a game's genres. */
export function TypeCheckboxes({ types, chosen, onChange }: TypeCheckboxesProps) {
  // Ticked types the shelf no longer offers stay listed, so they can still be unticked.
  const all = [...types, ...chosen.filter((type) => !types.includes(type))]
  return (
    <fieldset className="type-checkboxes">
      <legend>Types</legend>
      {all.map((type) => (
        <label key={type} className="type-checkbox">
          <input
            type="checkbox"
            name={type}
            checked={chosen.includes(type)}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? all.filter((other) => other === type || chosen.includes(other))
                  : chosen.filter((other) => other !== type),
              )
            }
          />
          {type}
        </label>
      ))}
    </fieldset>
  )
}
