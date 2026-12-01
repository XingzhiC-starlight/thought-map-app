// COMP-060: the compass mark.
export function Compass() {
  return (
    <svg width="19" height="19" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="6.6" stroke="currentColor" strokeWidth="1.5" fill="none" />
      <path d="M12.7 5.3 L10.7 10.7 L5.3 12.7 L7.3 7.3 Z" fill="currentColor" />
    </svg>
  );
}

export function Brand() {
  return (
    <div className="brand">
      <div className="compass">
        <Compass />
      </div>
      <div>
        <div className="title" title="Canvases">
          Thought Map
        </div>
        <div className="tagline">Map the questions. Compile the answers.</div>
      </div>
    </div>
  );
}
