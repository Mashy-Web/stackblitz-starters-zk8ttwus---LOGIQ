import type { Subject } from '@arkendon/core';

interface Props {
  subject: Subject;
  /** Chosen specification ID, or undefined when the subject isn't taken. */
  specId: string | undefined;
  onChange: (specId: string | undefined) => void;
}

export function SubjectPicker({ subject, specId, onChange }: Props) {
  const defaultSpec = subject.specifications[0]!.id;
  return (
    <div className="subject-picker">
      <label>
        <input
          type="checkbox"
          checked={specId !== undefined}
          onChange={(e) => onChange(e.target.checked ? defaultSpec : undefined)}
        />
        {subject.name}
      </label>
      <select
        aria-label={`${subject.name} exam board`}
        value={specId ?? defaultSpec}
        disabled={specId === undefined}
        onChange={(e) => onChange(e.target.value)}
      >
        {subject.specifications.map((spec) => (
          <option key={spec.id} value={spec.id}>
            {spec.name}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Drops subjects that aren't taken. */
export function chosenOnly(selection: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(selection).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
}
