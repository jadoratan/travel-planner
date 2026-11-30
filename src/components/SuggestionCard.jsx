/*
[GENAI USE]

[prompt]: Implement the ticket (ai_agent_ui_ticket.md: "[Travel Agent] Return structured responses and render suggestions as collapsible cards").

[response]: SuggestionCard is one collapsible suggestion from the travel agent. It starts collapsed (title,
"location · time needed", category tag) and expands to show the blurb. The header is a real <button>, so Tab
focuses it and Enter/Space toggle it natively; aria-expanded/aria-controls tie it to the blurb.

[reflection]:
*/

import { useId, useState } from 'react';

/* [GENAI USE]: collapsible suggestion card */
export default function SuggestionCard({ item }) {
  const [expanded, setExpanded] = useState(false);
  const blurbId = useId();
  const meta = [item.location, item.time_needed].filter(Boolean).join(' · ');

  return (
    <li className={`suggestion-card${expanded ? ' suggestion-card--expanded' : ''}`}>
      <button
        type="button"
        className="suggestion-card-header"
        aria-expanded={expanded}
        aria-controls={blurbId}
        onClick={() => setExpanded(!expanded)}
      >
        <span className="suggestion-card-text">
          <span className="suggestion-card-title">{item.title}</span>
          {meta && <span className="suggestion-card-meta">{meta}</span>}
        </span>
        <span className="suggestion-card-tag">{item.category}</span>
        <svg className="suggestion-card-chevron" width="14" height="9" viewBox="0 0 14 9" aria-hidden="true">
          <path d="M1 1.5l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <p id={blurbId} className="suggestion-card-blurb" hidden={!expanded}>{item.blurb}</p>
    </li>
  );
}
