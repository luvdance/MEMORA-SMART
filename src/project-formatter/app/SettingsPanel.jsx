import { useState } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { PRESETS, getPath } from "../engine/profiles.js";
import { SETTINGS } from "./settingsSchema.js";

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="pf-toggle">
      <span className="pf-toggle__text">
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="pf-toggle__track" aria-hidden="true" />
    </label>
  );
}

function Control({ control, value, onChange }) {
  if (control.type === "toggle") {
    return <Toggle checked={value} onChange={onChange} label={control.label} hint={control.hint} />;
  }
  if (control.type === "segmented") {
    return (
      <div className="pf-field">
        <span className="pf-field__label">{control.label}</span>
        <div className="pf-seg" role="radiogroup" aria-label={control.label}>
          {control.options.map((o) => (
            <button
              key={String(o.value)}
              type="button"
              role="radio"
              aria-checked={value === o.value}
              className={value === o.value ? "is-on" : ""}
              onClick={() => onChange(o.value)}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <label className="pf-field">
      <span className="pf-field__label">{control.label}</span>
      <select
        className="pf-select"
        value={String(value)}
        onChange={(e) => {
          const o = control.options.find((x) => String(x.value) === e.target.value);
          onChange(o ? o.value : e.target.value);
        }}
      >
        {control.options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function SettingsPanel({ profile, presetId, customised, onPreset, onChange }) {
  const [open, setOpen] = useState({ text: true });
  return (
    <div className="pf-settings">
      <section className="pf-presets" aria-label="Formatting style">
        <h2 className="pf-panel-title">Formatting style</h2>
        {PRESETS.map((p) => (
          <label key={p.id} className={`pf-preset ${presetId === p.id ? "is-on" : ""}`}>
            <input type="radio" name="pf-preset" checked={presetId === p.id} onChange={() => onPreset(p.id)} />
            <span>
              <strong>{p.name}</strong>
              <small>{p.summary}</small>
            </span>
          </label>
        ))}
        {customised && (
          <p className="pf-note">
            You have changed some rules. The download uses your changes.{" "}
            <button type="button" className="pf-link" onClick={() => onPreset(presetId)}>
              Undo changes
            </button>
          </p>
        )}
      </section>

      {SETTINGS.map((group) => {
        const isOpen = !!open[group.id];
        return (
          <section key={group.id} className={`pf-group ${isOpen ? "is-open" : ""}`}>
            <button type="button" className="pf-group__head" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [group.id]: !o[group.id] }))}>
              {group.title}
              <CaretDown size={14} weight="bold" />
            </button>
            {isOpen && (
              <div className="pf-group__body">
                {group.controls.map((c) => (
                  <Control key={c.path} control={c} value={getPath(profile, c.path)} onChange={(v) => onChange(c.path, v)} />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
