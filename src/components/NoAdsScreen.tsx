interface NoAdsScreenProps {
  adsRemoved: boolean;
  onBack: () => void;
  onSetAdsRemoved: (value: boolean) => void;
}

export function NoAdsScreen({ adsRemoved, onBack, onSetAdsRemoved }: NoAdsScreenProps) {
  return (
    <div className="screen-stack">
      <button className="back-link" onClick={onBack}><span aria-hidden="true">←</span> Back</button>
      <section className="no-ads-hero"><span className="no-ads-large-icon" aria-hidden="true">✦</span><p className="eyebrow">MORE PLAY, FEWER INTERRUPTIONS</p><h1>Football<br /><span>without ads.</span></h1><p>A one-time option for approximately €3 removes the ad space from the game.</p></section>
      <div className="shop-demo-note"><span aria-hidden="true">ⓘ</span><p>This is a demo screen. Google Play billing is not connected yet.</p></div>
      {adsRemoved ? <button className="secondary-action-button" onClick={() => onSetAdsRemoved(false)}>Show ad space again</button> : <button className="primary-button full-button" onClick={() => onSetAdsRemoved(true)}>Try ad-free mode <span aria-hidden="true">→</span></button>}
    </div>
  );
}
