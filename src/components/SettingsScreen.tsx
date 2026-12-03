interface SettingsScreenProps {
  hapticsEnabled: boolean;
  onBack: () => void;
  onSetHapticsEnabled: (value: boolean) => void;
}

export function SettingsScreen({ hapticsEnabled, onBack, onSetHapticsEnabled }: SettingsScreenProps) {
  return (
    <div className="screen-stack">
      <button className="back-link" onClick={onBack}><span aria-hidden="true">←</span> Back</button>
      <section className="page-heading">
        <p className="eyebrow">PREFERENCES</p>
        <h1>Settings</h1>
        <p>Choose how Sport Quiz responds while you play.</p>
      </section>
      <label className="setting-row">
        <span><strong>Vibration</strong><small>Haptic feedback for answers and level events</small></span>
        <input
          type="checkbox"
          checked={hapticsEnabled}
          onChange={(event) => onSetHapticsEnabled(event.currentTarget.checked)}
          aria-label="Enable vibration"
        />
      </label>
    </div>
  );
}
